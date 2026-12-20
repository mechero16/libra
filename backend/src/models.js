
import mongoose from "mongoose";

const { Schema, model } = mongoose;

const userSchema = new Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ["admin", "librarian", "member"],
        default: "member"
    },
    memberId: {
        type: String,
        unique: true,
        sparse: true,
        trim: true
    },
    phone: {
        type: String,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, { timestamps: true });

const bookSchema = new Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        index: "text"
    },
    author: {
        type: String,
        required: true,
        trim: true,
        index: "text"
    },
    isbn: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    category: {
        type: Schema.Types.ObjectId,
        ref: "Category"
    },
    publisher: {
        type: String,
        trim: true
    },
    publishedYear: {
        type: Number,
        min: 0
    },
    totalCopies: {
        type: Number,
        required: true,
        min: 1,
        validate: {
            validator: Number.isInteger,
            message: "Total copies must be a whole number"
        }
    },
    availableCopies: {
        type: Number,
        default: 0,
        min: 0,
        validate: {
            validator: Number.isInteger,
            message: "Available copies must be a whole number"
        }
    },
    coverImage: String,
    shelfLocation: String
}, { timestamps: true });

bookSchema.index({
  title: "text",
  author: "text"
});

bookSchema.pre("validate", function(next) {
    if (this.availableCopies > this.totalCopies) {
        this.invalidate(
            "availableCopies",
            "Available copies cannot exceed total copies"
        );
    }
    next();
});

const categorySchema = new Schema({
    name: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    description: {
        type: String,
        trim: true
    }
}, { timestamps: true });

const transactionSchema = new Schema({
    demoKey: {
    type: String,
    unique: true,
    sparse: true
},
    book: {
        type: Schema.Types.ObjectId,
        ref: "Book",
        required: true
    },
    member: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    issuedBy: {
        type: Schema.Types.ObjectId,
        ref: "User"
    },
    issueDate: {
        type: Date,
        default: Date.now
    },
    dueDate: {
        type: Date,
        required: true
    },
    returnDate: Date,
    renewCount: {
        type: Number,
        default: 0,
        min: 0,
        max: 1,
        validate: Number.isInteger
    },
    fineAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    finePaid: {
        type: Boolean,
        default: false
    },
    status: {
        type: String,
        enum: ["issued", "returned", "overdue"],
        default: "issued"
    }
}, { timestamps: true });


const reservationSchema = new Schema({
    demoKey: {
    type: String,
    unique: true,
    sparse: true
},
    book: {
        type: Schema.Types.ObjectId,
        ref: "Book",
        required: true
    },
    member: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    reservedAt: {
        type: Date,
        default: Date.now
    },
    expiresAt: {
        type: Date,
        default: null
    },
    fulfilledAt: {
        type: Date,
        default: null
    },
    cancelledAt: {
        type: Date,
        default: null
    },
    status: {
        type: String,
        enum: [
            "pending",
            "available",
            "fulfilled",
            "cancelled",
            "expired"
        ],
        default: "pending"
    }
}, { timestamps: true });

reservationSchema.index(
    { book: 1, member: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: { $in: ["pending", "available"] }
        }
    }
);

reservationSchema.index({
    book: 1,
    status: 1,
    reservedAt: 1
});

reservationSchema.index({
    member: 1,
    createdAt: -1
});

const settingsSchema = new Schema({

   key: {
    type: String,
    default: "global",
    unique: true,
    required: true
  },

    loanPeriodDays: {
        type: Number,
        default: 14,
        min: 1,
        validate: Number.isInteger
    },
    finePerDay: {
        type: Number,
        default: 5,
        min: 0
    },
    maxBooksPerMember: {
        type: Number,
        default: 3,
        min: 1,
        validate: Number.isInteger
    },
    maxUnpaidFine: {
        type: Number,
        default: 50,
        min: 0
    }
}, { timestamps: true });

export const User = model("User", userSchema);
export const Book = model("Book", bookSchema);
export const Category = model("Category", categorySchema);
export const Transaction = model("Transaction", transactionSchema);
export const Reservation = model("Reservation", reservationSchema);
export const Settings = model("Settings", settingsSchema);
