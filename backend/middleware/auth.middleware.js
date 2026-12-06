import jwt from "jsonwebtoken";

import User from "../models/User.js";
import Membership from "../models/Membership.js";

import {
    SYSTEM_ROLES,
    PERMISSIONS,
    getEffectivePermissions,
} from "../config/permissions.js";

const protectRoute = async (req, res, next) => {

    try {

        const authHeader = req.header("Authorization");

        if (!authHeader || !authHeader.startsWith("Bearer ")) {

            return res.status(401).json({
                message: "Authentication required",
            });
        }

        const token = authHeader.slice(7).trim();

        if (!token) {

            return res.status(401).json({
                message: "Authentication required",
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = await User.findById(decoded.userId)
            .select("-passwordHash")
            .populate(
                "organization",
                "name displayName description active"
            );

        if (!user) {

            return res.status(401).json({
                message: "Account not found",
            });
        }

        if (user.active === false) {

            return res.status(403).json({
                message: "Your account is inactive",
            });
        }

        req.user = user;

        req.isSystemAdmin =
            user.systemRole === SYSTEM_ROLES.ADMIN;

        req.membership = null;
        req.permissions = [];

        if (req.isSystemAdmin) {

            req.permissions = Object.values(PERMISSIONS);

            return next();
        }

        if (
            !user.organization ||
            !user.organization.active
        ) {

            return res.status(403).json({
                message: "No active organization",
            });
        }

        const membership = await Membership.findOne({
            user: user._id,
            organization: user.organization._id,
            status: "active",
        });

        if (!membership) {

            return res.status(403).json({
                message: "Organization membership is not approved",
            });
        }

        req.membership = membership;

        req.permissions = getEffectivePermissions(
            membership
        );

        next();

    }
    catch (error) {

        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError" ||
            error.name === "NotBeforeError"
        ) {

            return res.status(401).json({
                message: "Invalid or expired token",
            });
        }

        console.error(
            "Authentication error:",
            error.message
        );

        return res.status(500).json({
            message: "Authentication failed",
        });
    }
};

export default protectRoute;