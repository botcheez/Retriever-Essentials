import mongoose from "mongoose";

const organizationSchema = new mongoose.Schema({

    name: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },

    displayName: {
        type: String,
        trim: true,
        default: "",
        maxlength: 150,
    },

    description: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2000,
    },

    active: {
        type: Boolean,
        default: true,
    },

    contactEmail: {
        type: String,
        trim: true,
        lowercase: true,
        default: "",
    },

    contactPhone: {
        type: String,
        trim: true,
        default: "",
    },

    website: {
        type: String,
        trim: true,
        default: "",
    },

    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },

    archivedAt: {
        type: Date,
        default: null,
    },

    archivedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },

}, {
    timestamps: true,
});

organizationSchema.index({ active: 1 });

const Organization = mongoose.model(
    "Organization",
    organizationSchema
);

export default Organization;