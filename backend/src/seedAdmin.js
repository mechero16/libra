
import bcrypt from "bcryptjs";
import {
    User,
    Book,
    Category,
    Transaction,
    Reservation,
    Settings
} from "./models.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days) {
    return new Date(Date.now() - days * DAY_MS);
}

function daysFromNow(days) {
    return new Date(Date.now() + days * DAY_MS);
}

export async function ensureDefaultAdmin() {
    // ==========================================
    // 1. CREATE DEFAULT ADMIN
    // ==========================================

    const name = process.env.ADMIN_NAME?.trim();
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!name || !email || !adminPassword) {
        throw new Error(
            "ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD must be configured in .env"
        );
    }

    if (adminPassword.length < 8) {
        throw new Error("ADMIN_PASSWORD must contain at least 8 characters.");
    }

    const existingAdmin = await User.findOne({ email });

    if (existingAdmin) {
        console.log("Admin account already exists. Existing credentials preserved.");
    } else {
        const passwordHash = await bcrypt.hash(adminPassword, 12);

        await User.create({
            name,
            email,
            password: passwordHash,
            role: "admin",
            memberId: `ADMIN-${Date.now()}`,
            isActive: true
        });

        console.log("Admin account created:", email);
    }

    // ==========================================
    // 2. CREATE DEFAULT CATEGORIES
    // ==========================================

    const categoryData = [
        {
            name: "Computer Science",
            description: "Programming and technology"
        },
        {
            name: "Science",
            description: "Scientific studies"
        },
        {
            name: "Fiction",
            description: "Novels and stories"
        },
        {
            name: "Business",
            description: "Business and management"
        },
        {
            name: "History",
            description: "Historical books"
        }
    ];

    for (const category of categoryData) {
        await Category.updateOne(
            { name: category.name },
            { $setOnInsert: category },
            { upsert: true }
        );
    }

    const categories = await Category.find();

    const categoryMap = Object.fromEntries(
        categories.map(category => [category.name, category._id])
    );

    // ==========================================
    // 3. CREATE SAMPLE BOOKS
    // ==========================================

    const bookData = [
        {
            title: "Clean Code",
            author: "Robert C. Martin",
            isbn: "9780132350884",
            category: categoryMap["Computer Science"],
            publisher: "Prentice Hall",
            publishedYear: 2008,
            totalCopies: 4,
            availableCopies: 4,
            shelfLocation: "A-101",
            coverImage: "https://covers.openlibrary.org/b/isbn/9780132350884-L.jpg"
        },
        {
            title: "Introduction to Algorithms",
            author: "Thomas H. Cormen",
            isbn: "9780262046305",
            category: categoryMap["Computer Science"],
            publisher: "MIT Press",
            publishedYear: 2022,
            totalCopies: 5,
            availableCopies: 5,
            shelfLocation: "A-102",
            coverImage: "https://covers.openlibrary.org/b/isbn/9780262046305-L.jpg"
        },
        {
            title: "A Brief History of Time",
            author: "Stephen Hawking",
            isbn: "9780553380163",
            category: categoryMap["Science"],
            publisher: "Bantam",
            publishedYear: 1998,
            totalCopies: 4,
            availableCopies: 4,
            shelfLocation: "B-101",
            coverImage: "https://covers.openlibrary.org/b/isbn/9780553380163-L.jpg"
        },
        {
            title: "The Alchemist",
            author: "Paulo Coelho",
            isbn: "9780061122415",
            category: categoryMap["Fiction"],
            publisher: "HarperOne",
            publishedYear: 2014,
            totalCopies: 6,
            availableCopies: 6,
            shelfLocation: "C-101",
            coverImage: "https://covers.openlibrary.org/b/isbn/9780061122415-L.jpg"
        },
        {
            title: "1984",
            author: "George Orwell",
            isbn: "9780451524935",
            category: categoryMap["Fiction"],
            publisher: "Signet Classics",
            publishedYear: 1950,
            totalCopies: 5,
            availableCopies: 5,
            shelfLocation: "C-102",
            coverImage: "https://covers.openlibrary.org/b/isbn/9780451524935-L.jpg"
        },
        {
            title: "The Lean Startup",
            author: "Eric Ries",
            isbn: "9780307887894",
            category: categoryMap["Business"],
            publisher: "Crown Business",
            publishedYear: 2011,
            totalCopies: 4,
            availableCopies: 4,
            shelfLocation: "D-101",
            coverImage: "https://covers.openlibrary.org/b/isbn/9780307887894-L.jpg"
        },
        {
            title: "Sapiens",
            author: "Yuval Noah Harari",
            isbn: "9780062316097",
            category: categoryMap["History"],
            publisher: "Harper",
            publishedYear: 2015,
            totalCopies: 4,
            availableCopies: 4,
            shelfLocation: "E-101",
            coverImage: "https://covers.openlibrary.org/b/isbn/9780062316097-L.jpg"
        }
    ];

    for (const book of bookData) {
        // Create a book if it does not exist.
        await Book.updateOne(
            { isbn: book.isbn },
            { $setOnInsert: book },
            { upsert: true }
        );

        // Update the cover image even for existing books.
        await Book.updateOne(
            { isbn: book.isbn },
            { $set: { coverImage: book.coverImage } }
        );
    }

    console.log("Sample books and cover images checked.");

    // ==========================================
    // 4. CREATE DEMO ACCOUNTS
    // ==========================================

    const demoPassword = process.env.DEMO_PASSWORD;

    if (!demoPassword) {
        console.log("DEMO_PASSWORD not configured. Skipping demo accounts.");
    } else {
        if (demoPassword.length < 8) {
            throw new Error("DEMO_PASSWORD must contain at least 8 characters.");
        }

        const demoPasswordHash = await bcrypt.hash(demoPassword, 12);

        const dummyUsers = [
            {
                name: "Demo Librarian",
                email: "librarian@library.com",
                memberId: "LIB001",
                role: "librarian"
            },
            {
                name: "Rahul Sharma",
                email: "rahul@library.com",
                memberId: "MEM001",
                role: "member"
            },
            {
                name: "Priya Kumar",
                email: "priya@library.com",
                memberId: "MEM002",
                role: "member"
            },
            {
                name: "Arjun Rao",
                email: "arjun@library.com",
                memberId: "MEM003",
                role: "member"
            },
            {
                name: "Sneha Patel",
                email: "sneha@library.com",
                memberId: "MEM004",
                role: "member"
            }
        ];

        for (const user of dummyUsers) {
            await User.updateOne(
                { email: user.email },
                {
                    $setOnInsert: {
                        ...user,
                        password: demoPasswordHash,
                        isActive: true
                    }
                },
                { upsert: true }
            );
        }

        console.log("Demo accounts checked.");
    }

    // ==========================================
    // 5. CREATE DEFAULT LIBRARY SETTINGS
    // ==========================================

    await Settings.updateOne(
        { key: "global" },
        {
            $setOnInsert: {
                key: "global",
                loanPeriodDays: 14,
                finePerDay: 5,
                maxBooksPerMember: 3,
                maxUnpaidFine: 50
            }
        },
        { upsert: true }
    );

    const settings = await Settings.findOne({ key: "global" });

    const finePerDay = settings.finePerDay;

    // ==========================================
    // 6. CREATE DEMO TRANSACTIONS & RESERVATIONS
    // ==========================================

    // Demo transactions are only created when DEMO_PASSWORD is enabled.
    if (demoPassword) {
        const librarian = await User.findOne({
            email: "librarian@library.com"
        });

        const rahul = await User.findOne({
            email: "rahul@library.com"
        });

        const priya = await User.findOne({
            email: "priya@library.com"
        });

        const arjun = await User.findOne({
            email: "arjun@library.com"
        });

        const sneha = await User.findOne({
            email: "sneha@library.com"
        });

        if (!librarian || !rahul || !priya || !arjun || !sneha) {
            throw new Error("Demo accounts could not be loaded.");
        }

        // ------------------------------------------
        // DEMO-ONLY BOOKS
        // ------------------------------------------

        const demoBooks = [
            {
                title: "Demo Book - Active Loans",
                author: "Library Demo",
                isbn: "DEMO-LOAN-001",
                category: categoryMap["Computer Science"],
                publisher: "Demo Publications",
                publishedYear: 2024,
                totalCopies: 3,
                availableCopies: 1,
                shelfLocation: "DEMO-A1",
                coverImage: "https://covers.openlibrary.org/b/isbn/9780132350884-L.jpg"
            },
            {
                title: "Demo Book - Reservation Queue",
                author: "Library Demo",
                isbn: "DEMO-RESERVE-001",
                category: categoryMap["Fiction"],
                publisher: "Demo Publications",
                publishedYear: 2024,
                totalCopies: 1,
                availableCopies: 0,
                shelfLocation: "DEMO-B1",
                coverImage: "https://covers.openlibrary.org/b/isbn/9780061122415-L.jpg"
            },
            {
                title: "Demo Book - Available Reservation",
                author: "Library Demo",
                isbn: "DEMO-AVAILABLE-001",
                category: categoryMap["Business"],
                publisher: "Demo Publications",
                publishedYear: 2024,
                totalCopies: 1,
                availableCopies: 1,
                shelfLocation: "DEMO-C1",
                coverImage: "https://covers.openlibrary.org/b/isbn/9780307887894-L.jpg"
            }
        ];

        for (const book of demoBooks) {
            await Book.updateOne(
                { isbn: book.isbn },
                { $setOnInsert: book },
                { upsert: true }
            );
        }

        const activeLoanBook = await Book.findOne({
            isbn: "DEMO-LOAN-001"
        });

        const reservationBook = await Book.findOne({
            isbn: "DEMO-RESERVE-001"
        });

        const availableReservationBook = await Book.findOne({
            isbn: "DEMO-AVAILABLE-001"
        });

        // ------------------------------------------
        // TRANSACTION HELPER
        // ------------------------------------------

        async function createDemoTransaction(data) {
            await Transaction.updateOne(
                { demoKey: data.demoKey },
                { $setOnInsert: data },
                { upsert: true }
            );
        }

        // 1. Currently issued book.
        // Due date is 9 days from now.
        await createDemoTransaction({
            demoKey: "demo-current-issued",
            book: activeLoanBook._id,
            member: rahul._id,
            issuedBy: librarian._id,
            issueDate: daysAgo(5),
            dueDate: daysFromNow(9),
            status: "issued",
            fineAmount: 0,
            finePaid: false
        });

        // 2. Overdue book.
        // Due date was 5 days ago.
        // Illustrative fine at seeding: 5 * finePerDay.
        await createDemoTransaction({
            demoKey: "demo-overdue",
            book: activeLoanBook._id,
            member: priya._id,
            issuedBy: librarian._id,
            issueDate: daysAgo(20),
            dueDate: daysAgo(5),
            status: "overdue",
            fineAmount: 0,
            finePaid: false
        });

        // 3. Returned book with an unpaid fine.
        // Returned 5 days after its due date.
        await createDemoTransaction({
            demoKey: "demo-returned-unpaid",
            book: activeLoanBook._id,
            member: arjun._id,
            issuedBy: librarian._id,
            issueDate: daysAgo(20),
            dueDate: daysAgo(10),
            returnDate: daysAgo(5),
            status: "returned",
            fineAmount: 5 * finePerDay,
            finePaid: false
        });

        // 4. Returned book with a paid fine.
        // Returned 3 days after its due date.
        await createDemoTransaction({
            demoKey: "demo-returned-paid",
            book: activeLoanBook._id,
            member: sneha._id,
            issuedBy: librarian._id,
            issueDate: daysAgo(20),
            dueDate: daysAgo(10),
            returnDate: daysAgo(7),
            status: "returned",
            fineAmount: 3 * finePerDay,
            finePaid: true
        });

        // 5. Active loan for the reservation book.
        await createDemoTransaction({
            demoKey: "demo-reservation-book-loan",
            book: reservationBook._id,
            member: rahul._id,
            issuedBy: librarian._id,
            issueDate: daysAgo(3),
            dueDate: daysFromNow(11),
            status: "issued",
            fineAmount: 0,
            finePaid: false
        });

        // ------------------------------------------
        // RESERVATION HELPER
        // ------------------------------------------

        async function createDemoReservation(data) {
            await Reservation.updateOne(
                { demoKey: data.demoKey },
                { $setOnInsert: data },
                { upsert: true }
            );
        }

        // 1. Pending reservation.
        // The only copy is currently issued to Rahul.
        await createDemoReservation({
            demoKey: "demo-pending-reservation",
            book: reservationBook._id,
            member: priya._id,
            reservedAt: daysAgo(2),
            status: "pending"
        });

        // 2. Available reservation.
        // A copy is ready for Arjun to collect.
        await createDemoReservation({
            demoKey: "demo-available-reservation",
            book: availableReservationBook._id,
            member: arjun._id,
            reservedAt: daysAgo(1),
            expiresAt: daysFromNow(2),
            status: "available"
        });

        // ------------------------------------------
        // INVENTORY CONSISTENCY
        // ------------------------------------------

        // These dedicated demo books have a known initial stock.
        // Do not reset their stock on every restart because users
        // may issue and return them during a demonstration.

        await Book.updateOne(
            {
                isbn: "DEMO-LOAN-001",
                availableCopies: { $exists: false }
            },
            { $set: { availableCopies: 1 } }
        );

        console.log("Demo transactions checked.");
        console.log("Demo reservations checked.");
        console.log("Demo fines checked.");
    }

    // ==========================================
    // 7. COMPLETION
    // ==========================================

    console.log("\n========== LIBRARY SEED COMPLETED ==========");
    console.log("Admin account checked.");
    console.log("Default categories checked.");
    console.log("Sample books and cover images checked.");
    console.log("Library settings checked.");

    if (demoPassword) {
        console.log("Demo accounts checked.");
        console.log("Demo transactions checked.");
        console.log("Demo reservations checked.");
        console.log("Demo fine records checked.");
    } else {
        console.log("Demo data skipped because DEMO_PASSWORD is not configured.");
    }

    console.log("Existing account passwords were not changed.");
    console.log("============================================");
}
