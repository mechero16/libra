
import { Router } from "express";
import mongoose from "mongoose";

import {
    Book,
    Transaction,
    Settings,
    User,
    Reservation
} from "../models.js";

import {
    protect,
    allow,
    asyncHandler
} from "../middleware.js";

const r = Router();

const activeStatuses = ["issued", "overdue"];
const reservationStatuses = ["pending", "available"];
const DAY_MS = 24 * 60 * 60 * 1000;

const validId = (id) => mongoose.isValidObjectId(id);

// GET OR CREATE GLOBAL SETTINGS
async function getSettings(session) {
    let settings = await Settings.findOne({
        key: "global"
    }).session(session);

    if (!settings) {
        const created = await Settings.create(
            [{ key: "global" }],
            { session }
        );

        settings = created[0];
    }

    return settings;
}

// VALIDATE AND CREATE A CUSTOM DUE DATE
function getDueDate(input, loanPeriodDays) {
    // No custom date: use the configured loan period.
    if (input === undefined || input === null || input === "") {
        return new Date(Date.now() + loanPeriodDays * DAY_MS);
    }

    if (
        typeof input !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(input)
    ) {
        const error = new Error(
            "Due date must be in YYYY-MM-DD format"
        );
        error.statusCode = 400;
        throw error;
    }

    const [year, month, day] = input.split("-").map(Number);

    const dueDate = new Date(year, month - 1, day);
    
    // Reject impossible dates such as 2026-02-31.
    if (
        dueDate.getFullYear() !== year ||
        dueDate.getMonth() !== month - 1 ||
        dueDate.getDate() !== day
    ) {
        const error = new Error("Please enter a valid due date");
        error.statusCode = 400;
        throw error;
    }

    // A custom due date cannot be in the past.
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (dueDate < today) {
        const error = new Error("Due date cannot be in the past");
        error.statusCode = 400;
        throw error;
    }

    // The book is due at the end of the selected calendar day.
    dueDate.setHours(23, 59, 59, 999);

    return dueDate;
}

// CALCULATE LIVE OVERDUE INFORMATION
function getOverdueInfo(tx, finePerDay) {
    const now = new Date();
    const dueDate = new Date(tx.dueDate);

    const isActive = activeStatuses.includes(tx.status);
    const overdueDays = isActive
        ? Math.max(0, Math.ceil((now - dueDate) / DAY_MS))
        : 0;

    const currentFine = isActive
        ? overdueDays * finePerDay
        : Number(tx.fineAmount || 0);

    return {
        overdueDays,
        currentFine,
        effectiveStatus:
            isActive && overdueDays > 0 ? "overdue" : tx.status
    };
}

// ADD LIVE FINE INFORMATION TO A TRANSACTION
function addLiveFineInfo(tx, finePerDay) {
    const data = tx.toObject
        ? tx.toObject()
        : { ...tx };

    return {
        ...data,
        ...getOverdueInfo(data, finePerDay)
    };
}

// PROMOTE THE OLDEST PENDING RESERVATION
async function promoteNextReservation(bookId, session) {
    const next = await Reservation.findOne({
        book: bookId,
        status: "pending"
    })
        .sort({ reservedAt: 1, _id: 1 })
        .session(session);

    if (!next) {
        return null;
    }

    next.status = "available";
    next.expiresAt = new Date(
        Date.now() + 2 * DAY_MS
    );

    await next.save({ session });

    return next;
}

// EXPIRE AN AVAILABLE RESERVATION IF ITS DEADLINE HAS PASSED
async function expireReservationIfNeeded(bookId, session) {
    const now = new Date();

    const available = await Reservation.findOne({
        book: bookId,
        status: "available"
    }).session(session);

    if (!available) {
        return null;
    }

    if (!available.expiresAt || available.expiresAt > now) {
        return available;
    }

    available.status = "expired";
    await available.save({ session });

    return await promoteNextReservation(bookId, session);
}

