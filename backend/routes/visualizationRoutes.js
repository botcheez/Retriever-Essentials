import express from "express";
import mongoose from "mongoose";

import Visualization from "../models/Visualization.js";
import Upload from "../models/Upload.js";
import Data from "../models/Data.js";

import protectRoute from "../middleware/auth.middleware.js";

import {
    requireWorkspacePermission,
    organizationScope,
    findScopedRecord
} from "../middleware/workspace.middleware.js";

import { PERMISSIONS } from "../config/permissions.js";
import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();

// ============================================
// VISUALIZATION CONFIGURATION
// ============================================

const chartTypes = [
    "bar",
    "line",
    "pie",
    "donut",
    "area",
    "scatter",
    "histogram"
];

const aggregations = [
    "count",
    "sum",
    "average"
];

const editableFields = [
    "title",
    "description",
    "chartType",
    "xAxis",
    "yAxis",
    "aggregation",
    "color",
    "filters",
    "xAxisLabel",
    "yAxisLabel",
    "showLegend",
    "showGrid",
    "pinned"
];

// Only accept supported visualization properties
function getConfiguration(body) {

    const configuration = {};

    for (const field of editableFields) {

        if (body[field] !== undefined) {

            configuration[field] = body[field];
        }
    }

    return configuration;
}

// Validate chart variables against the selected dataset
function validateConfiguration(config, dataset) {

    const columns = dataset.columns;

    const xColumn = columns.find(
        column => column.key === config.xAxis
    );

    const yColumn = columns.find(
        column => column.key === config.yAxis
    );

    if (
        typeof config.title !== "string" ||
        !config.title.trim()
    ) {
        throw new Error("A visualization title is required");
    }

    if (!chartTypes.includes(config.chartType)) {
        throw new Error("Invalid chart type");
    }

    if (!aggregations.includes(config.aggregation)) {
        throw new Error("Invalid aggregation");
    }

    if (!xColumn) {
        throw new Error("Invalid X-axis column");
    }

    if (
        config.aggregation !== "count" &&
        config.chartType !== "histogram" &&
        (!yColumn || yColumn.dataType !== "number")
    ) {
        throw new Error("Select a numeric Y-axis column");
    }

    if (
        config.chartType === "histogram" &&
        xColumn.dataType !== "number"
    ) {
        throw new Error("Histograms require a numeric column");
    }

    if (
        config.chartType === "scatter" &&
        (
            xColumn.dataType !== "number" ||
            yColumn?.dataType !== "number"
        )
    ) {
        throw new Error(
            "Scatter plots require two numeric columns"
        );
    }

    if (
        config.color &&
        !/^#[0-9a-f]{6}$/i.test(config.color)
    ) {
        throw new Error("Invalid chart color");
    }

    if (config.filters?.length) {

        throw new Error(
            "Custom filters are not supported yet"
        );
    }
}

// Record visualization activity
async function recordActivity(req, visual, action) {

    try {

        await logActivity({
            actor: req.user._id,
            organization: visual.organization,
            action,
            category: "visualization",
            description: `${action}: ${visual.title}`,
            targetId: visual._id,
            targetType: "Visualization"
        });

    }
    catch (error) {

        console.error("Visualization activity error:", error);
    }
}

// ============================================
// LIST SAVED VISUALIZATIONS
// ============================================

router.get(
    "/",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.VISUALIZATION_VIEW),

    async (req, res) => {

        try {

            const query = organizationScope(req);

            if (req.query.pinned === "true") {
                query.pinned = true;
            }

            const visualizations = await Visualization.find(query)
                .populate("organization", "name displayName")
                .populate("dataset", "displayName fileName columns")
                .populate("createdBy", "firstName lastName email")
                .sort({ createdAt: -1 });

            res.json({
                count: visualizations.length,
                visualizations
            });

        }
        catch (error) {

            res.status(500).json({
                message: "Failed to retrieve visualizations"
            });
        }
    }
);

