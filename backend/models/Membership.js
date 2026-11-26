import mongoose from "mongoose";

import {
    ORGANIZATION_ROLES,
    PERMISSIONS,
    SYSTEM_ONLY_PERMISSIONS,
} from "../config/permissions.js";

const allowedPermissions = Object.values(PERMISSIONS)
    .filter(permission =>
        !SYSTEM_ONLY_PERMISSIONS.includes(permission)
    );

const membershipSchema = new mongoose.Schema({

    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },

    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        required: true,
    },

    role: {
        type: String,
        enum: Object.values(ORGANIZATION_ROLES),
        default: ORGANIZATION_ROLES.VIEWER,
        required: true,
    },

    status: {
        type: String,
        enum: ["pending", "active", "revoked"],
        default: "pending",
    },

    // Additional permissions beyond the default role
    grantedPermissions: [{
        type: String,
        enum: allowedPermissions,
    }],

    // Permissions removed from the default role
    revokedPermissions: [{
        type: String,
        enum: allowedPermissions,
    }],

    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },

    joinedAt: {
        type: Date,
        default: null,
    },

    revokedAt: {
        type: Date,
        default: null,
    },

    revokedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },

}, {
    timestamps: true,
});

// A user cannot have duplicate memberships in an organization
membershipSchema.index(
    { user: 1, organization: 1 },
    { unique: true }
);

membershipSchema.index({
    organization: 1,
    status: 1,
});

const Membership = mongoose.model(
    "Membership",
    membershipSchema
);

export default Membership;