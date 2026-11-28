import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import protectRoute from "../middleware/auth.middleware.js";
import Membership from "../models/Membership.js";
import { SYSTEM_ROLES } from "../config/permissions.js";
import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();

// GET USER INFO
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

// ACCOUNT ACTIVITY HELPER
async function recordAccountActivity(req, action, description) {

    try {
        await logActivity({
            actor: req.user._id,
            organization: req.user.organization?._id || null,
            action,
            category: "account",
            description,
            targetId: req.user._id,
            targetType: "User",
        });
    }
    catch (error) {
        console.error("Account activity logging failed:", error.message);
    }
}


// UPDATE PERSONAL INFORMATION
router.patch("/me/profile", protectRoute, async (req, res) => {

    try {

        const user = await User.findById(req.user._id);

        // Only allow personal information to be modified.
        // Roles, passwords and organization assignments are excluded.
        const allowedFields = [
            "firstName",
            "lastName",
            "email",
            "phone",
            "jobTitle",
        ];

        for (const field of allowedFields) {

            if (req.body[field] === undefined) continue;

            if (typeof req.body[field] !== "string") {
                return res.status(400).json({
                    message: `${field} must be a string`,
                });
            }

            const value = req.body[field].trim();

            if (field === "email") {

                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                    return res.status(400).json({
                        message: "Invalid email address",
                    });
                }

                user.email = value.toLowerCase();
            }
            else if (field === "phone") {

                if (!/^[0-9()+\-\s]{7,}$/.test(value)) {
                    return res.status(400).json({
                        message: "Invalid phone number",
                    });
                }

                user.phone = value;
            }
            else {
                user[field] = value;
            }
        }

        // Require password confirmation for email changes
        if (user.isModified("email")) {

            const { currentPassword } = req.body;

            if (
                typeof currentPassword !== "string" ||
                !(await user.comparePassword(currentPassword))
            ) {
                return res.status(403).json({
                    message: "Confirm your current password to change your email",
                });
            }
        }

        await user.save();

        await recordAccountActivity(
            req,
            "PROFILE_UPDATED",
            "Account information was updated"
        );

        return res.status(200).json({
            message: "Account information updated successfully",
        });

    }
    catch (error) {

        if (error.code === 11000) {
            return res.status(409).json({
                message: "Email or phone number is already in use",
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                message: error.message,
            });
        }

        console.error("Profile update error:", error.message);

        return res.status(500).json({
            message: "Failed to update account information",
        });
    }
});


// VERIFY CURRENT PASSWORD
router.post("/me/verify-password", protectRoute, async (req, res) => {

    try {

        const { password } = req.body;

        const user = await User.findById(req.user._id);

        if (
            typeof password !== "string" ||
            !(await user.comparePassword(password))
        ) {
            return res.status(401).json({
                message: "Incorrect password",
            });
        }

        return res.status(200).json({
            message: "Password verified",
        });

    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to verify password",
        });
    }
});

// CHANGE ACCOUNT PASSWORD
router.patch("/me/password", protectRoute, async (req, res) => {

    try {

        const { currentPassword, newPassword } = req.body;

        if (
            typeof currentPassword !== "string" ||
            typeof newPassword !== "string" ||
            newPassword.length < 9 ||
            Buffer.byteLength(newPassword, "utf8") > 72
        ) {
            return res.status(400).json({
                message: "Enter a valid current and new password",
            });
        }

        if (currentPassword === newPassword) {
            return res.status(400).json({
                message: "New password must be different",
            });
        }

        const user = await User.findById(req.user._id);

        // Verify the password again before making the change
        if (!(await user.comparePassword(currentPassword))) {
            return res.status(401).json({
                message: "Incorrect current password",
            });
        }

        // The User model automatically hashes modified passwords
        user.passwordHash = newPassword;

        await user.save();

        await recordAccountActivity(
            req,
            "PASSWORD_CHANGED",
            "Account password was changed"
        );

        return res.status(200).json({
            message: "Password changed successfully",
        });

    }
    catch (error) {
        console.error("Password update error:", error.message);

        return res.status(500).json({
            message: "Failed to change password",
        });
    }
});


// DEACTIVATE USER ACCOUNT

// Preserve historical uploads and activity records by
// deactivating the account instead of deleting the User document.
router.patch("/me/deactivate", protectRoute, async (req, res) => {

    try {

        const { password, confirmation } = req.body;

        if (confirmation !== "DELETE" || typeof password !== "string") {
            return res.status(400).json({
                message: "Password and confirmation are required",
            });
        }

        const user = await User.findById(req.user._id);

        // Prevent accidental loss of system administrator access
        if (user.systemRole === SYSTEM_ROLES.ADMIN) {
            return res.status(403).json({
                message: "System administrator accounts cannot deactivate themselves",
            });
        }

        if (!(await user.comparePassword(password))) {
            return res.status(401).json({
                message: "Incorrect password",
            });
        }

        // Deactivating the account immediately blocks protected requests
        user.active = false;

        await user.save();

        // Revoke all organization memberships
        await Membership.updateMany(
            { user: user._id, status: { $ne: "revoked" } },
            {
                $set: {
                    status: "revoked",
                    revokedAt: new Date(),
                    revokedBy: user._id,
                },
            }
        );

        await recordAccountActivity(
            req,
            "ACCOUNT_DEACTIVATED",
            "User account was deactivated"
        );

        return res.status(200).json({
            message: "Account deactivated successfully",
        });

    }
    catch (error) {
        console.error("Account deactivation error:", error.message);

        return res.status(500).json({
            message: "Failed to deactivate account",
        });
    }
});

export default router;