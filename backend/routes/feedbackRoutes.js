import express from "express";

import Feedback from "../models/Feedback.js";
import FeedbackPrompt from "../models/FeedbackPrompt.js";
import ActivityLog from "../models/ActivityLog.js";

import protectRoute from "../middleware/auth.middleware.js";
import { requireSystemAdmin } from "../middleware/permissions.middleware.js";

const router = express.Router();

const sources = ["upload", "visualization", "visit"];

// Viewers are asked after their 5th login, then every 10 logins.
// Everyone else is asked every 2 uploads or saved charts.
const FIRST_VISIT_PROMPT = 5;
const LATER_VISIT_PROMPT = 10;
const ACTION_PROMPT = 2;

function isViewer(req) {
    return !req.isSystemAdmin && req.membership?.role === "viewer";
}

// Which prompt reasons apply to this user
function sourcesFor(req) {
    return isViewer(req)
        ? ["visit"]
        : ["upload", "visualization"];
}

// How many new actions are needed before the next prompt
function promptThreshold(source, acknowledged) {

    if (source !== "visit") {
        return ACTION_PROMPT;
    }

    return acknowledged === 0
        ? FIRST_VISIT_PROMPT
        : LATER_VISIT_PROMPT;
}

// Count successful operations recorded in the activity history,
// or the stored login count for the "visit" source.
async function getOperationCount(userId, source) {

    if (source === "visit") {

        const record = await FeedbackPrompt.findOne({
            user: userId,
            source: "visit"
        });

        return record?.eventCount || 0;
    }

    const actions = source === "upload"
        ? ["DATASET_UPLOADED", "DATA_UPLOADED"]
        : ["VISUALIZATION_CREATED"];

    return ActivityLog.countDocuments({
        actor: userId,
        action: { $in: actions }
    });
}

// ============================================
// CHECK WHETHER FEEDBACK IS DUE
// ============================================

router.get("/prompt", protectRoute, async (req, res) => {

    try {

        for (const source of sourcesFor(req)) {

            const count = await getOperationCount(
                req.user._id,
                source
            );

            const prompt = await FeedbackPrompt.findOne({
                user: req.user._id,
                source
            });

            const acknowledged = prompt?.acknowledgedCount || 0;

            if (count - acknowledged >= promptThreshold(source, acknowledged)) {

                return res.json({
                    due: true,
                    source,
                    count
                });
            }
        }

        res.json({ due: false });

    }
    catch (error) {

        res.status(500).json({
            message: "Unable to check feedback status."
        });
    }
});

// ============================================
// DISMISS FEEDBACK PROMPT
// ============================================

router.post("/dismiss", protectRoute, async (req, res) => {

    try {

        const { source } = req.body;

        if (!sources.includes(source)) {

            return res.status(400).json({
                message: "Invalid feedback source."
            });
        }

        const count = await getOperationCount(req.user._id, source);

        await FeedbackPrompt.findOneAndUpdate(
            {
                user: req.user._id,
                source
            },
            {
                $max: { acknowledgedCount: count }
            },
            {
                upsert: true
            }
        );

        res.json({ message: "Feedback prompt dismissed." });

    }
    catch (error) {

        res.status(500).json({
            message: "Unable to dismiss feedback prompt."
        });
    }
});

// ============================================
// SUBMIT FEEDBACK
// ============================================

router.post("/", protectRoute, async (req, res) => {

    try {

        const {
            source = "general",
            rating,
            category,
            comment
        } = req.body;

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {

            return res.status(400).json({
                message: "Select a rating between 1 and 5."
            });
        }

        const feedback = await Feedback.create({
            user: req.user._id,
            organization: req.user.organization?._id || null,
            source,
            rating,
            category,
            comment
        });

        if (sources.includes(source)) {

            const count = await getOperationCount(
                req.user._id,
                source
            );

            await FeedbackPrompt.findOneAndUpdate(
                {
                    user: req.user._id,
                    source
                },
                {
                    $max: { acknowledgedCount: count }
                },
                {
                    upsert: true
                }
            );
        }

        res.status(201).json({
            message: "Thank you for your feedback.",
            feedback
        });

    }
    catch (error) {

        res.status(400).json({
            message: error.message
        });
    }
});

// ============================================
// ADMINISTRATOR FEEDBACK REVIEW
// ============================================

router.get(
    "/",
    protectRoute,
    requireSystemAdmin,
    async (req, res) => {

        try {

            const feedback = await Feedback.find()
                .populate("user", "firstName lastName email")
                .populate("organization", "name displayName")
                .sort({ createdAt: -1 });

            res.json({ feedback });

        }
        catch (error) {

            res.status(500).json({
                message: "Unable to load feedback."
            });
        }
    }
);

router.patch(
    "/:feedbackId/status",
    protectRoute,
    requireSystemAdmin,
    async (req, res) => {

        try {

            const { status } = req.body;

            if (!["new", "reviewed", "resolved"].includes(status)) {

                return res.status(400).json({
                    message: "Invalid feedback status."
                });
            }

            const feedback = await Feedback.findByIdAndUpdate(
                req.params.feedbackId,
                {
                    status,
                    reviewedBy: status === "new" ? null : req.user._id,
                    reviewedAt: status === "new" ? null : new Date()
                },
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!feedback) {

                return res.status(404).json({
                    message: "Feedback not found."
                });
            }

            res.json({
                message: "Feedback status updated.",
                feedback
            });

        }
        catch (error) {

            res.status(400).json({
                message: error.message
            });
        }
    }
);

export default router;