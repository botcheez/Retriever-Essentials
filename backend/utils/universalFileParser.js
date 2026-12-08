import path from "path";
import { createHash } from "crypto";

import {
    parseCSV,
    parseExcel,
    convertBoolean
} from "./fileParser.js";

// ============================================
// FILE VALIDATION CONSTANTS
// ============================================

const MAX_COLUMNS = 100;
const MAX_CELL_LENGTH = 10000;

const DATA_TYPES = [
    "string",
    "number",
    "date",
    "boolean"
];

// Determine whether a spreadsheet value is empty
function isEmpty(value) {

    return value === null ||
        value === undefined ||
        String(value).trim() === "";
}

// ============================================
// DATA TYPE DETECTION
// ============================================

// Recognize numeric values, including currency and commas
function parseNumber(value) {

    if (typeof value === "number") {

        if (!Number.isFinite(value)) {
            throw new Error("Invalid numeric value");
        }

        return value;
    }

    const normalized = String(value)
        .trim()
        .replace(/[$,]/g, "");

    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
        throw new Error("Invalid numeric value");
    }

    const number = Number(normalized);

    if (!Number.isFinite(number)) {
        throw new Error("Invalid numeric value");
    }

    return number;
}

// Recognize date values without treating arbitrary numbers as dates
function parseDate(value) {

    if (value instanceof Date) {

        if (Number.isNaN(value.getTime())) {
            throw new Error("Invalid date");
        }

        return value;
    }

    let text = String(value).trim();

    // Accept dates exported as midnight UTC timestamps (e.g. 2026-09-01T00:00:00.000Z)
    const timestamp = text.match(
        /^(\d{4}-\d{2}-\d{2})T00:00:00(\.0+)?Z$/
    );

    if (timestamp) {
        text = timestamp[1];
    }

    const match = text.match(
        /^(\d{4})-(\d{2})-(\d{2})$/
    );

    if (!match) {
        throw new Error("Dates must use YYYY-MM-DD format");
    }

    const date = new Date(`${text}T00:00:00.000Z`);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== text
    ) {
        throw new Error("Invalid date");
    }

    return date;
}

// Check whether every populated value matches a data type
function matchesType(values, parser) {

    return values.every(value => {

        try {

            parser(value);

            return true;

        }
        catch {

            return false;
        }
    });
}

// Automatically infer the most appropriate column type
export function inferDataType(values) {

    const populatedValues = values.filter(
        value => !isEmpty(value)
    );

    if (!populatedValues.length) {
        return "string";
    }

    // Check explicit boolean values before numeric values
    const booleanValues = populatedValues.every(value =>

        typeof value === "boolean" ||

        ["true", "false", "yes", "no"].includes(
            String(value).trim().toLowerCase()
        )
    );

    if (booleanValues) {
        return "boolean";
    }

    if (matchesType(populatedValues, parseDate)) {
        return "date";
    }

    // Preserve identifiers containing leading zeroes
    const containsLeadingZeroes = populatedValues.some(
        value =>
            typeof value === "string" &&
            /^0\d+$/.test(value.trim())
    );

    if (
        !containsLeadingZeroes &&
        matchesType(populatedValues, parseNumber)
    ) {
        return "number";
    }

    return "string";
}

// ============================================
// COLUMN DEFINITIONS
// ============================================

// Generate safe internal identifiers for spreadsheet columns
function createColumnKey(index) {

    return `column_${index + 1}`;
}

// Detect the structure of an uploaded spreadsheet
function detectColumns(headers, rows) {

    return headers.map((header, index) => ({

        key: createColumnKey(index),

        label: header,

        dataType: inferDataType(
            rows.map(row => row[header])
        ),

        required: false
    }));
}

// Validate user-confirmed column definitions
function validateColumns(headers, columns) {

    if (
        !Array.isArray(columns) ||
        columns.length !== headers.length
    ) {
        throw new Error(
            "Column definitions do not match the uploaded file"
        );
    }

    return columns.map((column, index) => {

        if (
            !column ||
            column.label !== headers[index] ||
            !DATA_TYPES.includes(column.dataType) ||
            typeof column.required !== "boolean"
        ) {
            throw new Error(
                `Invalid column definition: ${headers[index]}`
            );
        }

        return {
            key: createColumnKey(index),
            label: headers[index],
            dataType: column.dataType,
            required: column.required
        };
    });
}

