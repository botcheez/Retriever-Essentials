import mongoose from "mongoose";

const feedbackPromptSchema = new mongoose.Schema({

    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    source: {
        type: String,
        enum: ["upload", "visualization", "visit"],
        required: true
    },

    acknowledgedCount: {
        type: Number,
        default: 0,
        min: 0
    },

    // Number of logins, used only for the "visit" source (viewers)
    eventCount: {
        type: Number,
        default: 0,
        min: 0
    }

}, {
    timestamps: true
});

feedbackPromptSchema.index(
    { user: 1, source: 1 },
    { unique: true }
);

export default mongoose.model(
    "FeedbackPrompt",
    feedbackPromptSchema
);