
import { Router } from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import {
  User,
  Transaction,
  Reservation
} from "../models.js";

import {
  protect,
  allow,
  asyncHandler
} from "../middleware.js";

const r = Router();

const validId = (id) => mongoose.isValidObjectId(id);

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const safeUser = (user) => ({
  id: user._id,
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  memberId: user.memberId,
  phone: user.phone,
  isActive: user.isActive,
  createdAt: user.createdAt
});

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// GET USERS
// Admin and librarian can view members.
// Only admin can view librarians.
r.get(
  "/",
  protect,
  allow("admin", "librarian"),
  asyncHandler(async (req, res) => {
    const role = req.query.role || "member";

    if (!["member", "librarian"].includes(role)) {
      return res.status(400).json({
        message: "Invalid user role"
      });
    }

    if (role === "librarian" && req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only administrators can view librarians"
      });
    }

    const q = String(req.query.q || "").trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = 20;

    const filter = { role };

    if (q) {
      const safeQuery = escapeRegex(q);

      filter.$or = [
        { name: { $regex: safeQuery, $options: "i" } },
        { email: { $regex: safeQuery, $options: "i" } },
        { memberId: { $regex: safeQuery, $options: "i" } }
      ];
    }

    const [items, total] = await Promise.all([
      User.find(filter)
        .select("-password")
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit),

      User.countDocuments(filter)
    ]);

    res.json({
      items: items.map(safeUser),
      total,
      page,
      pages: Math.ceil(total / limit)
    });
  })
);

// CREATE MEMBER
// Admin and librarian can register members.
r.post(
  "/members",
  protect,
  allow("admin", "librarian"),
  asyncHandler(async (req, res) => {
    const name = req.body.name?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password;
    const phone = req.body.phone?.trim();
    const memberId = req.body.memberId?.trim();

    if (!name || !email || !password || !memberId) {
      return res.status(400).json({
        message: "Name, email, password and member ID are required"
      });
    }

    if (!validEmail(email)) {
      return res.status(400).json({
        message: "Enter a valid email address"
      });
    }

    if (typeof password !== "string" || password.length < 6) {
      return res.status(400).json({
        message: "Password must contain at least 6 characters"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    try {
      const member = await User.create({
        name,
        email,
        password: hashedPassword,
        phone,
        memberId,
        role: "member"
      });

      return res.status(201).json(safeUser(member));
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          message: "Email or member ID already exists"
        });
      }

      throw error;
    }
  })
);

// CREATE LIBRARIAN
// Admin only.
r.post(
  "/librarians",
  protect,
  allow("admin"),
  asyncHandler(async (req, res) => {
    const name = req.body.name?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password;
    const phone = req.body.phone?.trim();

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Name, email and password are required"
      });
    }

    if (!validEmail(email)) {
      return res.status(400).json({
        message: "Enter a valid email address"
      });
    }

    if (typeof password !== "string" || password.length < 6) {
      return res.status(400).json({
        message: "Password must contain at least 6 characters"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    try {
      const librarian = await User.create({
        name,
        email,
        password: hashedPassword,
        phone,
        role: "librarian"
      });

      return res.status(201).json(safeUser(librarian));
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          message: "Email already exists"
        });
      }

      throw error;
    }
  })
);

// UPDATE USER DETAILS
// Admin and librarian can edit members.
// Only admin can edit librarian accounts.
r.put(
  "/:id",
  protect,
  allow("admin", "librarian"),
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    const user = await User.findById(req.params.id);

    if (!user || !["member", "librarian"].includes(user.role)) {
      return res.status(404).json({
        message: "Member or librarian not found"
      });
    }

    if (req.user.role === "librarian" && user.role !== "member") {
      return res.status(403).json({
        message: "Librarians can only edit member accounts"
      });
    }

    const { name, email, phone, memberId } = req.body;

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          message: "Name cannot be empty"
        });
      }

      user.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string" || !validEmail(email.trim())) {
        return res.status(400).json({
          message: "Enter a valid email address"
        });
      }

      user.email = email.trim().toLowerCase();
    }

    if (phone !== undefined) {
      user.phone = String(phone).trim();
    }

    if (memberId !== undefined) {
      if (user.role !== "member") {
        return res.status(400).json({
          message: "Member ID is only used for member accounts"
        });
      }

      if (typeof memberId !== "string" || !memberId.trim()) {
        return res.status(400).json({
          message: "Member ID cannot be empty"
        });
      }

      user.memberId = memberId.trim();
    }

    try {
      await user.save();
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          message: "Email or member ID already exists"
        });
      }

      throw error;
    }

    return res.json(safeUser(user));
  })
);

