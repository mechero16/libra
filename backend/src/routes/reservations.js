
import { Router } from "express";
import mongoose from "mongoose";

import {
    Book,
    Reservation,
    Transaction,
    Settings
} from "../models.js";

import {
    protect,
    allow,
    asyncHandler
} from "../middleware.js";

const r = Router();

const activeStatuses = ["pending", "available"];

// Get or create the global library settings.
async function getSettings(session) {
    let query = Settings.findOne({ key: "global" });

    if (session) {
        query = query.session(session);
    }

    let settings = await query;

    if (!settings) {
        const created = await Settings.create(
            [{ key: "global" }],
            session ? { session } : {}
        );

        settings = created[0];
    }

    return settings;
}

// Promote the oldest waiting member in the reservation queue.
async function promoteNextReservation(bookId, session) {
    const nextReservation = await Reservation.findOne({
        book: bookId,
        status: "pending"
    })
        .sort({ reservedAt: 1, _id: 1 })
        .session(session);

    if (!nextReservation) {
        return null;
    }

    nextReservation.status = "available";
    nextReservation.expiresAt = new Date(
        Date.now() + 2 * 24 * 60 * 60 * 1000
    );

    await nextReservation.save({ session });

    return nextReservation;
}

// CREATE RESERVATION
r.post(
    "/",
    protect,
    allow("member"),
    asyncHandler(async (req, res) => {
        const { bookId } = req.body;

        if (!mongoose.isValidObjectId(bookId)) {
            return res.status(400).json({
                message: "Valid book ID is required"
            });
        }

        const session = await mongoose.startSession();

        let result;

        try {
            await session.withTransaction(async () => {
                const book = await Book.findById(bookId).session(session);

                if (!book) {
                    const error = new Error("Book not found");
                    error.statusCode = 404;
                    throw error;
                }

                if (book.availableCopies > 0) {
                    const error = new Error(
                        "A copy is currently available; borrow it instead"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                const existing = await Reservation.findOne({
                    book: book._id,
                    member: req.user.id,
                    status: { $in: activeStatuses }
                }).session(session);

                if (existing) {
                    const error = new Error(
                        "You already have an active reservation"
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const settings = await getSettings(session);

                const activeLoans = await Transaction.countDocuments({
                    member: req.user.id,
                    status: { $in: ["issued", "overdue"] }
                }).session(session);

                if (activeLoans >= settings.maxBooksPerMember) {
                    const error = new Error(
                        "You have reached your borrowing limit"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                const unpaid = await Transaction.aggregate([
                    {
                        $match: {
                            member: new mongoose.Types.ObjectId(req.user.id),
                            finePaid: false
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            total: { $sum: "$fineAmount" }
                        }
                    }
                ]).session(session);

                if ((unpaid[0]?.total || 0) > settings.maxUnpaidFine) {
                    const error = new Error(
                        "You have unpaid fines above the allowed limit"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                const created = await Reservation.create(
                    [{
                        book: book._id,
                        member: req.user.id,
                        status: "pending"
                    }],
                    { session }
                );

                const reservation = created[0];

                // Calculate position using FIFO ordering.
                const queue = await Reservation.find({
                    book: book._id,
                    status: { $in: activeStatuses }
                })
                    .sort({ reservedAt: 1, _id: 1 })
                    .select("_id")
                    .session(session);

                const queuePosition =
                    queue.findIndex(
                        item => item._id.equals(reservation._id)
                    ) + 1;

                result = {
                    reservation,
                    queuePosition
                };
            });
        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    message: "You already have an active reservation"
                });
            }

            if (error.statusCode) {
                return res.status(error.statusCode).json({
                    message: error.message
                });
            }

            throw error;
        } finally {
            await session.endSession();
        }

        res.status(201).json({
            message: "Book reserved successfully",
            reservation: result.reservation,
            queuePosition: result.queuePosition
        });
    })
);

// GET MY RESERVATIONS WITH LIVE QUEUE POSITIONS
r.get(
    "/my",
    protect,
    allow("member"),
    asyncHandler(async (req, res) => {
        const reservations = await Reservation.find({
            member: req.user.id
        })
            .populate("book")
            .sort({ reservedAt: -1, _id: -1 });

        // Find the active queue for each book.
        const bookIds = [
            ...new Set(
                reservations
                    .filter(item => activeStatuses.includes(item.status))
                    .map(item => String(item.book?._id || item.book))
            )
        ];

        const queues = await Reservation.find({
            book: { $in: bookIds },
            status: { $in: activeStatuses }
        })
            .sort({ reservedAt: 1, _id: 1 })
            .select("_id book status");

        // Build a map of reservation ID to queue position.
        const positions = new Map();

        const counters = new Map();

        for (const item of queues) {
            const bookId = String(item.book);
            const position = (counters.get(bookId) || 0) + 1;

            counters.set(bookId, position);
            positions.set(String(item._id), position);
        }

        const result = reservations.map(item => {
            const data = item.toObject();

            return {
                ...data,
                queuePosition: activeStatuses.includes(item.status)
                    ? positions.get(String(item._id)) ?? null
                    : null
            };
        });

        res.json(result);
    })
);

// CANCEL RESERVATION
r.delete(
    "/:id",
    protect,
    allow("member"),
    asyncHandler(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid reservation ID"
            });
        }

        const session = await mongoose.startSession();

        let cancelledReservation;

        try {
            await session.withTransaction(async () => {
                const reservation = await Reservation.findOne({
                    _id: req.params.id,
                    member: req.user.id,
                    status: { $in: activeStatuses }
                }).session(session);

                if (!reservation) {
                    const error = new Error(
                        "Active reservation not found"
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const wasAvailable = reservation.status === "available";
                const bookId = reservation.book;

                reservation.status = "cancelled";
                reservation.expiresAt = undefined;

                await reservation.save({ session });

                let nextReservation = null;

                if (wasAvailable) {
                    nextReservation = await promoteNextReservation(
                        bookId,
                        session
                    );
                }

                cancelledReservation = {
                    reservation,
                    nextReservation
                };
            });
        } catch (error) {
            if (error.statusCode) {
                return res.status(error.statusCode).json({
                    message: error.message
                });
            }

            throw error;
        } finally {
            await session.endSession();
        }

        res.json({
            message: "Reservation cancelled successfully",
            reservation: cancelledReservation.reservation,
            nextReservation: cancelledReservation.nextReservation
        });
    })
);

export default r;
