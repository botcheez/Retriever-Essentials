import mongoose from "mongoose";

// User feedback collected throughout the application
const feedbackSchema = new mongoose.Schema({

    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        default: null
    },

    // Where the feedback prompt originated
    source: {
        type: String,
        enum: ["upload", "visualization", "visit", "general"],
        default: "general"
    },

    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5,
        validate: Number.isInteger
    },

    category: {
        type: String,
        enum: [
            "Usability",
            "Performance",
            "Bug",
            "Feature Request",
            "General"
        ],
        default: "General"
    },

    comment: {
        type: String,
        trim: true,
        default: "",
        maxlength: 3000
    },

    // Administrator review status
    status: {
        type: String,
        enum: ["new", "reviewed", "resolved"],
        default: "new"
    },

    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },

    reviewedAt: {
        type: Date,
        default: null
    }

}, {
    timestamps: true
});

feedbackSchema.index({
    status: 1,
    createdAt: -1
});

export default mongoose.model("Feedback", feedbackSchema);