// ============================================
// CREATE VISUALIZATION
// ============================================

router.post(
    "/",
    protectRoute,
    requireWorkspacePermission(
        PERMISSIONS.VISUALIZATION_CREATE,
        PERMISSIONS.DATA_VIEW
    ),

    async (req, res) => {

        try {

            const dataset = await findScopedRecord(
                Upload,
                req,
                req.body.dataset
            );

            if (
                !dataset ||
                !dataset.linkedRecords ||
                dataset.schemaType !== "custom"
            ) {

                return res.status(404).json({
                    message: "Compatible dataset not found"
                });
            }

            const config = {
                chartType: "bar",
                aggregation: "count",
                color: "#fdb515",
                ...getConfiguration(req.body)
            };

            validateConfiguration(config, dataset);

            const visual = await Visualization.create({

                ...config,

                organization: dataset.organization,
                dataset: dataset._id,
                createdBy: req.user._id
            });

            await recordActivity(
                req,
                visual,
                "VISUALIZATION_CREATED"
            );

            res.status(201).json({
                message: "Visualization saved successfully",
                visualization: visual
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
// UPDATE VISUALIZATION
// ============================================

router.patch(
    "/:id",
    protectRoute,
    requireWorkspacePermission(
        PERMISSIONS.VISUALIZATION_EDIT,
        PERMISSIONS.DATA_VIEW
    ),

    async (req, res) => {

        try {

            const visual = await findScopedRecord(
                Visualization,
                req,
                req.params.id
            );

            if (!visual) {

                return res.status(404).json({
                    message: "Visualization not found"
                });
            }

            const dataset = await Upload.findOne({
                _id: visual.dataset,
                organization: visual.organization
            });

            if (!dataset) {

                return res.status(404).json({
                    message: "Dataset not found"
                });
            }

            const updates = getConfiguration(req.body);

            validateConfiguration(
                {
                    ...visual.toObject(),
                    ...updates
                },
                dataset
            );

            Object.assign(visual, updates);

            await visual.save();

            await recordActivity(
                req,
                visual,
                "VISUALIZATION_UPDATED"
            );

            res.json({
                message: "Visualization updated successfully",
                visualization: visual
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
// DELETE VISUALIZATION
// ============================================

router.delete(
    "/:id",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.VISUALIZATION_DELETE),

    async (req, res) => {

        try {

            const visual = await findScopedRecord(
                Visualization,
                req,
                req.params.id
            );

            if (!visual) {

                return res.status(404).json({
                    message: "Visualization not found"
                });
            }

            await visual.deleteOne();

            await recordActivity(
                req,
                visual,
                "VISUALIZATION_DELETED"
            );

            res.json({
                message: "Visualization deleted successfully"
            });

        }
        catch (error) {

            res.status(500).json({
                message: "Failed to delete visualization"
            });
        }
    }
);

// ============================================
// RETRIEVE DATA FOR CHART GENERATION
// ============================================

router.get(
    "/dataset/:datasetId",
    protectRoute,
    requireWorkspacePermission(
        PERMISSIONS.VISUALIZATION_VIEW,
        PERMISSIONS.DATA_VIEW
    ),

    async (req, res) => {

        try {

            const dataset = await findScopedRecord(
                Upload,
                req,
                req.params.datasetId
            );

            if (
                !dataset ||
                !dataset.linkedRecords ||
                dataset.schemaType !== "custom"
            ) {

                return res.status(404).json({
                    message: "Compatible dataset not found"
                });
            }

            const records = await Data.find({
                uploadId: dataset._id,
                organization: dataset.organization
            })
                .select("values -_id")
                .limit(20000)
                .lean();

            res.json({
                dataset,
                records: records.map(record => record.values)
            });

        }
        catch (error) {

            res.status(500).json({
                message: "Failed to retrieve chart data"
            });
        }
    }
);

export default router;