import express from "express";
import multer from "multer";
import csv from "csv-parser";
import { Readable } from "stream";
import path from "path";
import { PERMISSIONS } from "../config/permissions.js";

import Data from "../models/Data.js";
import Upload from "../models/Upload.js";
import protectRoute from "../middleware/auth.middleware.js";
import { logActivity } from "../utils/activityLogger.js";

const router = express.Router();

function requireDataPermission(permission) {

    return (req, res, next) => {

        if (!req.permissions?.includes(permission)) {

            return res.status(403).json({
                message: "You do not have permission for this action",
            });
        }

        next();
    };
}

// Store uploaded files in memory while we process them
const upload = multer({
  storage: multer.memoryStorage(),
  // Limit uploaded files to 5 MB for now
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

// These are the columns our CSV file is expected to contain
const requiredColumns = [
  "organization_ID",
  "term_code",
  "activity_date",
  "unit_code",
  "activity_type",
  "event_name",
  "quantity",
  "level",
  "class_standing",
  "enrollment_status",
  "race",
  "gender",
  "pell_eligible",
  "first_gen",
  "transfer",
  "housing",
  "college",
];

// Convert values such as TRUE/FALSE from the CSV into JavaScript booleans
const convertBoolean = (value) => {
  if (value === undefined || value === null || value === "") {
    return false;
  }

  const normalizedValue = String(value).trim().toLowerCase();

  if (
    normalizedValue === "true" ||
    normalizedValue === "1" ||
    normalizedValue === "yes"
  ) {
    return true;
  }

  if (
    normalizedValue === "false" ||
    normalizedValue === "0" ||
    normalizedValue === "no"
  ) {
    return false;
  }

  throw new Error(`Invalid boolean value: ${value}`);
};

// Read the CSV file and turn it into JavaScript objects
const parseCSV = (buffer) => {
  return new Promise((resolve, reject) => {
    const rows = [];
    let headers = [];

    Readable.from(buffer)
      .pipe(
        csv({
          mapHeaders: ({ header }) => header.trim(),
        })
      )
      .on("headers", (csvHeaders) => {
        headers = csvHeaders;
      })
      .on("data", (row) => {
        rows.push(row);
      })
      .on("end", () => {
        resolve({
          headers,
          rows,
        });
      })
      .on("error", (error) => {
        reject(error);
      });
  });
};

// Upload a data file
router.post(
  "/upload",
  protectRoute,
  requireDataPermission(PERMISSIONS.DATA_UPLOAD),
  upload.single("file"),
  async (req, res) => {
    try {
      // Make sure a file was actually uploaded
      if (!req.file) {
        return res.status(400).json({
          message: "No file was uploaded",
        });
      }

      // Make sure the logged-in user belongs to an organization
      if (!req.user.organization?.active) {
          return res.status(403).json({
              message: "An active organization is required to upload data",
          });
      }

      // Check the file extension
      const fileExtension = path
        .extname(req.file.originalname)
        .toLowerCase();

      if (fileExtension !== ".csv") {
        return res.status(400).json({
          message: "Only CSV files are currently supported",
        });
      }

      // Read the CSV
      const { headers, rows } = await parseCSV(req.file.buffer);

      // Make sure the file contains data
      if (rows.length === 0) {
        return res.status(400).json({
          message: "The uploaded CSV file contains no data",
        });
      }

      // Check that all expected columns exist
      const missingColumns = requiredColumns.filter(
        (column) => !headers.includes(column)
      );

      if (missingColumns.length > 0) {
        return res.status(400).json({
          message: "CSV file is missing required columns",
          missingColumns,
        });
      }

      const records = [];

      // Validate and convert every CSV row
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];

        // Required basic fields
        if (
          !row.term_code ||
          !row.activity_date ||
          !row.unit_code ||
          !row.activity_type ||
          !row.event_name
        ) {
          return res.status(400).json({
            message: `Missing required data in row ${i + 2}`,
          });
        }

        // Validate the activity date
        const activityDate = new Date(row.activity_date);

        if (Number.isNaN(activityDate.getTime())) {
          return res.status(400).json({
            message: `Invalid activity_date in row ${i + 2}`,
          });
        }

        // Validate quantity
        const quantity = row.quantity === "" ? 0 : Number(row.quantity);

        if (!Number.isInteger(quantity) || quantity < 0) {
          return res.status(400).json({
            message: `Invalid quantity in row ${i + 2}`,
          });
        }

        const record = {
          /*
            Do NOT trust organization_ID from the CSV for ownership.
            The authenticated user's organization determines
            which organization owns this data.
          */
          organization: req.user.organization._id || req.user.organization,
          uploadedBy: req.user._id,
          fileName: req.file.originalname,
          fileType: "csv",
          term_code: row.term_code.trim(),
          activity_date: activityDate,
          unit_code: row.unit_code.trim(),
          activity_type: row.activity_type.trim(),
          event_name: row.event_name.trim(),
          quantity: quantity,
          level: row.level?.trim(),
          class_standing: row.class_standing?.trim(),
          enrollment_status: row.enrollment_status?.trim(),
          race: row.race?.trim(),
          gender: row.gender?.trim(),
          pell_eligible: convertBoolean(row.pell_eligible),
          first_gen: convertBoolean(row.first_gen),
          transfer_student: convertBoolean(row.transfer),
          housing: row.housing?.trim(),
          college: row.college?.trim(),
        };

        records.push(record);
      }

      // Save every row to MongoDB
      const savedRecords = await Data.insertMany(records);

      // Save the upload itself so we can display upload history
      await Upload.create({
        organization: req.user.organization._id || req.user.organization,
        uploadedBy: req.user._id,
        fileName: req.file.originalname,
        fileType: path
          .extname(req.file.originalname)
          .replace(".", "")
          .toLowerCase(),
        fileSize: req.file.size,
        recordsUploaded: records.length,
      });

      return res.status(201).json({
        message: "File uploaded successfully",
        fileName: req.file.originalname,
        recordsSaved: savedRecords.length,
      });
    } catch (error) {
      console.log("Upload error:", error);


    // Record successful standard uploads for activity history
    // and the automatic feedback system.

    try {

        await logActivity({
            actor: req.user._id,
            organization: req.user.organization._id,
            action: "DATA_UPLOADED",
            category: "data",
            description: `Uploaded standard dataset: ${req.file.originalname}`,
            targetType: "Upload"
        });

    }
    catch (error) {

        console.error("Upload activity logging error:", error);
    }

      return res.status(500).json({
        message: "Failed to process uploaded file",
        error: error.message,
      });
    }
  }
);

