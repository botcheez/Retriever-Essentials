import express from "express";
import jwt from "jsonwebtoken";

import User from "../models/User.js";
import Membership from "../models/Membership.js";

import protectRoute from "../middleware/auth.middleware.js";

import {
    SYSTEM_ROLES,
    PERMISSIONS,
    getEffectivePermissions,
} from "../config/permissions.js";

const router = express.Router();


// Generate an authentication token
const generateToken = (userId) => {

    return jwt.sign(
        { userId },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
    );
};


// Format user information returned to the frontend
function formatUser(user, membership = null) {

    const isSystemAdmin =
        user.systemRole === SYSTEM_ROLES.ADMIN;

    return {

        _id: user._id,

        firstName: user.firstName,
        lastName: user.lastName,

        email: user.email,
        phone: user.phone,

        profilePicture: user.profilePicture,
        jobTitle: user.jobTitle,

        organization: user.organization,

        systemRole: user.systemRole,

        role: isSystemAdmin
            ? SYSTEM_ROLES.ADMIN
            : membership?.role || null,

        permissions: isSystemAdmin
            ? Object.values(PERMISSIONS)
            : getEffectivePermissions(membership),

        active: user.active,
        lastLoginAt: user.lastLoginAt,

    };
}


// Temporarily disable unrestricted registration
router.post("/register", async (req, res) => {

    return res.status(403).json({
        message:
            "Registration requires an organization invitation. " +
            "Please contact your administrator.",
    });
});


// Login
router.post("/login", async (req, res) => {

    try {

        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {

            return res.status(400).json({
                message: "Email and password are required",
            });
        }

        const user = await User.findOne({
            email: email.trim().toLowerCase(),
        }).populate(
            "organization",
            "name displayName description active"
        );

        if (!user) {

            return res.status(401).json({
                message: "Invalid email or password",
            });
        }

        const passwordMatches =
            await user.comparePassword(password);

        if (!passwordMatches) {

            return res.status(401).json({
                message: "Invalid email or password",
            });
        }

        if (user.active === false) {

            return res.status(403).json({
                message: "Your account is inactive",
            });
        }

        const isSystemAdmin =
            user.systemRole === SYSTEM_ROLES.ADMIN;

        let membership = null;

        if (!isSystemAdmin) {

            if (
                !user.organization ||
                !user.organization.active
            ) {

                return res.status(403).json({
                    message: "No active organization",
                });
            }

            membership = await Membership.findOne({
                user: user._id,
                organization: user.organization._id,
                status: "active",
            });

            if (!membership) {

                return res.status(403).json({
                    message:
                        "Your organization membership is not approved",
                });
            }
        }

        // Record the successful login
        user.lastLoginAt = new Date();

        await user.save();

        const token = generateToken(user._id);

        return res.status(200).json({

            message: "Login successful",

            token,

            user: formatUser(user, membership),

        });

    }
    catch (error) {

        console.error("Login error:", error.message);

        return res.status(500).json({
            message: "Failed to login",
        });
    }
});


// Get current authenticated user
router.get("/me", protectRoute, async (req, res) => {

    return res.status(200).json({

        user: formatUser(
            req.user,
            req.membership
        ),

    });
});


export default router;