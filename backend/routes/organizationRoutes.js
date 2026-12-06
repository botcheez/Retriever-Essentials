import express from "express";
import mongoose from "mongoose";

import Organization from "../models/Organization.js";
import Membership from "../models/Membership.js";

import protectRoute from "../middleware/auth.middleware.js";

import {
    requireSystemAdmin,
    requirePermission,
} from "../middleware/permissions.middleware.js";

import { PERMISSIONS } from "../config/permissions.js";
import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();


// ============================================
// RETRIEVE ORGANIZATIONS
// ============================================

// System administrators can retrieve all organizations.
// Regular users can only retrieve organizations in which
// they have an active membership.
router.get("/", protectRoute, async (req, res) => {

    try {

        let query = {};

        if (!req.isSystemAdmin) {

            // Find all active memberships belonging to the user
            const memberships = await Membership.find({
                user: req.user._id,
                status: "active",
            });

            // Restrict results to authorized organizations
            query = {
                _id: {
                    $in: memberships.map(
                        membership => membership.organization
                    ),
                },
                active: true,
            };
        }

        const organizations = await Organization.find(query)
            .sort({ name: 1 });

        // Return each organization with its active member count
        const results = await Promise.all(

            organizations.map(async organization => {

                const memberCount = await Membership.countDocuments({
                    organization: organization._id,
                    status: "active",
                });

                return {
                    ...organization.toObject(),
                    memberCount,
                };
            })
        );

        return res.status(200).json({
            organizations: results,
        });

    }

    catch (error) {

        console.error("Organization retrieval error:", error.message);

        return res.status(500).json({
            message: "Failed to retrieve organizations",
        });
    }
});


// ============================================
// CREATE ORGANIZATION
// ============================================

// Only system administrators can create organizations.
router.post(
    "/",
    protectRoute,
    requireSystemAdmin,

    async (req, res) => {

        try {

            const {
                name,
                description,
                contactEmail,
                contactPhone,
                website,
            } = req.body;

            // Validate required organization information
            if (
                typeof name !== "string" ||
                typeof description !== "string" ||
                !name.trim() ||
                !description.trim()
            ) {

                return res.status(400).json({
                    message: "Organization name and description are required",
                });
            }

            // Normalize the name for consistent database lookups
            const normalizedName = name.trim().toLowerCase();

            // Prevent duplicate organizations
            const existingOrganization = await Organization.findOne({
                name: normalizedName,
            });

            if (existingOrganization) {

                return res.status(409).json({
                    message: "An organization with this name already exists",
                });
            }

            // Create the organization and record its creator
            const organization = await Organization.create({

                name: normalizedName,
                displayName: name.trim(),
                description: description.trim(),

                contactEmail: contactEmail || "",
                contactPhone: contactPhone || "",
                website: website || "",

                createdBy: req.user._id,
                active: true,

            });

            // Record the creation in the activity history.
            // A logging failure should not cause the client to
            // believe the organization itself was not created.
            try {

                await logActivity({

                    actor: req.user._id,
                    organization: organization._id,

                    action: "ORGANIZATION_CREATED",
                    category: "organization",

                    description:
                        `${organization.displayName} was created`,

                    targetId: organization._id,
                    targetType: "Organization",

                });

            }

            catch (loggingError) {

                console.error(
                    "Activity logging failed:",
                    loggingError.message
                );
            }

            return res.status(201).json({
                message: "Organization created successfully",
                organization,
            });

        }

        catch (error) {

            // Handle duplicate names submitted simultaneously
            if (error.code === 11000) {

                return res.status(409).json({
                    message: "Organization already exists",
                });
            }

            if (
                error.name === "ValidationError" ||
                error.name === "CastError"
            ) {

                return res.status(400).json({
                    message: error.message,
                });
            }

            console.error("Organization creation error:", error.message);

            return res.status(500).json({
                message: "Failed to create organization",
            });
        }
    }
);


// ============================================
// RETRIEVE INDIVIDUAL ORGANIZATION
// ============================================

// Users must have permission to view the requested
// organization. System administrators can also inspect
// archived organizations.
router.get(
    "/:organizationId",
    protectRoute,

    async (req, res, next) => {

        // Administrators may inspect archived organizations
        if (req.isSystemAdmin) {

            try {

                if (
                    !mongoose.isValidObjectId(
                        req.params.organizationId
                    )
                ) {

                    return res.status(400).json({
                        message: "Invalid organization ID",
                    });
                }

                const organization = await Organization.findById(
                    req.params.organizationId
                );

                if (!organization) {

                    return res.status(404).json({
                        message: "Organization not found",
                    });
                }

                req.organization = organization;

                return next();

            }

            catch (error) {

                return res.status(500).json({
                    message: "Failed to retrieve organization",
                });
            }
        }

        // Regular users must have organization view permission
        return requirePermission(
            PERMISSIONS.ORGANIZATION_VIEW
        )(req, res, next);
    },

    async (req, res) => {

        return res.status(200).json(req.organization);
    }
);


