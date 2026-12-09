import express from "express";
import jwt from "jsonwebtoken";

import User from "../models/User.js";
import Membership from "../models/Membership.js";

import protectRoute from "../middleware/auth.middleware.js";
import Organization from "../models/Organization.js";
import { logActivity } from "../utils/activityLogger.js";
import FeedbackPrompt from "../models/FeedbackPrompt.js";

import {
    SYSTEM_ROLES,
    PERMISSIONS,
    ORGANIZATION_ROLES,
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


// ============================================
// REGISTER NEW USER
// ============================================

// New accounts require organization approval before
// they can access the dashboard or organization data.
router.post("/register", async (req, res) => {

    let createdUser = null;
    let createdMembership = null;

    try {

        const {
            firstName,
            lastName,
            email,
            phone,
            organization,
            password,
        } = req.body;

        // Validate required registration information
        const requiredFields = [
            firstName, lastName, email, phone, organization, password,
        ];

        if (requiredFields.some(value =>
            typeof value !== "string" || !value.trim()
        )) {
            return res.status(400).json({
                message: "All registration fields are required",
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            return res.status(400).json({
                message: "Enter a valid email address",
            });
        }

        if (!/^[0-9()+\-\s]{7,}$/.test(phone.trim())) {
            return res.status(400).json({
                message: "Enter a valid phone number",
            });
        }

        if (password.length < 9 || Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                message: "Password must contain at least 9 characters and no more than 72 bytes",
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Prevent duplicate email addresses or phone numbers
        const existingUser = await User.findOne({
            $or: [
                { email: normalizedEmail },
                { phone: phone.trim() },
            ],
        });

        if (existingUser) {
            return res.status(409).json({
                message: "An account with this email or phone already exists",
            });
        }

        // Find an active organization matching the supplied name
        const selectedOrganization = await Organization.findOne({
            name: organization.trim().toLowerCase(),
            active: true,
        });

        if (!selectedOrganization) {
            return res.status(400).json({
                message: "Active organization not found",
            });
        }

        // Create a regular account.
        // The client cannot select an administrative role.
        createdUser = await User.create({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: normalizedEmail,
            phone: phone.trim(),
            passwordHash: password,
            organization: selectedOrganization._id,
            systemRole: SYSTEM_ROLES.USER,
            active: true,
        });

        // Create a pending membership with the lowest default role
        createdMembership = await Membership.create({
            user: createdUser._id,
            organization: selectedOrganization._id,
            role: ORGANIZATION_ROLES.VIEWER,
            status: "pending",
        });

        // Record the registration request
        try {
            await logActivity({
                actor: createdUser._id,
                organization: selectedOrganization._id,
                action: "MEMBERSHIP_REQUESTED",
                category: "membership",
                description: `${normalizedEmail} requested organization access`,
                targetId: createdMembership._id,
                targetType: "Membership",
            });
        }
        catch (error) {
            console.error("Registration activity logging failed:", error.message);
        }

        // Do not issue an authentication token until membership is approved
        return res.status(201).json({
            message: "Account created. Your organization must approve your membership before you can log in.",
            pendingApproval: true,
        });

    }
    catch (error) {

        // Attempt to remove an incomplete account if membership creation failed
        if (createdUser && !createdMembership) {
            try {
                await User.deleteOne({ _id: createdUser._id });
            }
            catch (cleanupError) {
                console.error("Registration cleanup failed:", cleanupError.message);
            }
        }

        if (error.code === 11000) {
            return res.status(409).json({
                message: "An account with these details already exists",
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                message: error.message,
            });
        }

        console.error("Registration error:", error.message);

        return res.status(500).json({
            message: "Failed to create account",
        });
    }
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

        // Count viewer logins for the feedback prompt.
        // A failure here must never block the login itself.
        if (membership?.role === ORGANIZATION_ROLES.VIEWER) {

            try {

                await FeedbackPrompt.updateOne(
                    { user: user._id, source: "visit" },
                    { $inc: { eventCount: 1 } },
                    { upsert: true }
                );

            }
            catch (error) {

                console.error("Login count error:", error.message);
            }
        }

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