// ============================================
// RECORD VALIDATION
// ============================================

// Convert a spreadsheet value into its configured data type
export function convertCell(value, column) {

    if (isEmpty(value)) {

        if (column.required) {
            throw new Error("This field is required");
        }

        return null;
    }

    if (String(value).length > MAX_CELL_LENGTH) {
        throw new Error("Cell exceeds maximum length");
    }

    switch (column.dataType) {

        case "number":
            return parseNumber(value);

        case "date":
            return parseDate(value);

        case "boolean":
            return convertBoolean(value);

        case "string":
            return value instanceof Date
                ? value.toISOString()
                : String(value).trim();

        default:
            throw new Error("Unsupported data type");
    }
}

// Pick the dataset's main date column, preferring one whose name mentions a date
export function pickDateColumn(columns) {

    const dateColumns = (columns || []).filter(
        column => column.dataType === "date"
    );

    return (
        dateColumns.find(item => /date/i.test(item.label)) ||
        dateColumns[0] ||
        null
    );
}

// Find the earliest and latest date in the file's main date column
export function findDateRange(columns, records) {

    const column = pickDateColumn(columns);

    if (!column) {
        return null;
    }

    let start = null;
    let end = null;

    for (const record of records) {

        const value = record[column.key];

        if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
            continue;
        }

        if (!start || value < start) start = value;
        if (!end || value > end) end = value;
    }

    if (!start) {
        return null;
    }

    return {
        column: column.label,
        start,
        end
    };
}

// Validate a record against its dataset's column definitions
export function normalizeCustomRecord(values, columns) {

    const normalized = {};

    for (const column of columns) {

        try {

            normalized[column.key] = convertCell(
                values[column.key],
                column
            );

        }
        catch (error) {

            throw new Error(
                `${column.label}: ${error.message}`
            );
        }
    }

    return normalized;
}

// ============================================
// UNIVERSAL FILE PROCESSING
// ============================================

export async function parseUniversalFile(
    file,
    confirmedColumns = null
) {

    if (!file) {
        throw new Error("No file was uploaded");
    }

    const extension = path.extname(
        file.originalname
    ).toLowerCase();

    if (![".csv", ".xlsx"].includes(extension)) {
        throw new Error(
            "Only CSV and XLSX files are supported"
        );
    }

    const { headers, rows } = extension === ".csv"
        ? await parseCSV(file.buffer)
        : await parseExcel(file.buffer);

    // Validate spreadsheet structure
    if (!headers.length || !rows.length) {
        throw new Error(
            "The spreadsheet contains no data"
        );
    }

    if (headers.length > MAX_COLUMNS) {
        throw new Error(
            `Maximum ${MAX_COLUMNS} columns allowed`
        );
    }

    if (
        Array.from(headers).some(header =>
            typeof header !== "string" ||
            !header.trim() ||
            header.length > 150
        )
    ) {
        throw new Error(
            "Every column must have a valid header"
        );
    }

    const normalizedHeaders = headers.map(
        header => header.trim().toLowerCase()
    );

    if (
        new Set(normalizedHeaders).size !== headers.length
    ) {
        throw new Error(
            "Duplicate column names are not allowed"
        );
    }

    // Infer the schema or use the user's confirmed definitions
    const columns = confirmedColumns
        ? validateColumns(headers, confirmedColumns)
        : detectColumns(headers, rows);

    const records = [];
    const errors = [];

    // Validate each spreadsheet row
    rows.forEach((row, index) => {

        const rawValues = {};

        for (const column of columns) {

            rawValues[column.key] = row[column.label];
        }

        try {

            records.push(
                normalizeCustomRecord(
                    rawValues,
                    columns
                )
            );

        }
        catch (error) {

            errors.push({
                row: index + 2,
                message: error.message
            });
        }
    });

    return {

        fileName: file.originalname,

        fileType: extension.slice(1),

        fileSize: file.size,

        fileHash: createHash("sha256")
            .update(file.buffer)
            .digest("hex"),

        columns,

        records,

        preview: records.slice(0, 10),

        dateRange: findDateRange(columns, records),

        totalRows: rows.length,

        validRows: records.length,

        invalidRows: errors.length,

        errors,

        valid: errors.length === 0
    };
}