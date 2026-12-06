import csv from "csv-parser";
import ExcelJS from "exceljs";
import { Readable } from "stream";
import path from "path";
import { createHash } from "crypto";

// These are the columns our uploaded files are expected to contain
export const requiredColumns = [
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
    "college"
];

const MAX_ROWS = 20000;

// Convert values such as TRUE/FALSE into JavaScript booleans
export function convertBoolean(value) {

    if (value === undefined || value === null || value === "") {
        return false;
    }

    const normalized = String(value).trim().toLowerCase();

    if (["true", "1", "yes"].includes(normalized)) {
        return true;
    }

    if (["false", "0", "no"].includes(normalized)) {
        return false;
    }

    throw new Error(`Invalid boolean value: ${value}`);
}

// Read the CSV file and turn it into JavaScript objects
export function parseCSV(buffer) {

    return new Promise((resolve, reject) => {

        const rows = [];
        let headers = [];

        const parser = csv({
            strict: true,
            mapHeaders: ({ header }) =>
                header.replace(/^\uFEFF/, "").trim()
        });

        Readable.from(buffer)
            .pipe(parser)
            .on("headers", values => {
                headers = values;
            })
            .on("data", row => {

                if (rows.length >= MAX_ROWS) {

                    parser.destroy(
                        new Error(`Maximum ${MAX_ROWS} rows allowed`)
                    );

                    return;
                }

                rows.push(row);
            })
            .on("end", () => resolve({ headers, rows }))
            .on("error", reject);
    });
}

// Convert Excel cells into ordinary values
function readExcelCell(cell) {

    const value = cell.value;

    if (value === null || value === undefined) {
        return "";
    }

    if (value instanceof Date) {
        return value;
    }

    if (typeof value === "object") {

        if ("formula" in value || "sharedFormula" in value) {
            throw new Error("Formula cells are not supported");
        }

        if (Array.isArray(value.richText)) {
            return value.richText.map(part => part.text).join("");
        }

        if ("text" in value) {
            return value.text;
        }

        throw new Error("Unsupported Excel cell format");
    }

    return value;
}

// Read the first worksheet from an XLSX file
export async function parseExcel(buffer) {

    const workbook = new ExcelJS.Workbook();

    await workbook.xlsx.load(buffer);

    const worksheet = workbook.worksheets[0];

    if (!worksheet) {
        throw new Error("The workbook contains no worksheets");
    }

    if (worksheet.rowCount > MAX_ROWS + 1) {
        throw new Error(`Maximum ${MAX_ROWS} rows allowed`);
    }

    const headers = [];

    worksheet.getRow(1).eachCell(
        { includeEmpty: true },
        (cell, column) => {

            headers[column - 1] = String(
                readExcelCell(cell)
            ).trim();
        }
    );

    const rows = [];

    worksheet.eachRow((excelRow, rowNumber) => {

        if (rowNumber === 1) {
            return;
        }

        const row = {};

        headers.forEach((header, index) => {

            if (header) {
                row[header] = readExcelCell(
                    excelRow.getCell(index + 1)
                );
            }
        });

        rows.push(row);
    });

    return { headers, rows };
}

// Normalize text fields
function cleanText(value) {

    return String(value ?? "").trim();
}

// Validate and convert an individual spreadsheet record
export function normalizeRecord(row) {

    const requiredFields = [
        "term_code",
        "activity_date",
        "unit_code",
        "activity_type",
        "event_name"
    ];

    for (const field of requiredFields) {

        if (!cleanText(row[field])) {
            throw new Error(`Missing required field: ${field}`);
        }
    }

    // Validate the activity date
    const activityDate = new Date(row.activity_date);

    if (Number.isNaN(activityDate.getTime())) {
        throw new Error("Invalid activity_date");
    }

    // Validate quantity
    const quantity = cleanText(row.quantity) === ""
        ? 0
        : Number(row.quantity);

    if (!Number.isSafeInteger(quantity) || quantity < 0) {
        throw new Error("Quantity must be a nonnegative integer");
    }

    return {
        term_code: cleanText(row.term_code),
        activity_date: activityDate,
        unit_code: cleanText(row.unit_code),
        activity_type: cleanText(row.activity_type),
        event_name: cleanText(row.event_name),
        quantity,
        level: cleanText(row.level),
        class_standing: cleanText(row.class_standing),
        enrollment_status: cleanText(row.enrollment_status),
        race: cleanText(row.race),
        gender: cleanText(row.gender),
        pell_eligible: convertBoolean(row.pell_eligible),
        first_gen: convertBoolean(row.first_gen),
        transfer_student: convertBoolean(
            row.transfer ?? row.transfer_student
        ),
        housing: cleanText(row.housing),
        college: cleanText(row.college)
    };
}

// Parse and validate an uploaded spreadsheet
export async function parseUploadedFile(file) {

    if (!file) {
        throw new Error("No file was uploaded");
    }

    const extension = path.extname(
        file.originalname
    ).toLowerCase();

    if (![".csv", ".xlsx"].includes(extension)) {
        throw new Error("Only CSV and XLSX files are supported");
    }

    const { headers, rows } = extension === ".csv"
        ? await parseCSV(file.buffer)
        : await parseExcel(file.buffer);

    if (!rows.length) {
        throw new Error("The uploaded file contains no data");
    }

    const nonemptyHeaders = headers.filter(Boolean);

    if (new Set(nonemptyHeaders).size !== nonemptyHeaders.length) {
        throw new Error("The file contains duplicate column names");
    }

    const missingColumns = requiredColumns.filter(
        column => !headers.includes(column)
    );

    const records = [];
    const errors = [];

    if (!missingColumns.length) {

        rows.forEach((row, index) => {

            try {

                /*
                    Do NOT trust organization_ID from the file
                    for ownership. Ownership is assigned by
                    the authenticated backend route.
                */

                records.push(normalizeRecord(row));

            }
            catch (error) {

                errors.push({
                    row: index + 2,
                    message: error.message
                });
            }
        });
    }

    return {
        fileName: file.originalname,
        fileType: extension.slice(1),
        fileSize: file.size,

        fileHash: createHash("sha256")
            .update(file.buffer)
            .digest("hex"),

        totalRows: rows.length,
        validRows: records.length,
        invalidRows: errors.length,

        missingColumns,
        errors,
        records,

        valid:
            missingColumns.length === 0 &&
            errors.length === 0
    };
}