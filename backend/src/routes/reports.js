
import { Router } from "express";
import { Book, User, Transaction } from "../models.js";
import { protect, allow, asyncHandler } from "../middleware.js";

const r = Router();

const staffOnly = [
    protect,
    allow("admin", "librarian")
];

// DASHBOARD SUMMARY
r.get(
    "/dashboard",
    ...staffOnly,
    asyncHandler(async (_req, res) => {
        const now = new Date();

        const [
            books,
            members,
            issued,
            overdue,
            fines
        ] = await Promise.all([
            Book.aggregate([
                {
                    $group: {
                        _id: null,
                        total: { $sum: "$totalCopies" },
                        available: { $sum: "$availableCopies" },
                        titles: { $sum: 1 }
                    }
                }
            ]),

            User.countDocuments({
                role: "member",
                isActive: true
            }),

            Transaction.countDocuments({
                status: "issued"
            }),

            Transaction.countDocuments({
                status: { $in: ["issued", "overdue"] },
                dueDate: { $lt: now }
            }),

            Transaction.aggregate([
                { $match: { finePaid: true } },
                {
                    $group: {
                        _id: null,
                        total: { $sum: "$fineAmount" }
                    }
                }
            ])
        ]);

        res.json({
            totalBooks: books[0]?.titles || 0,
            totalCopies: books[0]?.total || 0,
            availableCopies: books[0]?.available || 0,
            members,
            issued,
            overdue,
            finesCollected: fines[0]?.total || 0
        });
    })
);

// OVERDUE REPORT
r.get(
    "/overdue",
    ...staffOnly,
    asyncHandler(async (_req, res) => {
        const transactions = await Transaction.find({
            status: { $in: ["issued", "overdue"] },
            dueDate: { $lt: new Date() }
        })
            .populate("book")
            .populate("member")
            .sort({ dueDate: 1 });

        res.json(transactions);
    })
);

// POPULAR BOOKS REPORT
r.get(
    "/popular-books",
    ...staffOnly,
    asyncHandler(async (_req, res) => {
        const popularBooks = await Transaction.aggregate([
            {
                $group: {
                    _id: "$book",
                    borrowCount: { $sum: 1 }
                }
            },
            { $sort: { borrowCount: -1 } },
            { $limit: 10 },
            {
                $lookup: {
                    from: "books",
                    localField: "_id",
                    foreignField: "_id",
                    as: "book"
                }
            },
            { $unwind: "$book" },
            {
                $project: {
                    _id: 0,
                    book: 1,
                    borrowCount: 1
                }
            }
        ]);

        res.json(popularBooks);
    })
);

// MONTHLY BORROWING REPORT
r.get(
    "/monthly",
    ...staffOnly,
    asyncHandler(async (_req, res) => {
        const year = Number(_req.query.year || new Date().getFullYear());

        if (!Number.isInteger(year) || year < 2000 || year > 2100) {
            return res.status(400).json({
                message: "Invalid year"
            });
        }

        const start = new Date(year, 0, 1);
        const end = new Date(year + 1, 0, 1);

        const report = await Transaction.aggregate([
            {
                $match: {
                    issueDate: { $gte: start, $lt: end }
                }
            },
            {
                $group: {
                    _id: { $month: "$issueDate" },
                    totalIssues: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        res.json({
            year,
            months: report
        });
    })
);

// FINE REPORT
r.get(
    "/fines",
    ...staffOnly,
    asyncHandler(async (_req, res) => {
        const report = await Transaction.find({
            fineAmount: { $gt: 0 }
        })
            .populate("book", "title isbn")
            .populate("member", "name email memberId")
            .select("fineAmount finePaid returnDate dueDate");

        const totalFines = report.reduce(
            (sum, item) => sum + item.fineAmount,
            0
        );

        const collected = report
            .filter(item => item.finePaid)
            .reduce((sum, item) => sum + item.fineAmount, 0);

        res.json({
            totalFines,
            collected,
            outstanding: totalFines - collected,
            transactions: report
        });
    })
);

export default r;