// ISSUE BOOK
r.post(
    "/issue",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        const { bookId, memberId, dueDate: customDueDate } = req.body;

        if (!validId(bookId) || !validId(memberId)) {
            return res.status(400).json({
                message: "Valid book ID and member ID are required"
            });
        }

        const session = await mongoose.startSession();

        let result;
        let finePerDay = 0;

        try {
            await session.withTransaction(async () => {
                const member = await User.findById(memberId)
                    .session(session);

                if (!member || member.role !== "member") {
                    const error = new Error("Member not found");
                    error.statusCode = 404;
                    throw error;
                }

                if (!member.isActive) {
                    const error = new Error(
                        "Member account is inactive"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                const settings = await getSettings(session);
                finePerDay = settings.finePerDay;

                const active = await Transaction.countDocuments({
                    member: member._id,
                    status: { $in: activeStatuses }
                }).session(session);

                if (active >= settings.maxBooksPerMember) {
                    const error = new Error(
                        "Member has reached the borrowing limit"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                const unpaid = await Transaction.aggregate([
                    {
                        $match: {
                            member: member._id,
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
                        "Member has unpaid fines above the limit"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                const bookExists = await Book.exists({
                    _id: bookId
                }).session(session);

                if (!bookExists) {
                    const error = new Error("Book not found");
                    error.statusCode = 404;
                    throw error;
                }

                // Expire an old reservation and promote the next member.
                await expireReservationIfNeeded(bookId, session);

                let availableReservation = await Reservation.findOne({
                    book: bookId,
                    status: "available"
                }).session(session);

                if (!availableReservation) {
                    await promoteNextReservation(bookId, session);

                    availableReservation = await Reservation.findOne({
                        book: bookId,
                        status: "available"
                    }).session(session);
                }

                if (
                    availableReservation &&
                    String(availableReservation.member) !== String(member._id)
                ) {
                    const error = new Error(
                        "This book is reserved for another member"
                    );
                    error.statusCode = 403;
                    throw error;
                }

                // Atomically reduce available copies.
                const book = await Book.findOneAndUpdate(
                    {
                        _id: bookId,
                        availableCopies: { $gt: 0 }
                    },
                    {
                        $inc: { availableCopies: -1 }
                    },
                    {
                        new: true,
                        session
                    }
                );

                if (!book) {
                    const error = new Error(
                        "No copies are currently available"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                // Mark the member's reservation as fulfilled.
                if (availableReservation) {
                    availableReservation.status = "fulfilled";
                    availableReservation.expiresAt = undefined;

                    await availableReservation.save({ session });
                }

                // Use custom date if supplied; otherwise use settings.
                const finalDueDate = getDueDate(
                    customDueDate,
                    settings.loanPeriodDays
                );

                const created = await Transaction.create(
                    [{
                        book: book._id,
                        member: member._id,
                        issuedBy: req.user.id,
                        dueDate: finalDueDate
                    }],
                    { session }
                );

                result = created[0];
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

        const populated = await Transaction.findById(result._id)
            .populate("book member");

        res.status(201).json(
            addLiveFineInfo(populated, finePerDay)
        );
    })
);

// RETURN BOOK
r.put(
    "/:id/return",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid transaction ID"
            });
        }

        const session = await mongoose.startSession();

        let result;
        let finePerDay = 0;

        try {
            await session.withTransaction(async () => {
                const tx = await Transaction.findOne({
                    _id: req.params.id,
                    status: { $in: activeStatuses }
                }).session(session);

                if (!tx) {
                    const error = new Error(
                        "Active loan not found or already returned"
                    );
                    error.statusCode = 404;
                    throw error;
                }

                const book = await Book.findById(tx.book)
                    .session(session);

                if (!book) {
                    const error = new Error(
                        "Book record not found. Return could not be completed."
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const settings = await getSettings(session);
                finePerDay = settings.finePerDay;

                const now = new Date();

                const overdueDays = Math.max(
                    0,
                    Math.ceil((now - tx.dueDate) / DAY_MS)
                );

                tx.returnDate = now;
                tx.fineAmount = overdueDays * settings.finePerDay;
                tx.status = "returned";

                await tx.save({ session });

                await Book.updateOne(
                    { _id: book._id },
                    { $inc: { availableCopies: 1 } },
                    { session }
                );

                await expireReservationIfNeeded(book._id, session);

                const existingAvailable = await Reservation.findOne({
                    book: book._id,
                    status: "available"
                }).session(session);

                if (!existingAvailable) {
                    await promoteNextReservation(book._id, session);
                }

                result = tx;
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

        const populated = await Transaction.findById(result._id)
            .populate("book member");

        res.json(addLiveFineInfo(populated, finePerDay));
    })
);

// RENEW LOAN
r.put(
    "/:id/renew",
    protect,
    asyncHandler(async (req, res) => {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid transaction ID"
            });
        }

        const tx = await Transaction.findById(req.params.id);

        if (!tx || !activeStatuses.includes(tx.status)) {
            return res.status(404).json({
                message: "Active loan not found"
            });
        }

        const isStaff = ["librarian", "admin"].includes(req.user.role);

        const isOwner =
            String(tx.member) === String(req.user.id);

        if (!isOwner && !isStaff) {
            return res.status(403).json({
                message: "You cannot renew this loan"
            });
        }

        if (tx.renewCount >= 1) {
            return res.status(400).json({
                message: "Loan can only be renewed once"
            });
        }

        if (new Date() > tx.dueDate) {
            return res.status(400).json({
                message: "Overdue loans cannot be renewed"
            });
        }

        const session = await mongoose.startSession();

        let updated;
        let finePerDay = 0;

        try {
            await session.withTransaction(async () => {
                const current = await Transaction.findOne({
                    _id: tx._id,
                    status: "issued",
                    renewCount: 0
                }).session(session);

                if (!current) {
                    const error = new Error(
                        "Loan has already been renewed or returned"
                    );
                    error.statusCode = 409;
                    throw error;
                }

                const reservation = await Reservation.exists({
                    book: current.book,
                    status: { $in: reservationStatuses }
                }).session(session);

                if (reservation) {
                    const error = new Error(
                        "Book has a pending reservation and cannot be renewed"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                const settings = await getSettings(session);
                finePerDay = settings.finePerDay;

                const now = new Date();

                if (now > current.dueDate) {
                    const error = new Error(
                        "Overdue loans cannot be renewed"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                current.dueDate = new Date(
                    Math.max(
                        now.getTime(),
                        current.dueDate.getTime()
                    ) +
                    settings.loanPeriodDays * DAY_MS
                );

                current.renewCount += 1;

                await current.save({ session });

                updated = current;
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

        res.json(addLiveFineInfo(updated, finePerDay));
    })
);

// MEMBER BORROWING HISTORY
r.get(
    "/my",
    protect,
    allow("member"),
    asyncHandler(async (req, res) => {
        const settings = await getSettings(null);

        const transactions = await Transaction.find({
            member: req.user.id
        })
            .populate("book")
            .sort({ createdAt: -1 });

        res.json(
            transactions.map(tx =>
                addLiveFineInfo(tx, settings.finePerDay)
            )
        );
    })
);

// ALL TRANSACTIONS (STAFF)
r.get(
    "/",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        const filter = {};

        if (req.query.status) {
            const allowedStatuses = [
                "issued",
                "returned",
                "overdue"
            ];

            if (!allowedStatuses.includes(req.query.status)) {
                return res.status(400).json({
                    message: "Invalid transaction status"
                });
            }

            // Include issued records that are overdue by date.
            if (req.query.status === "overdue") {
                filter.status = { $in: activeStatuses };
                filter.dueDate = { $lt: new Date() };
            } else if (req.query.status === "issued") {
                filter.status = "issued";
                filter.dueDate = { $gte: new Date() };
            } else {
                filter.status = req.query.status;
            }
        }

        const settings = await getSettings(null);

        const transactions = await Transaction.find(filter)
            .populate("book member")
            .sort({ createdAt: -1 });

        res.json(
            transactions.map(tx =>
                addLiveFineInfo(tx, settings.finePerDay)
            )
        );
    })
);

// MARK FINE AS PAID
r.put(
    "/:id/pay-fine",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid transaction ID"
            });
        }

        const updated = await Transaction.findOneAndUpdate(
            {
                _id: req.params.id,
                finePaid: false,
                fineAmount: { $gt: 0 },
                status: "returned"
            },
            {
                $set: { finePaid: true }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!updated) {
            const tx = await Transaction.findById(req.params.id);

            if (!tx) {
                return res.status(404).json({
                    message: "Transaction not found"
                });
            }

            if (tx.fineAmount <= 0) {
                return res.status(400).json({
                    message: "This transaction has no fine to pay"
                });
            }

            return res.status(409).json({
                message: "Fine has already been paid or transaction is not returned"
            });
        }

        res.json(updated);
    })
);

export default r;
