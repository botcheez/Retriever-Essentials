import express from "express";
import mongoose from "mongoose";

import User from "../models/User.js";
import Membership from "../models/Membership.js";

import protectRoute from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permissions.middleware.js";
import { logActivity } from "../utils/activityLogger.js";

import {
    PERMISSIONS,
    ORGANIZATION_ROLES,
    SYSTEM_ROLES,
    SYSTEM_ONLY_PERMISSIONS,
    getEffectivePermissions,
} from "../config/permissions.js";

const router = express.Router();

// Supported organization roles and permissions
const allowedRoles = Object.values(ORGANIZATION_ROLES);

const allowedPermissions = Object.values(PERMISSIONS)
    .filter(permission => !SYSTEM_ONLY_PERMISSIONS.includes(permission));


// ============================================
// MEMBERSHIP HELPER FUNCTIONS
// ============================================

// Retrieve a membership belonging to the requested organization
async function findMembership(req) {

    if (!mongoose.isValidObjectId(req.params.membershipId)) {
        return null;
    }

    return Membership.findOne({
        _id: req.params.membershipId,
        organization: req.organization._id,
    }).populate("user", "firstName lastName email phone jobTitle active systemRole");
}

// Prevent users from modifying their own membership or
// modifying accounts with higher administrative authority
function canManageMember(req, membership) {

    if (!membership.user) return false;

    if (String(membership.user._id) === String(req.user._id)) {
        return false;
    }

    if (membership.user.systemRole === SYSTEM_ROLES.ADMIN) {
        return false;
    }

    if (req.isSystemAdmin) return true;

    // Only organization leads can manage other members.
    // Organization leads cannot modify other organization leads.
    return req.membership?.role === ORGANIZATION_ROLES.LEAD &&
        membership.role !== ORGANIZATION_ROLES.LEAD;
}

// Record membership changes without causing a successful
// database operation to fail if activity logging is unavailable
async function recordActivity(req, membership, action, description) {

    try {
        await logActivity({
            actor: req.user._id,
            organization: req.organization._id,
            action,
            category: "membership",
            description,
            targetId: membership._id,
            targetType: "Membership",
        });
    }
    catch (error) {
        console.error("Membership activity logging failed:", error.message);
    }
}


// ============================================
// RETRIEVE ORGANIZATION MEMBERS
// ============================================

router.get("/:organizationId", protectRoute,
    requirePermission(PERMISSIONS.MEMBERS_VIEW),

    async (req, res) => {

        try {

            // Include pending and revoked memberships so administrators
            // can review requests and previous organization members
            const memberships = await Membership.find({
                organization: req.organization._id,
            })
                .populate("user", "firstName lastName email phone jobTitle active systemRole")
                .sort({ createdAt: -1 });

            const members = memberships.map(membership => ({
                ...membership.toObject(),
                permissions: getEffectivePermissions(membership),
            }));

            return res.status(200).json({
                members,
                availableRoles: allowedRoles,
                availablePermissions: allowedPermissions,
            });

        }
        catch (error) {
            console.error("Member retrieval error:", error.message);

            return res.status(500).json({
                message: "Failed to retrieve members",
            });
        }
    }
);


// ============================================
// ADD EXISTING USER TO AN ORGANIZATION
// ============================================

router.post("/:organizationId", protectRoute,
    requirePermission(PERMISSIONS.MEMBERS_ADD),

    async (req, res) => {

        try {

            const { email, role = ORGANIZATION_ROLES.VIEWER } = req.body;

            if (typeof email !== "string" || !allowedRoles.includes(role)) {
                return res.status(400).json({
                    message: "Valid email and role are required",
                });
            }

            // Only system administrators can appoint organization leads
            if (!req.isSystemAdmin && (
                req.membership?.role !== ORGANIZATION_ROLES.LEAD ||
                role === ORGANIZATION_ROLES.LEAD
            )) {
                return res.status(403).json({
                    message: "You cannot assign this role",
                });
            }

            const user = await User.findOne({
                email: email.trim().toLowerCase(),
                active: true,
            });

            if (!user) {
                return res.status(404).json({
                    message: "No active account found with this email",
                });
            }

            if (user.systemRole === SYSTEM_ROLES.ADMIN) {
                return res.status(400).json({
                    message: "System administrators already have system-wide access",
                });
            }

            // Current authentication uses one primary organization.
            // Do not silently transfer users between organizations.
            if (String(user.organization) !== String(req.organization._id)) {
                return res.status(400).json({
                    message: "This account belongs to another organization",
                });
            }

            const existing = await Membership.findOne({
                user: user._id,
                organization: req.organization._id,
            });

            if (existing) {
                return res.status(409).json({
                    message: "A membership already exists. Manage it from the members list.",
                });
            }

            const membership = await Membership.create({
                user: user._id,
                organization: req.organization._id,
                role,
                status: "active",
                addedBy: req.user._id,
                joinedAt: new Date(),
            });

            await recordActivity(
                req,
                membership,
                "MEMBER_ADDED",
                `${user.email} was added to the organization`
            );

            return res.status(201).json({
                message: "Member added successfully",
                membership,
            });

        }
        catch (error) {

            if (error.code === 11000) {
                return res.status(409).json({
                    message: "Membership already exists",
                });
            }

            console.error("Member creation error:", error.message);

            return res.status(500).json({
                message: "Failed to add member",
            });
        }
    }
);


// ============================================
// UPDATE ROLE AND CUSTOM PERMISSIONS
// ============================================

