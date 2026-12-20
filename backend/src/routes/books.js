
import { Router } from "express";
import mongoose from "mongoose";
import { Book, Transaction, Reservation } from "../models.js";
import { protect, allow, asyncHandler } from "../middleware.js";

const r = Router();

const escapeRegex = (value) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const allowedBookFields = [
    "title",
    "author",
    "isbn",
    "category",
    "publisher",
    "publishedYear",
    "totalCopies",
    "coverImage",
    "shelfLocation"
];

const getBookData = (body) => {
    const data = {};

    for (const field of allowedBookFields) {
        if (body[field] !== undefined) {
            data[field] = body[field];
        }
    }

    // Remove accidental spaces around ISBN.
    if (data.isbn !== undefined) {
        data.isbn = String(data.isbn).trim();

        if (!data.isbn) {
            throw Object.assign(new Error("ISBN cannot be empty"), {
                status: 400
            });
        }
    }

    return data;
};

// Check whether MongoDB reported a duplicate ISBN.
const isDuplicateIsbnError = (error) => {
    return (
        error.code === 11000 &&
        (
            error.keyPattern?.isbn ||
            error.keyValue?.isbn !== undefined
        )
    );
};

const duplicateIsbnResponse = (res) => {
    return res.status(409).json({
        message: "A book with this ISBN already exists. Please enter a unique ISBN."
    });
};

// GET ALL BOOKS WITH SEARCH AND PAGINATION
r.get(
    "/",
    asyncHandler(async (req, res) => {
        const q = String(req.query.q || "").trim();
        const category = String(req.query.category || "").trim();

        const requestedPage = Number(req.query.page || 1);

        if (!Number.isInteger(requestedPage) || requestedPage < 1) {
            return res.status(400).json({
                message: "Page must be a positive integer"
            });
        }

        if (category && !mongoose.isValidObjectId(category)) {
            return res.status(400).json({
                message: "Invalid category ID"
            });
        }

        const filter = {};

        if (q) {
            const safeQuery = escapeRegex(q);

            filter.$or = [
                { title: { $regex: safeQuery, $options: "i" } },
                { author: { $regex: safeQuery, $options: "i" } },
                { isbn: { $regex: safeQuery, $options: "i" } }
            ];
        }

        if (category) {
            filter.category = category;
        }

        const limit = 12;
        const page = requestedPage;

        const [items, total] = await Promise.all([
            Book.find(filter)
                .populate("category")
                .sort({ title: 1 })
                .skip((page - 1) * limit)
                .limit(limit),

            Book.countDocuments(filter)
        ]);

        res.json({
            items,
            total,
            page,
            pages: Math.ceil(total / limit)
        });
    })
);

// GET SINGLE BOOK
r.get(
    "/:id",
    asyncHandler(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid book ID"
            });
        }

        const book = await Book.findById(req.params.id)
            .populate("category");

        if (!book) {
            return res.status(404).json({
                message: "Book not found"
            });
        }

        res.json(book);
    })
);

// ADD NEW BOOK
r.post(
    "/",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        const data = getBookData(req.body);

        if (
            data.totalCopies === undefined ||
            !Number.isInteger(Number(data.totalCopies)) ||
            Number(data.totalCopies) < 1
        ) {
            return res.status(400).json({
                message: "Total copies must be a positive integer"
            });
        }

        data.totalCopies = Number(data.totalCopies);

        // Check for an existing ISBN before creating the book.
        const existingBook = await Book.findOne({
            isbn: data.isbn
        });

        if (existingBook) {
            return duplicateIsbnResponse(res);
        }

        // New books start with all copies available.
        // Clients cannot directly set availableCopies.
        data.availableCopies = data.totalCopies;

        try {
            const book = await Book.create(data);

            return res.status(201).json(book);
        } catch (error) {
            // Handles simultaneous requests that try to use the same ISBN.
            if (isDuplicateIsbnError(error)) {
                return duplicateIsbnResponse(res);
            }

            throw error;
        }
    })
);

// UPDATE BOOK DETAILS
r.put(
    "/:id",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid book ID"
            });
        }

        const data = getBookData(req.body);

        const book = await Book.findById(req.params.id);

        if (!book) {
            return res.status(404).json({
                message: "Book not found"
            });
        }

        // Do not allow availableCopies to be edited directly.
        // It is controlled by issuing and returning books.
        delete data.availableCopies;

        // Check whether another book already uses this ISBN.
        if (data.isbn !== undefined) {
            const existingBook = await Book.findOne({
                isbn: data.isbn,
                _id: { $ne: book._id }
            });

            if (existingBook) {
                return duplicateIsbnResponse(res);
            }
        }

        // If totalCopies changes, account for books currently on loan.
        if (data.totalCopies !== undefined) {
            const newTotal = Number(data.totalCopies);

            if (!Number.isInteger(newTotal) || newTotal < 1) {
                return res.status(400).json({
                    message: "Total copies must be a positive integer"
                });
            }

            const activeLoans = await Transaction.countDocuments({
                book: book._id,
                status: { $in: ["issued", "overdue"] }
            });

            if (newTotal < activeLoans) {
                return res.status(400).json({
                    message: `Cannot set total copies below ${activeLoans}, because that many copies are currently on loan`
                });
            }

            data.totalCopies = newTotal;
            data.availableCopies = newTotal - activeLoans;
        }

        Object.assign(book, data);

        try {
            await book.save();

            return res.json(book);
        } catch (error) {
            // Handles duplicate ISBN errors even if another request
            // inserts the ISBN after our initial check.
            if (isDuplicateIsbnError(error)) {
                return duplicateIsbnResponse(res);
            }

            throw error;
        }
    })
);

// DELETE BOOK
r.delete(
    "/:id",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid book ID"
            });
        }

        const book = await Book.findById(req.params.id);

        if (!book) {
            return res.status(404).json({
                message: "Book not found"
            });
        }

        // Preserve borrowing history and reservation references.
        const hasTransactions = await Transaction.exists({
            book: book._id
        });

        const hasReservations = await Reservation.exists({
            book: book._id
        });

        if (hasTransactions || hasReservations) {
            return res.status(400).json({
                message: "Cannot delete this book because it has borrowing or reservation history"
            });
        }

        await Book.findByIdAndDelete(book._id);

        res.json({
            message: "Book deleted successfully"
        });
    })
);

export default r;