// Get all data (admin sees all organizations; standard users see only their own organization)
router.get("/", protectRoute, requireDataPermission(PERMISSIONS.DATA_VIEW), async (req, res) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({
        message: "User is not associated with an organization",
      });
    }

    const isAdmin = req.isSystemAdmin;

    // Admin queries all records; standard organizations are locked to their own org ID
    // Existing basic needs charts use the standard data structure.
    // Custom datasets are handled by the universal dataset API.
    const query = {
        ...(isAdmin
            ? {}
            : { organization: req.user.organization._id }),

        schemaType: { $ne: "custom" }
    };

    const records = await Data.find(query)
      .populate("organization", "name")
      .sort({ activity_date: 1 });

    return res.status(200).json({
      count: records.length,
      isAdmin,
      organizationName: req.user.organization.name,
      data: records,
    });
  } catch (error) {
    console.log("Error retrieving data:", error);

    return res.status(500).json({
      message: "Failed to retrieve data",
      error: error.message,
    });
  }
});

// Get upload history (admin sees all uploads; standard users see only their organization's uploads)
router.get("/uploads", protectRoute, requireDataPermission(PERMISSIONS.DATA_VIEW), async (req, res) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({
        message: "User is not associated with an organization",
      });
    }

    const isAdmin = req.isSystemAdmin;
    const query = isAdmin ? {} : { organization: req.user.organization._id };

    const uploads = await Upload.find(query)
      .populate("uploadedBy", "email")
      .populate("organization", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      count: uploads.length,
      isAdmin,
      uploads,
    });
  } catch (error) {
    console.log("Error retrieving upload history:", error);

    return res.status(500).json({
      message: "Failed to retrieve upload history",
      error: error.message,
    });
  }
});

export default router;
