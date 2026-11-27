import express from "express";

import ActivityLog from "../models/ActivityLog.js";
import Membership from "../models/Membership.js";

import protectRoute from "../middleware/auth.middleware.js";

import {
    requirePermission,
} from "../middleware/permissions.middleware.js";

import {
    PERMISSIONS,
    getEffectivePermissions,
} from "../config/permissions.js";

const router = express.Router();


// ============================================
// ACTIVITY QUERY HELPER
// ============================================

// Retrieve recent activity using the supplied query.
// Limit the number of results to avoid loading the
// entire activity history into the dashboard.
async function retrieveActivity(req, res, query) {

    try {

        const requestedLimit = Number(req.query.limit) || 20;

        // Allow a maximum of 100 activity records per request
        const limit = Math.min(
            Math.max(Math.floor(requestedLimit), 1),
            100
        );

        const activities = await ActivityLog.find(query)

            // Display the most recent activities first
            .sort({ createdAt: -1 })

            .limit(limit)

            // Include basic information about the acting user
            .populate(
                "actor",
                "firstName lastName email"
            )

            // Include the organization associated with the activity
            .populate(
                "organization",
                "name displayName"
            )

            .select("-metadata -__v");

        return res.status(200).json({
            activities,
        });

    }

    catch (error) {

        console.error("Activity retrieval error:", error.message);

        return res.status(500).json({
            message: "Failed to retrieve activity history",
        });
    }
}


// ============================================
// RETRIEVE RECENT ACTIVITY
// ============================================

// Administrators can view system-wide activity.
// Other users can only view activity from active
// organizations where they have activity:view permission.
router.get("/", protectRoute, async (req, res) => {

    try {

        if (req.isSystemAdmin) {

            return retrieveActivity(req, res, {});
        }

        // Retrieve the user's active organization memberships
        const memberships = await Membership.find({

            user: req.user._id,
            status: "active",

        }).populate("organization", "active");

        // Only include active organizations where the user
        // has permission to view activity history
        const organizationIds = memberships

            .filter(membership =>

                membership.organization?.active &&

                getEffectivePermissions(membership)
                    .includes(PERMISSIONS.ACTIVITY_VIEW)

            )

            .map(membership => membership.organization._id);

        // Prevent users without permission from retrieving logs
        if (organizationIds.length === 0) {

            return res.status(403).json({
                message: "You do not have permission to view activity",
            });
        }

        return retrieveActivity(req, res, {

            organization: {
                $in: organizationIds,
            },

        });

    }

    catch (error) {

        console.error("Activity access error:", error.message);

        return res.status(500).json({
            message: "Failed to verify activity access",
        });
    }
});


// ============================================
// RETRIEVE ORGANIZATION-SPECIFIC ACTIVITY
// ============================================

// Retrieve activity belonging to a specific organization.
// The permission middleware verifies that the user
// is authorized to access that organization.
router.get(
    "/:organizationId",
    protectRoute,
    requirePermission(PERMISSIONS.ACTIVITY_VIEW),

    async (req, res) => {

        return retrieveActivity(req, res, {

            organization: req.organization._id,

        });
    }
);


export default router;