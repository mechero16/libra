
import { Router } from "express";
import mongoose from "mongoose";
import { Category, Book } from "../models.js";
import { protect, allow, asyncHandler } from "../middleware.js";

const r = Router();

// GET ALL CATEGORIES
r.get(
    "/",
    asyncHandler(async (_req, res) => {
        const categories = await Category.find().sort({ name: 1 });
        res.json(categories);
    })
);

// ADD CATEGORY
r.post(
    "/",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        const name = req.body.name?.trim();
        const description = req.body.description?.trim() || "";

        if (!name) {
            return res.status(400).json({
                message: "Category name is required"
            });
        }

        const existing = await Category.findOne({
            name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" }
        });

        if (existing) {
            return res.status(409).json({
                message: "Category already exists"
            });
        }

        const category = await Category.create({
            name,
            description
        });

        res.status(201).json(category);
    })
);

// UPDATE CATEGORY
r.put(
    "/:id",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid category ID"
            });
        }

        const name = req.body.name?.trim();

        if (!name) {
            return res.status(400).json({
                message: "Category name is required"
            });
        }

        const description = req.body.description?.trim() || "";

        const duplicate = await Category.findOne({
            _id: { $ne: req.params.id },
            name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" }
        });

        if (duplicate) {
            return res.status(409).json({
                message: "Another category already uses this name"
            });
        }

        const category = await Category.findByIdAndUpdate(
            req.params.id,
            { name, description },
            { new: true, runValidators: true }
        );

        if (!category) {
            return res.status(404).json({
                message: "Category not found"
            });
        }

        res.json(category);
    })
);

// DELETE CATEGORY
r.delete(
    "/:id",
    protect,
    allow("librarian", "admin"),
    asyncHandler(async (req, res) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid category ID"
            });
        }

        const category = await Category.findById(req.params.id);

        if (!category) {
            return res.status(404).json({
                message: "Category not found"
            });
        }

        const booksUsingCategory = await Book.exists({
            category: category._id
        });

        if (booksUsingCategory) {
            return res.status(400).json({
                message: "Cannot delete this category because books are assigned to it"
            });
        }

        await Category.findByIdAndDelete(category._id);

        res.json({
            message: "Category deleted successfully"
        });
    })
);

export default r;
