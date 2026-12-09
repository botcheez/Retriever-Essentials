import express from "express";

import ActivityLog from "../models/ActivityLog.js";
import Membership from "../models/Membership.js";
import User from "../models/User.js";
import Organization from "../models/Organization.js";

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

const ACTIVITY_CATEGORIES =
    ActivityLog.schema.path("category").enumValues;

// Treat search text literally instead of as a pattern
function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Read an optional date/time filter; null when missing or invalid
function readDate(value) {

    if (!value) {
        return null;
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

// Add the optional category, date range and search filters
async function buildActivityFilter(req, query) {

    const filter = { ...query };

    const category = String(req.query.category || "");

    if (ACTIVITY_CATEGORIES.includes(category)) {
        filter.category = category;
    }

    // from is inclusive, to is exclusive
    const from = readDate(req.query.from);
    const to = readDate(req.query.to);

    if (from || to) {
        filter.createdAt = {};
        if (from) filter.createdAt.$gte = from;
        if (to) filter.createdAt.$lt = to;
    }

    const search = String(req.query.search || "").trim().slice(0, 100);

    if (search) {

        const pattern = new RegExp(escapeRegex(search), "i");

        // "dataset uploaded" should also match the action DATASET_UPLOADED
        const actionPattern = new RegExp(
            escapeRegex(search).replace(/\s+/g, "_"),
            "i"
        );

        const [users, organizations] = await Promise.all([

            User.find({
                $or: [
                    { email: pattern },
                    { firstName: pattern },
                    { lastName: pattern },
                ],
            }).select("_id").limit(200).lean(),

            Organization.find({
                $or: [
                    { name: pattern },
                    { displayName: pattern },
                ],
            }).select("_id").limit(200).lean(),
        ]);

        const matches = [
            { description: pattern },
            { action: actionPattern },
        ];

        if (users.length) {
            matches.push({ actor: { $in: users.map(user => user._id) } });
        }

        if (organizations.length) {
            matches.push({
                organization: { $in: organizations.map(org => org._id) },
            });
        }

        filter.$or = matches;
    }

    return filter;
}

// Retrieve one page of activity using the supplied query
// plus any filters from the request.
async function retrieveActivity(req, res, query) {

    try {

        const requestedLimit = Number(req.query.limit) || 20;

        // Allow a maximum of 100 activity records per request
        const limit = Math.min(
            Math.max(Math.floor(requestedLimit), 1),
            100
        );

        const requestedPage = Math.max(
            Math.floor(Number(req.query.page) || 1),
            1
        );

        const filter = await buildActivityFilter(req, query);

        const total = await ActivityLog.countDocuments(filter);
        const pages = Math.max(Math.ceil(total / limit), 1);

        // Asking past the last page returns the last page
        const page = Math.min(requestedPage, pages);

        const activities = await ActivityLog.find(filter)

            // Display the most recent activities first
            .sort({ createdAt: -1, _id: -1 })

            .skip((page - 1) * limit)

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
            page,
            pages,
            total,
            limit,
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