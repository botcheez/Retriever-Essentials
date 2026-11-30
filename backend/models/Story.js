import mongoose from "mongoose";

// Qualitative impact stories submitted by organizations
const storySchema = new mongoose.Schema({

    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        required: true
    },

    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150
    },

    //Organizations can define their own impact categories
    category: {
        type: String,
        trim: true,
        default: "General",
        maxlength: 100
    },

    // Description of the organization's impact
    content: {
        type: String,
        required: true,
        trim: true,
        maxlength: 10000
    },

    outcome: {
        type: String,
        trim: true,
        default: "",
        maxlength: 3000
    },

    impactDate: {
        type: Date,
        default: Date.now
    },

    // Story publishing workflow
    status: {
        type: String,
        enum: ["draft", "published", "archived"],
        default: "draft"
    },

    publishedAt: {
        type: Date,
        default: null
    },

    publishedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    }

}, {
    timestamps: true
});

storySchema.index({
    organization: 1,
    status: 1,
    createdAt: -1
});

export default mongoose.model("Story", storySchema);