router.patch("/:organizationId/:membershipId", protectRoute,
    requirePermission(PERMISSIONS.MEMBERS_MANAGE),

    async (req, res) => {

        try {

            const membership = await findMembership(req);

            if (!membership) {
                return res.status(404).json({
                    message: "Membership not found",
                });
            }

            if (!canManageMember(req, membership)) {
                return res.status(403).json({
                    message: "You cannot modify this member",
                });
            }

            if (membership.status === "revoked") {
                return res.status(400).json({
                    message: "Restore this membership before editing it",
                });
            }

            const {
                role = membership.role,
                grantedPermissions = membership.grantedPermissions,
                revokedPermissions = membership.revokedPermissions,
            } = req.body;

            if (!allowedRoles.includes(role)) {
                return res.status(400).json({
                    message: "Invalid organization role",
                });
            }

            if (!req.isSystemAdmin && role === ORGANIZATION_ROLES.LEAD) {
                return res.status(403).json({
                    message: "Only system administrators can appoint organization leads",
                });
            }

            // Validate custom permissions before saving them
            if (
                !Array.isArray(grantedPermissions) ||
                !Array.isArray(revokedPermissions) ||
                [...grantedPermissions, ...revokedPermissions]
                    .some(permission => !allowedPermissions.includes(permission))
            ) {
                return res.status(400).json({
                    message: "Invalid custom permissions",
                });
            }

            // A permission cannot be both granted and revoked
            if (grantedPermissions.some(permission =>
                revokedPermissions.includes(permission)
            )) {
                return res.status(400).json({
                    message: "A permission cannot be both granted and revoked",
                });
            }

            // Prevent organization leads from assigning permissions
            // that they do not possess themselves
            const effectivePermissions = getEffectivePermissions({
                role,
                status: "active",
                grantedPermissions,
                revokedPermissions,
            });

            if (!req.isSystemAdmin && effectivePermissions.some(
                permission => !req.permissions.includes(permission)
            )) {
                return res.status(403).json({
                    message: "You cannot assign permissions you do not possess",
                });
            }

            membership.role = role;
            membership.grantedPermissions = [...new Set(grantedPermissions)];
            membership.revokedPermissions = [...new Set(revokedPermissions)];

            await membership.save();

            await recordActivity(
                req,
                membership,
                "MEMBER_PERMISSIONS_UPDATED",
                `Role or permissions updated for ${membership.user.email}`
            );

            return res.status(200).json({
                message: "Member updated successfully",
                membership,
            });

        }
        catch (error) {
            console.error("Member update error:", error.message);

            return res.status(500).json({
                message: "Failed to update member",
            });
        }
    }
);


// ============================================
// APPROVE OR RESTORE MEMBERSHIP
// ============================================

router.patch("/:organizationId/:membershipId/approve", protectRoute,
    requirePermission(PERMISSIONS.MEMBERS_MANAGE),

    async (req, res) => {

        try {

            const membership = await findMembership(req);

            if (!membership) {
                return res.status(404).json({
                    message: "Membership not found",
                });
            }

            if (!canManageMember(req, membership)) {
                return res.status(403).json({
                    message: "You cannot approve this member",
                });
            }

            if (!membership.user.active) {
                return res.status(400).json({
                    message: "This user's account is inactive",
                });
            }

            if (membership.status === "active") {
                return res.status(200).json({
                    message: "Membership is already active",
                });
            }

            // Check the permissions that would become active upon approval
            const effectivePermissions = getEffectivePermissions({
                ...membership.toObject(),
                status: "active",
            });

            if (!req.isSystemAdmin && effectivePermissions.some(
                permission => !req.permissions.includes(permission)
            )) {
                return res.status(403).json({
                    message: "You cannot approve these permissions",
                });
            }

            membership.status = "active";
            membership.addedBy = req.user._id;
            membership.joinedAt = membership.joinedAt || new Date();
            membership.revokedAt = null;
            membership.revokedBy = null;

            await membership.save();

            await recordActivity(
                req,
                membership,
                "MEMBERSHIP_APPROVED",
                `Membership approved for ${membership.user.email}`
            );

            return res.status(200).json({
                message: "Membership approved successfully",
            });

        }
        catch (error) {
            console.error("Membership approval error:", error.message);

            return res.status(500).json({
                message: "Failed to approve membership",
            });
        }
    }
);


// ============================================
// REMOVE ORGANIZATION MEMBER
// ============================================

// Revoke access instead of permanently deleting membership history
router.patch("/:organizationId/:membershipId/revoke", protectRoute,
    requirePermission(PERMISSIONS.MEMBERS_REMOVE),

    async (req, res) => {

        try {

            const membership = await findMembership(req);

            if (!membership) {
                return res.status(404).json({
                    message: "Membership not found",
                });
            }

            if (!canManageMember(req, membership)) {
                return res.status(403).json({
                    message: "You cannot remove this member",
                });
            }

            membership.status = "revoked";
            membership.revokedAt = new Date();
            membership.revokedBy = req.user._id;

            await membership.save();

            await recordActivity(
                req,
                membership,
                "MEMBERSHIP_REVOKED",
                `Organization access revoked for ${membership.user.email}`
            );

            return res.status(200).json({
                message: "Membership revoked successfully",
            });

        }
        catch (error) {
            console.error("Membership removal error:", error.message);

            return res.status(500).json({
                message: "Failed to remove member",
            });
        }
    }
);

export default router;