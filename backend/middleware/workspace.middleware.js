import mongoose from "mongoose";
import Organization from "../models/Organization.js";

// Verify that the user has permission to perform an action
export function requireWorkspacePermission(...permissions) {

    return (req, res, next) => {

        if (!req.user) {

            return res.status(401).json({
                message: "Authentication required"
            });
        }

        if (
            !req.isSystemAdmin &&
            !permissions.every(permission =>
                req.permissions?.includes(permission)
            )
        ) {

            return res.status(403).json({
                message: "You do not have permission for this action"
            });
        }

        next();
    };
}

// Restrict regular users to their own organization's records
export function organizationScope(req) {

    if (req.isSystemAdmin) {
        return {};
    }

    return {
        organization: req.user.organization._id
    };
}

// Resolve the organization responsible for newly created records
export async function resolveOrganization(req, res, next) {

    try {

        const requestedId = req.body?.organizationId;

        const organizationId = req.isSystemAdmin
            ? requestedId || req.user.organization?._id
            : req.user.organization?._id;

        if (!mongoose.isValidObjectId(organizationId)) {

            return res.status(400).json({
                message: "A valid organization is required"
            });
        }

        if (
            !req.isSystemAdmin &&
            requestedId &&
            String(requestedId) !== String(organizationId)
        ) {

            return res.status(403).json({
                message: "You cannot access another organization"
            });
        }

        const organization = await Organization.findOne({
            _id: organizationId,
            active: true
        });

        if (!organization) {

            return res.status(404).json({
                message: "Active organization not found"
            });
        }

        req.workspaceOrganization = organization;

        next();

    }
    catch (error) {

        console.error("Organization resolution error:", error);

        res.status(500).json({
            message: "Failed to resolve organization"
        });
    }
}

// Retrieve an authorized record without exposing other organizations
export function findScopedRecord(Model, req, id) {

    if (!mongoose.isValidObjectId(id)) {
        return null;
    }

    return Model.findOne({
        _id: id,
        ...organizationScope(req)
    });
}