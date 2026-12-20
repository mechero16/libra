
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


// ==========================================
// REPORT EXPORT - CSV
// Admin and Librarian only
// ==========================================

const csvCell = (value) => {
    let text = "";

    if (value === null || value === undefined) {
        text = "";
    } else if (value instanceof Date) {
        text = value.toISOString().split("T")[0];
    } else {
        text = String(value);
    }

    // Prevent spreadsheet formula injection.
    if (/^[\s]*[=+\-@]/.test(text)) {
        text = "'" + text;
    }

    return `"${text.replace(/"/g, '""')}"`;
};

const sendCSV = (res, filename, headers, rows) => {
    const csv = [
        headers.map(csvCell).join(","),
        ...rows.map(row => row.map(csvCell).join(","))
    ].join("\r\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`
    );

    // UTF-8 BOM helps Excel display text correctly.
    res.send("\uFEFF" + csv);
};

// EXPORT REPORTS
r.get(
    "/export/:type",
    ...staffOnly,
    asyncHandler(async (req, res) => {
        const { type } = req.params;

        if (type === "books") {
            const books = await Book.find()
                .populate("category", "name")
                .sort({ title: 1 })
                .lean();

            return sendCSV(
                res,
                "library-books-report.csv",
                [
                    "Title",
                    "Author",
                    "ISBN",
                    "Category",
                    "Publisher",
                    "Published Year",
                    "Total Copies",
                    "Available Copies",
                    "Shelf Location"
                ],
                books.map(book => [
                    book.title,
                    book.author,
                    book.isbn,
                    book.category?.name,
                    book.publisher,
                    book.publishedYear,
                    book.totalCopies,
                    book.availableCopies,
                    book.shelfLocation
                ])
            );
        }

        if (type === "members") {
            const members = await User.find({ role: "member" })
                .select("name email memberId phone isActive createdAt")
                .sort({ name: 1 })
                .lean();

            return sendCSV(
                res,
                "library-members-report.csv",
                [
                    "Name",
                    "Email",
                    "Member ID",
                    "Phone",
                    "Account Status",
                    "Registration Date"
                ],
                members.map(member => [
                    member.name,
                    member.email,
                    member.memberId,
                    member.phone,
                    member.isActive ? "Active" : "Inactive",
                    member.createdAt
                ])
            );
        }

        if (type === "transactions") {
            const transactions = await Transaction.find()
                .populate("book", "title isbn")
                .populate("member", "name email memberId")
                .sort({ issueDate: -1 })
                .lean();

            return sendCSV(
                res,
                "library-transactions-report.csv",
                [
                    "Book",
                    "ISBN",
                    "Member",
                    "Member ID",
                    "Issue Date",
                    "Due Date",
                    "Return Date",
                    "Status",
                    "Fine Amount",
                    "Fine Paid"
                ],
                transactions.map(item => [
                    item.book?.title,
                    item.book?.isbn,
                    item.member?.name,
                    item.member?.memberId,
                    item.issueDate,
                    item.dueDate,
                    item.returnDate,
                    item.status,
                    item.fineAmount,
                    item.finePaid ? "Yes" : "No"
                ])
            );
        }

        if (type === "fines") {
            const transactions = await Transaction.find({
                fineAmount: { $gt: 0 }
            })
                .populate("book", "title isbn")
                .populate("member", "name email memberId")
                .sort({ dueDate: -1 })
                .lean();

            return sendCSV(
                res,
                "library-fines-report.csv",
                [
                    "Book",
                    "ISBN",
                    "Member",
                    "Member ID",
                    "Due Date",
                    "Fine Amount",
                    "Payment Status"
                ],
                transactions.map(item => [
                    item.book?.title,
                    item.book?.isbn,
                    item.member?.name,
                    item.member?.memberId,
                    item.dueDate,
                    item.fineAmount,
                    item.finePaid ? "Paid" : "Unpaid"
                ])
            );
        }

        return res.status(400).json({
            message: "Invalid report type. Choose books, members, transactions or fines."
        });
    })
);


export default r;
