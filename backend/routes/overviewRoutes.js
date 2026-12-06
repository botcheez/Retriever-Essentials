import express from "express";

import Organization from "../models/Organization.js";
import Membership from "../models/Membership.js";
import Data from "../models/Data.js";
import Upload from "../models/Upload.js";
import Visualization from "../models/Visualization.js";
import Story from "../models/Story.js";
import ActivityLog from "../models/ActivityLog.js";

import protectRoute from "../middleware/auth.middleware.js";
import { PERMISSIONS } from "../config/permissions.js";

const router = express.Router();

// ============================================
// DASHBOARD SUMMARY
// ============================================

router.get("/", protectRoute, async (req, res) => {

    try {

        const isAdmin = req.isSystemAdmin;

        const scope = isAdmin
            ? {}
            : { organization: req.user.organization._id };

        const can = permission =>
            isAdmin || req.permissions.includes(permission);

        const [
            organizations,
            members,
            datasets,
            records,
            visualizations,
            stories,
            recentUploads,
            recentActivity
        ] = await Promise.all([

            isAdmin
                ? Organization.countDocuments({ active: true })
                : Promise.resolve(1),

            can(PERMISSIONS.MEMBERS_VIEW)
                ? Membership.countDocuments({
                    ...scope,
                    status: "active"
                })
                : null,

            can(PERMISSIONS.DATA_VIEW)
                ? Upload.countDocuments(scope)
                : null,

            can(PERMISSIONS.DATA_VIEW)
                ? Data.countDocuments(scope)
                : null,

            can(PERMISSIONS.VISUALIZATION_VIEW)
                ? Visualization.countDocuments(scope)
                : null,

            can(PERMISSIONS.STORIES_VIEW)
                ? Story.countDocuments({
                    ...scope,
                    status: "published"
                })
                : null,

            can(PERMISSIONS.DATA_VIEW)
                ? Upload.find(scope)
                    .populate("organization", "name displayName")
                    .populate("uploadedBy", "firstName lastName email")
                    .sort({ createdAt: -1 })
                    .limit(5)
                    .lean()
                : [],

            can(PERMISSIONS.ACTIVITY_VIEW)
                ? ActivityLog.find(scope)
                    .populate("actor", "firstName lastName email")
                    .populate("organization", "name displayName")
                    .sort({ createdAt: -1 })
                    .limit(8)
                    .lean()
                : []

        ]);

        res.json({
            isAdmin,
            statistics: {
                organizations,
                members,
                datasets,
                records,
                visualizations,
                stories
            },
            recentUploads,
            recentActivity
        });

    }
    catch (error) {

        console.error("Overview error:", error);

        res.status(500).json({
            message: "Unable to load dashboard overview."
        });
    }
});

export default router;