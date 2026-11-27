import express from "express";
import mongoose from "mongoose";

import User from "../models/User.js";

import protectRoute from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/:id", protectRoute, async (req, res) => {

    try {

        if (!mongoose.isValidObjectId(req.params.id)) {

            return res.status(400).json({
                message: "Invalid user ID",
            });
        }

        const isOwnAccount =
            String(req.user._id) === req.params.id;

        if (!req.isSystemAdmin && !isOwnAccount) {

            return res.status(403).json({
                message: "Access denied",
            });
        }

        const user = await User.findById(req.params.id)
            .select("-passwordHash")
            .populate("organization", "name displayName");

        if (!user) {

            return res.status(404).json({
                message: "User not found",
            });
        }

        return res.status(200).json(user);

    }
    catch (error) {

        console.error(error.message);

        return res.status(500).json({
            message: "Failed to fetch user",
        });
    }
});

export default router;