// ============================================
// UPDATE ORGANIZATION
// ============================================

// System administrators and authorized organization
// members can update organization information.
router.patch(
    "/:organizationId",
    protectRoute,
    requirePermission(PERMISSIONS.ORGANIZATION_EDIT),

    async (req, res) => {

        try {

            const organization = req.organization;

            // Only allow approved fields to be modified.
            // Account permissions, archive status and ownership
            // cannot be changed through this endpoint.
            const allowedFields = [

                "displayName",
                "description",
                "contactEmail",
                "contactPhone",
                "website",

            ];

            const updatedFields = [];

            // Apply only the fields included in the request
            for (const field of allowedFields) {

                if (req.body[field] !== undefined) {

                    if (typeof req.body[field] !== "string") {

                        return res.status(400).json({
                            message: `${field} must be a string`,
                        });
                    }

                    const value = req.body[field].trim();

                    // Required information cannot be empty
                    if (
                        ["displayName", "description"].includes(field) &&
                        !value
                    ) {

                        return res.status(400).json({
                            message: `${field} cannot be empty`,
                        });
                    }

                    if (organization[field] !== value) {

                        organization[field] = value;
                        updatedFields.push(field);
                    }
                }
            }

            // Avoid unnecessary database writes
            if (updatedFields.length === 0) {

                return res.status(200).json({
                    message: "No changes were made",
                    organization,
                });
            }

            await organization.save();

            // Record the fields that were changed
            try {

                await logActivity({

                    actor: req.user._id,
                    organization: organization._id,

                    action: "ORGANIZATION_UPDATED",
                    category: "organization",

                    description:
                        `${organization.displayName || organization.name} was updated`,

                    targetId: organization._id,
                    targetType: "Organization",

                    metadata: {
                        updatedFields,
                    },

                });

            }

            catch (loggingError) {

                console.error(
                    "Activity logging failed:",
                    loggingError.message
                );
            }

            return res.status(200).json({
                message: "Organization updated successfully",
                organization,
            });

        }

        catch (error) {

            if (error.name === "ValidationError") {

                return res.status(400).json({
                    message: error.message,
                });
            }

            console.error("Organization update error:", error.message);

            return res.status(500).json({
                message: "Failed to update organization",
            });
        }
    }
);


// ============================================
// ARCHIVE AND RESTORE ORGANIZATIONS
// ============================================

// Shared helper for changing organization status.
// Only system administrators can access the routes
// that call this function.
async function updateOrganizationStatus(req, res, active) {

    try {

        const { organizationId } = req.params;

        // Validate the organization ID before querying MongoDB
        if (!mongoose.isValidObjectId(organizationId)) {

            return res.status(400).json({
                message: "Invalid organization ID",
            });
        }

        const organization = await Organization.findById(
            organizationId
        );

        if (!organization) {

            return res.status(404).json({
                message: "Organization not found",
            });
        }

        // Prevent unnecessary updates if the organization
        // already has the requested status
        if (organization.active === active) {

            return res.status(200).json({
                message: active
                    ? "Organization is already active"
                    : "Organization is already archived",

                organization,
            });
        }

        // Archiving preserves historical data and memberships.
        // Restoring reactivates the organization.
        organization.active = active;

        organization.archivedAt = active
            ? null
            : new Date();

        organization.archivedBy = active
            ? null
            : req.user._id;

        await organization.save();

        // Record the archive or restore operation
        try {

            await logActivity({

                actor: req.user._id,
                organization: organization._id,

                action: active
                    ? "ORGANIZATION_RESTORED"
                    : "ORGANIZATION_ARCHIVED",

                category: "organization",

                description:
                    `${organization.displayName || organization.name} ` +
                    `was ${active ? "restored" : "archived"}`,

                targetId: organization._id,
                targetType: "Organization",

            });

        }

        catch (loggingError) {

            console.error(
                "Activity logging failed:",
                loggingError.message
            );
        }

        return res.status(200).json({

            message: active
                ? "Organization restored successfully"
                : "Organization archived successfully",

            organization,

        });

    }

    catch (error) {

        console.error("Organization status error:", error.message);

        return res.status(500).json({
            message: "Failed to update organization status",
        });
    }
}


// Archive an organization without permanently deleting
// its datasets, members or historical information.
router.patch(
    "/:organizationId/archive",
    protectRoute,
    requireSystemAdmin,

    async (req, res) => {

        return updateOrganizationStatus(req, res, false);
    }
);


// Restore a previously archived organization.
router.patch(
    "/:organizationId/restore",
    protectRoute,
    requireSystemAdmin,

    async (req, res) => {

        return updateOrganizationStatus(req, res, true);
    }
);


export default router;