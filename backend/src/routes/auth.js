
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { body, validationResult } from "express-validator";
import { User } from "../models.js";
import { protect, asyncHandler } from "../middleware.js";

const r = Router();

const issueToken = (u) => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is not configured");
    }

    return jwt.sign(
        {
            id: u._id,
            role: u.role,
            name: u.name,
            email: u.email
        },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
    );
};

const safeUser = (u) => ({
    id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    memberId: u.memberId
});

// MEMBER REGISTRATION
r.post(
    "/register",
    [
        body("name").trim().notEmpty()
            .withMessage("Name is required"),

        body("email").trim().isEmail()
            .withMessage("Enter a valid email address")
            .normalizeEmail(),

        body("password").isLength({ min: 6 })
            .withMessage("Password must contain at least 6 characters"),

        body("memberId").trim().notEmpty()
            .withMessage("Member ID is required")
    ],
    asyncHandler(async (req, res) => {
        const errors = validationResult(req);

        if (!errors.isEmpty()) {
            return res.status(400).json({
                message: errors.array()[0].msg
            });
        }

        const { name, email, password, phone } = req.body;
        const memberId = req.body.memberId.trim();

        const existingUser = await User.findOne({
            $or: [
                { email },
                { memberId }
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Email or member ID already exists"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        // Role is deliberately not accepted from the request.
        // New registrations are always members.
        const user = await User.create({
            name,
            email,
            password: hashedPassword,
            memberId,
            phone
        });

        res.status(201).json({
            token: issueToken(user),
            user: safeUser(user)
        });
    })
);

// USER LOGIN
r.post(
    "/login",
    asyncHandler(async (req, res) => {
        const email = req.body?.email?.trim().toLowerCase();
        const password = req.body?.password;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const user = await User.findOne({
            email,
            isActive: true
        });

        if (!user || !await bcrypt.compare(password, user.password)) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        res.json({
            token: issueToken(user),
            user: safeUser(user)
        });
    })
);

// GET CURRENT USER
r.get("/me", protect, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select("-password");

  if (!user || !user.isActive) {
    return res.status(401).json({ message: "User not found or inactive" });
  }

  res.json({
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      memberId: user.memberId
    }
  });
}));

export default r;
