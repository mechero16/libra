
import { Router } from "express";
import { Settings } from "../models.js";
import { protect, allow, asyncHandler } from "../middleware.js";

const r = Router();

const allowedFields = [
    "loanPeriodDays",
    "finePerDay",
    "maxBooksPerMember",
    "maxUnpaidFine"
];

const getSettings = async () => {
    let settings = await Settings.findOne();

    if (!settings) {
        settings = await Settings.create({});
    }

    return settings;
};

// GET LIBRARY SETTINGS
r.get(
    "/",
    protect,
    allow("admin"),
    asyncHandler(async (_req, res) => {
        const settings = await getSettings();
        res.json(settings);
    })
);

// UPDATE LIBRARY SETTINGS
r.put(
    "/",
    protect,
    allow("admin"),
    asyncHandler(async (req, res) => {
        const updates = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "Provide at least one valid setting to update"
            });
        }

        const integerFields = [
            "loanPeriodDays",
            "maxBooksPerMember"
        ];

        const numberFields = [
            "finePerDay",
            "maxUnpaidFine"
        ];

        for (const field of integerFields) {
            if (
                updates[field] !== undefined &&
                (!Number.isInteger(Number(updates[field])) ||
                    Number(updates[field]) < 1)
            ) {
                return res.status(400).json({
                    message: `${field} must be a positive integer`
                });
            }

            if (updates[field] !== undefined) {
                updates[field] = Number(updates[field]);
            }
        }

        for (const field of numberFields) {
            if (
                updates[field] !== undefined &&
                (!Number.isFinite(Number(updates[field])) ||
                    Number(updates[field]) < 0)
            ) {
                return res.status(400).json({
                    message: `${field} must be a non-negative number`
                });
            }

            if (updates[field] !== undefined) {
                updates[field] = Number(updates[field]);
            }
        }

        const settings = await Settings.findOneAndUpdate(
            {},
            { $set: updates },
            {
                new: true,
                upsert: true,
                runValidators: true,
                setDefaultsOnInsert: true
            }
        );

        res.json({
            message: "Library settings updated successfully",
            settings
        });
    })
);

export default r;
