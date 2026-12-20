
import jwt from "jsonwebtoken";
import { User } from "./models.js";

// AUTHENTICATION MIDDLEWARE
export async function protect(req, res, next) {
    const token = req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice(7)
        : null;

    if (!token) {
        return res.status(401).json({
            message: "Authentication required"
        });
    }

    if (!process.env.JWT_SECRET) {
        return next(new Error("JWT_SECRET is not configured"));
    }

    let decoded;

    // Verify JWT
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return res.status(401).json({
            message: "Invalid or expired token"
        });
    }

    // Verify current user in database
    try {
        const user = await User.findById(decoded.id).select("-password");

        if (!user) {
            return res.status(401).json({
                message: "User account no longer exists"
            });
        }

        if (!user.isActive) {
            return res.status(403).json({
                message: "Your account has been deactivated"
            });
        }

        // Always use current database information.
        // Do not trust the role stored in an old JWT.
        req.user = {
            id: String(user._id),
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            memberId: user.memberId
        };

        next();

    } catch (error) {
        next(error);
    }
}

// ROLE AUTHORIZATION MIDDLEWARE
export const allow = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({
            message: "You do not have permission"
        });
    }

    next();
};

// ASYNC ERROR HANDLER
export const asyncHandler = (fn) =>
    (req, res, next) =>
        Promise.resolve(fn(req, res, next)).catch(next);
