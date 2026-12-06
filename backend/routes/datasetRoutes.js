import express from "express";
import mongoose from "mongoose";
import multer from "multer";

import Data from "../models/Data.js";
import Upload from "../models/Upload.js";
import Visualization from "../models/Visualization.js";

import protectRoute from "../middleware/auth.middleware.js";

import {
    requireWorkspacePermission,
    organizationScope,
    resolveOrganization,
    findScopedRecord
} from "../middleware/workspace.middleware.js";

import { PERMISSIONS } from "../config/permissions.js";

import {
    parseUniversalFile,
    normalizeCustomRecord
} from "../utils/universalFileParser.js";

import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();

// ============================================
// FILE UPLOAD CONFIGURATION
// ============================================

const upload = multer({

    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1
    }
});

// Record dataset activity without failing successful operations
async function recordActivity(req, dataset, action, description) {

    try {

        await logActivity({
            actor: req.user._id,
            organization: dataset.organization,
            action,
            category: "data",
            description,
            targetId: dataset._id,
            targetType: "Upload"
        });

    }
    catch (error) {

        console.error("Dataset activity error:", error);
    }
}

// ============================================
// DATASET PREVIEW
// ============================================

router.post(
    "/preview",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_UPLOAD),
    upload.single("file"),
    resolveOrganization,

    async (req, res) => {

        try {

            const parsed = await parseUniversalFile(req.file);

            const duplicate = await Upload.exists({
                organization: req.workspaceOrganization._id,
                fileHash: parsed.fileHash
            });

            // Do not send the entire spreadsheet during preview
            const { records, ...preview } = parsed;

            res.json({
                ...preview,
                duplicate: Boolean(duplicate)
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
// CREATE UNIVERSAL DATASET
// ============================================

router.post(
    "/upload",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_UPLOAD),
    upload.single("file"),
    resolveOrganization,

    async (req, res) => {

        let parsed;

        // Revalidate the original file on the server
        try {

            const columns = req.body.columns
                ? JSON.parse(req.body.columns)
                : null;

            parsed = await parseUniversalFile(
                req.file,
                columns
            );

        }
        catch (error) {

            return res.status(400).json({
                message: error.message
            });
        }

        if (!parsed.valid) {

            return res.status(400).json({
                message: "The dataset contains invalid records",
                errors: parsed.errors
            });
        }

        const session = await mongoose.startSession();

        let dataset;

        try {

            // Save the dataset and its records together
            await session.withTransaction(async () => {

                const [created] = await Upload.create(
                    [{
                        organization: req.workspaceOrganization._id,
                        uploadedBy: req.user._id,
                        fileName: parsed.fileName,
                        fileType: parsed.fileType,
                        fileSize: parsed.fileSize,
                        fileHash: parsed.fileHash,
                        recordsUploaded: parsed.records.length,
                        schemaType: "custom",
                        columns: parsed.columns,
                        linkedRecords: true,

                        displayName:
                            req.body.displayName?.trim() ||
                            parsed.fileName,

                        description:
                            req.body.description?.trim() || ""
                    }],
                    { session }
                );

                dataset = created;

                const records = parsed.records.map(values => ({

                    organization: dataset.organization,
                    uploadedBy: req.user._id,
                    uploadId: dataset._id,
                    fileName: parsed.fileName,
                    fileType: parsed.fileType,
                    schemaType: "custom",
                    values
                }));

                await Data.insertMany(
                    records,
                    { session }
                );
            });

        }
        catch (error) {

            console.error("Dataset upload error:", error);

            if (error.code === 11000) {

                return res.status(409).json({
                    message:
                        "This file has already been uploaded to this organization"
                });
            }

            return res.status(500).json({
                message: "Failed to save dataset"
            });

        }
        finally {

            await session.endSession();
        }

        await recordActivity(
            req,
            dataset,
            "DATASET_UPLOADED",
            `Uploaded dataset: ${dataset.displayName}`
        );

        res.status(201).json({
            message: "Dataset uploaded successfully",
            dataset,
            recordsSaved: parsed.records.length
        });
    }
);

// ============================================
// RETRIEVE DATASETS
// ============================================

router.get(
    "/",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_VIEW),

    async (req, res) => {

        try {

            const query = organizationScope(req);

            if (req.isSystemAdmin && req.query.organizationId) {

                if (
                    !mongoose.isValidObjectId(
                        req.query.organizationId
                    )
                ) {

                    return res.status(400).json({
                        message: "Invalid organization"
                    });
                }

                query.organization = req.query.organizationId;
            }

            const datasets = await Upload.find(query)
                .populate("organization", "name displayName")
                .populate("uploadedBy", "firstName lastName email")
                .sort({ createdAt: -1 });

            res.json({
                count: datasets.length,
                datasets
            });

        }
        catch (error) {

            res.status(500).json({
                message: "Failed to retrieve datasets"
            });
        }
    }
);

// ============================================
// RETRIEVE INDIVIDUAL DATASET
// ============================================

router.get(
    "/:datasetId",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_VIEW),

    async (req, res) => {

        try {

            const dataset = await findScopedRecord(
                Upload,
                req,
                req.params.datasetId
            );

            if (!dataset) {

                return res.status(404).json({
                    message: "Dataset not found"
                });
            }

            res.json({ dataset });

        }
        catch (error) {

            res.status(500).json({
                message: "Failed to retrieve dataset"
            });
        }
    }
);

// ============================================
// RETRIEVE DATASET RECORDS WITH PAGINATION
// ============================================

router.get(
    "/:datasetId/records",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_VIEW),

    async (req, res) => {

        try {

            const dataset = await findScopedRecord(
                Upload,
                req,
                req.params.datasetId
            );

            if (!dataset) {

                return res.status(404).json({
                    message: "Dataset not found"
                });
            }

            if (!dataset.linkedRecords) {

                return res.json({
                    records: [],
                    total: 0,
                    legacy: true
                });
            }

            const page = Math.min(
                10000,
                Math.max(
                    1,
                    parseInt(req.query.page, 10) || 1
                )
            );

            const limit = Math.min(
                200,
                Math.max(
                    1,
                    parseInt(req.query.limit, 10) || 50
                )
            );

            const query = {
                uploadId: dataset._id,
                organization: dataset.organization
            };

            const [records, total] = await Promise.all([

                Data.find(query)
                    .sort({ _id: 1 })
                    .skip((page - 1) * limit)
                    .limit(limit),

                Data.countDocuments(query)
            ]);

            res.json({
                records,
                total,
                page,
                limit,
                pages: Math.ceil(total / limit)
            });

        }
        catch (error) {

            res.status(500).json({
                message: "Failed to retrieve dataset records"
            });
        }
    }
);

