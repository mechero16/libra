
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "./src/routes/auth.js";
import bookRoutes from "./src/routes/books.js";
import categoryRoutes from "./src/routes/categories.js";
import transactionRoutes from "./src/routes/transactions.js";
import reservationRoutes from "./src/routes/reservations.js";
import reportRoutes from "./src/routes/reports.js";
import settingsRoutes from "./src/routes/settings.js";
import userRoutes from "./src/routes/users.js";

import { ensureDefaultAdmin } from "./src/seedAdmin.js";

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

// Validate essential environment variables.
const requiredEnv = ["MONGO_URI", "JWT_SECRET"];

for (const key of requiredEnv) {
    if (!process.env[key]) {
        console.error(`Missing required environment variable: ${key}`);
        process.exit(1);
    }
}

// Middleware
app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173"
}));

app.use(express.json({ limit: "1mb" }));

// Health check
app.get("/api/health", (_req, res) => {
    res.json({
        status: "ok",
        service: "Library Management API"
    });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/books", bookRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/users", userRoutes);

// Handle unknown routes
app.use((req, res) => {
    res.status(404).json({
        message: `Route not found: ${req.method} ${req.originalUrl}`
    });
});

// Central error handler
app.use((err, _req, res, _next) => {
    console.error("API Error:", err);

    if (err.type === "entity.parse.failed") {
        return res.status(400).json({
            message: "Invalid JSON request body"
        });
    }

    res.status(err.status || 500).json({
        message: err.status && err.status < 500
            ? err.message
            : "Internal server error"
    });
});

// Start server only after database and seeder are ready.
async function startServer() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("MongoDB connected successfully.");

        await ensureDefaultAdmin();

        app.listen(port, () => {
            console.log(`API running on http://localhost:${port}`);
            console.log(`Health check: http://localhost:${port}/api/health`);
        });
    } catch (error) {
        console.error("Startup failed:", error.message);
        await mongoose.disconnect();
        process.exit(1);
    }
}

// Graceful shutdown
async function shutdown() {
    console.log("\nShutting down server...");

    try {
        await mongoose.disconnect();
        console.log("MongoDB disconnected.");
        process.exit(0);
    } catch (error) {
        console.error("Shutdown error:", error.message);
        process.exit(1);
    }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

startServer();
