import express from "express";

import Story from "../models/Story.js";
import protectRoute from "../middleware/auth.middleware.js";

import {
    requireWorkspacePermission,
    organizationScope,
    resolveOrganization,
    findScopedRecord
} from "../middleware/workspace.middleware.js";

import { PERMISSIONS } from "../config/permissions.js";
import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();

const editableFields = [
    "title",
    "category",
    "content",
    "outcome",
    "impactDate"
];

function getStoryFields(body) {

    return Object.fromEntries(
        editableFields
            .filter(field => body[field] !== undefined)
            .map(field => [field, body[field]])
    );
}

async function recordActivity(req, story, action) {

    try {

        await logActivity({
            actor: req.user._id,
            organization: story.organization,
            action,
            category: "story",
            description: `${action}: ${story.title}`,
            targetId: story._id,
            targetType: "Story"
        });

    }
    catch (error) {

        console.error("Story activity error:", error);
    }
}

// ============================================
// GET STORIES
// ============================================

router.get(
    "/",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.STORIES_VIEW),
    async (req, res) => {

        try {

            const query = organizationScope(req);

            const canManage = req.isSystemAdmin ||
                req.permissions.includes(PERMISSIONS.STORIES_MANAGE);

            // Non-managers can see published stories and their own drafts.
            if (!canManage) {

                query.$or = [
                    { status: "published" },
                    {
                        createdBy: req.user._id,
                        status: "draft"
                    }
                ];
            }

            const stories = await Story.find(query)
                .populate("organization", "name displayName")
                .populate("createdBy", "firstName lastName email")
                .sort({ createdAt: -1 });

            res.json({ stories });

        }
        catch (error) {

            res.status(500).json({
                message: "Unable to load stories."
            });
        }
    }
);

// ============================================
// CREATE STORY
// ============================================

router.post(
    "/",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.STORIES_CREATE),
    resolveOrganization,
    async (req, res) => {

        try {

            const story = await Story.create({
                ...getStoryFields(req.body),
                organization: req.workspaceOrganization._id,
                createdBy: req.user._id,
                status: "draft"
            });

            await recordActivity(req, story, "STORY_CREATED");

            res.status(201).json({
                message: "Story draft created.",
                story
            });

        }
        catch (error) {

            res.status(400).json({
                message: error.message
            });
        }
    }
);

// ============================================
// EDIT STORY
// ============================================

router.patch(
    "/:storyId",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.STORIES_VIEW),
    async (req, res) => {

        try {

            const story = await findScopedRecord(
                Story,
                req,
                req.params.storyId
            );

            if (!story) {

                return res.status(404).json({
                    message: "Story not found."
                });
            }

            const canManage = req.isSystemAdmin ||
                req.permissions.includes(PERMISSIONS.STORIES_MANAGE);

            const canEditOwnDraft =
                req.permissions.includes(PERMISSIONS.STORIES_CREATE) &&
                String(story.createdBy) === String(req.user._id) &&
                story.status === "draft";

            if (!canManage && !canEditOwnDraft) {

                return res.status(403).json({
                    message: "You cannot edit this story."
                });
            }

            Object.assign(story, getStoryFields(req.body));

            await story.save();

            await recordActivity(req, story, "STORY_UPDATED");

            res.json({
                message: "Story updated.",
                story
            });

        }
        catch (error) {

            res.status(400).json({
                message: error.message
            });
        }
    }
);

// ============================================
// PUBLISH, ARCHIVE OR RESTORE STORY
// ============================================

router.patch(
    "/:storyId/status",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.STORIES_MANAGE),
    async (req, res) => {

        try {

            const { status } = req.body;

            if (!["draft", "published", "archived"].includes(status)) {

                return res.status(400).json({
                    message: "Invalid story status."
                });
            }

            const story = await findScopedRecord(
                Story,
                req,
                req.params.storyId
            );

            if (!story) {

                return res.status(404).json({
                    message: "Story not found."
                });
            }

            story.status = status;

            if (status === "published") {

                story.publishedAt = new Date();
                story.publishedBy = req.user._id;

            }
            else {

                story.publishedAt = null;
                story.publishedBy = null;
            }

            await story.save();

            await recordActivity(
                req,
                story,
                `STORY_${status.toUpperCase()}`
            );

            res.json({
                message: `Story status changed to ${status}.`,
                story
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