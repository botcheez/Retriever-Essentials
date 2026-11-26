import mongoose from "mongoose";
import Membership from "../models/Membership.js";
import Organization from "../models/Organization.js";

import {
    SYSTEM_ROLES,
    PERMISSIONS,
    getEffectivePermissions,
} from "../config/permissions.js";

// Restrict a route to system administrators
export function requireSystemAdmin(req, res, next) {

    if (!req.user) {
        return res.status(401).json({
            message: "Authentication required",
        });
    }

    if (req.user.active === false) {
        return res.status(403).json({
            message: "Your account is inactive",
        });
    }

    if (req.user.systemRole !== SYSTEM_ROLES.ADMIN) {
        return res.status(403).json({
            message: "System administrator access required",
        });
    }

    next();
}

// Restrict a route to users with a specific organization permission
export function requirePermission(
    permission,
    resolveOrganizationId = req => req.params.organizationId
) {

    if (!Object.values(PERMISSIONS).includes(permission)) {
        throw new Error(`Unknown permission: ${permission}`);
    }

    return async function (req, res, next) {

        try {

            if (!req.user) {
                return res.status(401).json({
                    message: "Authentication required",
                });
            }

            if (req.user.active === false) {
                return res.status(403).json({
                    message: "Your account is inactive",
                });
            }

            const organizationId = resolveOrganizationId(req);

            if (
                !organizationId ||
                !mongoose.isValidObjectId(organizationId)
            ) {
                return res.status(400).json({
                    message: "A valid organization ID is required",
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

            if (!organization.active) {
                return res.status(403).json({
                    message: "This organization is inactive",
                });
            }

            req.organization = organization;

            // System administrators have full organization access
            if (req.user.systemRole === SYSTEM_ROLES.ADMIN) {

                req.permissions = Object.values(PERMISSIONS);

                return next();
            }

            // Find the user's active membership
            const membership = await Membership.findOne({
                user: req.user._id,
                organization: organizationId,
                status: "active",
            });

            if (!membership) {
                return res.status(403).json({
                    message: "You do not have access to this organization",
                });
            }

            const permissions = getEffectivePermissions(
                membership
            );

            if (!permissions.includes(permission)) {
                return res.status(403).json({
                    message: "You do not have permission to perform this action",
                });
            }

            req.membership = membership;
            req.permissions = permissions;

            next();

        }

        catch (error) {

            console.error(
                "Permission verification error:",
                error.message
            );

            return res.status(500).json({
                message: "Failed to verify permissions",
            });
        }
    };
}