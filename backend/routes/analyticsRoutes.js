import express from "express";

import Organization from "../models/Organization.js";
import Membership from "../models/Membership.js";
import Upload from "../models/Upload.js";
import Data from "../models/Data.js";
import Visualization from "../models/Visualization.js";
import Story from "../models/Story.js";

import protectRoute from "../middleware/auth.middleware.js";
import { requireSystemAdmin } from "../middleware/permissions.middleware.js";

const router = express.Router();

// ============================================
// CROSS-ORGANIZATION ANALYTICS
// ============================================

router.get("/", protectRoute, requireSystemAdmin, async (req, res) => {

    try {

        const dateFilter = {};

        if (req.query.startDate) {

            const start = new Date(req.query.startDate);

            if (Number.isNaN(start.getTime())) {
                return res.status(400).json({
                    message: "Invalid start date."
                });
            }

            dateFilter.$gte = start;
        }

        if (req.query.endDate) {

            const end = new Date(req.query.endDate);

            if (Number.isNaN(end.getTime())) {
                return res.status(400).json({
                    message: "Invalid end date."
                });
            }

            end.setUTCHours(23, 59, 59, 999);
            dateFilter.$lte = end;
        }

        if (dateFilter.$gte && dateFilter.$lte &&
            dateFilter.$gte > dateFilter.$lte) {

            return res.status(400).json({
                message: "Start date must precede end date."
            });
        }

        const organizations = await Organization.find({
            active: true
        }).lean();

        const organizationIds = organizations.map(org => org._id);

        const scope = {
            organization: { $in: organizationIds }
        };

        const periodScope = {
            ...scope,
            ...(Object.keys(dateFilter).length
                ? { createdAt: dateFilter }
                : {})
        };

        // Count documents belonging to each organization.
        async function countByOrganization(Model, filter) {

            const results = await Model.aggregate([
                { $match: filter },
                {
                    $group: {
                        _id: "$organization",
                        count: { $sum: 1 }
                    }
                }
            ]);

            return new Map(
                results.map(item => [
                    String(item._id),
                    item.count
                ])
            );
        }

        const [
            uploads,
            records,
            members,
            visualizations,
            stories,
            uploadTrends
        ] = await Promise.all([

            countByOrganization(Upload, periodScope),

            countByOrganization(Data, periodScope),

            countByOrganization(Membership, {
                ...scope,
                status: "active"
            }),

            countByOrganization(Visualization, periodScope),

            countByOrganization(Story, {
                ...scope,
                status: "published",
                ...(Object.keys(dateFilter).length
                    ? { publishedAt: dateFilter }
                    : {})
            }),

            Upload.aggregate([
                { $match: periodScope },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: "%Y-%m",
                                date: "$createdAt"
                            }
                        },
                        uploads: { $sum: 1 },
                        records: { $sum: "$recordsUploaded" }
                    }
                },
                { $sort: { _id: 1 } },
                {
                    $project: {
                        _id: 0,
                        month: "$_id",
                        uploads: 1,
                        records: 1
                    }
                }
            ])

        ]);

        const comparison = organizations.map(org => {

            const id = String(org._id);

            return {
                organizationId: id,
                name: org.displayName || org.name,
                uploads: uploads.get(id) || 0,
                records: records.get(id) || 0,
                members: members.get(id) || 0,
                visualizations: visualizations.get(id) || 0,
                stories: stories.get(id) || 0
            };
        });

        const totals = comparison.reduce((total, org) => ({

            uploads: total.uploads + org.uploads,
            records: total.records + org.records,
            members: total.members + org.members,
            visualizations:
                total.visualizations + org.visualizations,
            stories: total.stories + org.stories

        }), {
            uploads: 0,
            records: 0,
            members: 0,
            visualizations: 0,
            stories: 0
        });

        res.json({
            organizationCount: organizations.length,
            totals,
            comparison,
            uploadTrends
        });

    }
    catch (error) {

        console.error("Analytics error:", error);

        res.status(500).json({
            message: "Unable to load organization analytics."
        });
    }
});

export default router;