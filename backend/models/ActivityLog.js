import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema({

    actor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },

    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        default: null,
    },

    action: {
        type: String,
        required: true,
        trim: true,
    },

    category: {
        type: String,
        required: true,
        enum: [
            "organization",
            "membership",
            "data",
            "visualization",
            "account",
            "security",
            "story",
            "system",
        ],
    },

    description: {
        type: String,
        required: true,
        maxlength: 1000,
    },

    targetId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null,
    },

    targetType: {
        type: String,
        default: "",
    },

    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
    },

}, {
    timestamps: true,
});

activityLogSchema.index({
    organization: 1,
    createdAt: -1,
});

activityLogSchema.index({
    actor: 1,
    createdAt: -1,
});

// Newest-first listing across all organizations (system administrators)
activityLogSchema.index({
    createdAt: -1,
});

const ActivityLog = mongoose.model(
    "ActivityLog",
    activityLogSchema
);

export default ActivityLog;