// ============================================
// UPDATE DATASET INFORMATION
// ============================================

router.patch(
    "/:datasetId",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_EDIT),

    async (req, res) => {

        try {

            const dataset = await findScopedRecord(
                Upload,
                req,
                req.params.datasetId
            );

            if (!dataset) {

                return res.status(404).json({
                    message: "Dataset not found"
                });
            }

            if (typeof req.body.displayName === "string") {

                dataset.displayName =
                    req.body.displayName.trim();
            }

            if (typeof req.body.description === "string") {

                dataset.description =
                    req.body.description.trim();
            }

            await dataset.save();

            await recordActivity(
                req,
                dataset,
                "DATASET_UPDATED",
                `Updated dataset: ${dataset.displayName}`
            );

            res.json({
                message: "Dataset updated successfully",
                dataset
            });

        }
        catch (error) {

            res.status(
                error.name === "ValidationError" ? 400 : 500
            ).json({
                message: "Failed to update dataset"
            });
        }
    }
);

// ============================================
// UPDATE INDIVIDUAL DATA RECORD
// ============================================

router.patch(
    "/:datasetId/records/:recordId",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_EDIT),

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
                    message: "Editable dataset not found"
                });
            }

            if (
                !mongoose.isValidObjectId(
                    req.params.recordId
                )
            ) {

                return res.status(400).json({
                    message: "Invalid record identifier"
                });
            }

            const record = await Data.findOne({
                _id: req.params.recordId,
                uploadId: dataset._id,
                organization: dataset.organization
            });

            if (!record) {

                return res.status(404).json({
                    message: "Record not found"
                });
            }

            const updates = req.body.values;

            if (
                !updates ||
                typeof updates !== "object" ||
                Array.isArray(updates)
            ) {

                return res.status(400).json({
                    message: "Valid record values are required"
                });
            }

            // Reject fields not defined in the dataset schema
            const allowedKeys = new Set(
                dataset.columns.map(column => column.key)
            );

            if (
                Object.keys(updates).some(
                    key => !allowedKeys.has(key)
                )
            ) {

                return res.status(400).json({
                    message: "Unknown dataset field"
                });
            }

            try {

                record.values = normalizeCustomRecord(
                    {
                        ...record.values,
                        ...updates
                    },
                    dataset.columns
                );

            }
            catch (error) {

                return res.status(400).json({
                    message: error.message
                });
            }

            record.markModified("values");

            await record.save();

            await recordActivity(
                req,
                dataset,
                "DATA_RECORD_UPDATED",
                `Updated record in ${dataset.displayName}`
            );

            res.json({
                message: "Record updated successfully",
                record
            });

        }
        catch (error) {

            res.status(500).json({
                message: "Failed to update record"
            });
        }
    }
);

// ============================================
// DELETE DATASET AND ASSOCIATED RECORDS
// ============================================

router.delete(
    "/:datasetId",
    protectRoute,
    requireWorkspacePermission(PERMISSIONS.DATA_DELETE),

    async (req, res) => {

        const session = await mongoose.startSession();

        let dataset;

        try {

            await session.withTransaction(async () => {

                dataset = await Upload.findOne({
                    _id: req.params.datasetId,
                    ...organizationScope(req)
                }).session(session);

                if (!dataset) {

                    const error = new Error("Dataset not found");
                    error.status = 404;
                    throw error;
                }

                // Historical uploads cannot be safely deleted
                // until their individual records are linked.
                if (!dataset.linkedRecords) {

                    const error = new Error(
                        "Historical datasets cannot be safely deleted"
                    );

                    error.status = 409;
                    throw error;
                }

                // Remove only records owned by this dataset
                await Data.deleteMany(
                    {
                        uploadId: dataset._id,
                        organization: dataset.organization
                    },
                    { session }
                );

                // Remove charts that depend on this dataset
                await Visualization.deleteMany(
                    {
                        dataset: dataset._id,
                        organization: dataset.organization
                    },
                    { session }
                );

                await Upload.deleteOne(
                    { _id: dataset._id },
                    { session }
                );
            });

        }
        catch (error) {

            return res.status(error.status || 500).json({
                message: error.status
                    ? error.message
                    : "Failed to delete dataset"
            });

        }
        finally {

            await session.endSession();
        }

        await recordActivity(
            req,
            dataset,
            "DATASET_DELETED",
            `Deleted dataset: ${dataset.displayName}`
        );

        res.json({
            message: "Dataset and associated records deleted"
        });
    }
);

// Handle file upload size errors
router.use((error, req, res, next) => {

    if (error instanceof multer.MulterError) {

        return res.status(400).json({
            message: error.code === "LIMIT_FILE_SIZE"
                ? "Files must not exceed 5 MB"
                : "Invalid file upload"
        });
    }

    next(error);
});

export default router;