// UPDATE USER STATUS
// Admin and librarian can manage members.
// Only admin can manage librarian accounts.
r.put(
  "/:id/status",
  protect,
  allow("admin", "librarian"),
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    if (typeof req.body.isActive !== "boolean") {
      return res.status(400).json({
        message: "isActive must be true or false"
      });
    }

    const user = await User.findById(req.params.id);

    if (!user || !["member", "librarian"].includes(user.role)) {
      return res.status(404).json({
        message: "Member or librarian not found"
      });
    }

    if (req.user.role === "librarian" && user.role !== "member") {
      return res.status(403).json({
        message: "Librarians can only manage member accounts"
      });
    }

    if (
      String(user._id) === req.user.id &&
      !req.body.isActive
    ) {
      return res.status(400).json({
        message: "You cannot deactivate your own account"
      });
    }

    user.isActive = req.body.isActive;
    await user.save();

    return res.json(safeUser(user));
  })
);

// RESET USER PASSWORD
// Admin and librarian can reset member passwords.
// Only admin can reset librarian passwords.
r.put(
  "/:id/password",
  protect,
  allow("admin", "librarian"),
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    const password = req.body.password;

    if (
      typeof password !== "string" ||
      password.length < 6
    ) {
      return res.status(400).json({
        message: "Password must contain at least 6 characters"
      });
    }

    const user = await User.findById(req.params.id);

    if (!user || !["member", "librarian"].includes(user.role)) {
      return res.status(404).json({
        message: "Member or librarian not found"
      });
    }

    if (req.user.role === "librarian" && user.role !== "member") {
      return res.status(403).json({
        message: "Librarians can only reset member passwords"
      });
    }

    user.password = await bcrypt.hash(password, 12);
    await user.save();

    return res.json({
      message: "Password updated successfully"
    });
  })
);

// PERMANENTLY DELETE USER
// Admin only.
// Accounts with borrowing history or reservations cannot be deleted.
r.delete(
  "/:id",
  protect,
  allow("admin"),
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    const user = await User.findById(req.params.id);

    if (!user || !["member", "librarian"].includes(user.role)) {
      return res.status(404).json({
        message: "Member or librarian not found"
      });
    }

    const [transactionCount, reservationCount] = await Promise.all([
      Transaction.countDocuments({
        member: user._id
      }),

      Reservation.countDocuments({
        member: user._id
      })
    ]);

    if (transactionCount > 0 || reservationCount > 0) {
      return res.status(409).json({
        message:
          "This account has borrowing history or reservations. Deactivate it instead of permanently deleting it."
      });
    }

    await User.deleteOne({
      _id: user._id
    });

    return res.json({
      message: "User permanently deleted successfully"
    });
  })
);

// MEMBER BORROWING HISTORY
// Admin and librarian can view member history.
r.get(
  "/:id/history",
  protect,
  allow("admin", "librarian"),
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    const user = await User.findOne({
      _id: req.params.id,
      role: "member"
    });

    if (!user) {
      return res.status(404).json({
        message: "Member not found"
      });
    }

    const history = await Transaction.find({
      member: user._id
    })
      .populate("book")
      .sort({ createdAt: -1 });

    return res.json({
      member: safeUser(user),
      history
    });
  })
);

export default r;
