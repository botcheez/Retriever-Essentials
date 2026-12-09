import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
    UploadCloud,
    FileSpreadsheet,
    CheckCircle,
    AlertCircle,
    X
} from "lucide-react";

import { get, upload } from "../../api";
import { useAuth } from "../../context/AuthContext";
import Modal from "../../components/Modal";

import "../../styles/Workspace.css";

const DATA_TYPES = [
    { value: "string", label: "Text" },
    { value: "number", label: "Number" },
    { value: "date", label: "Date" },
    { value: "boolean", label: "Boolean" }
];

// Show a stored date (saved as midnight UTC) without shifting it a day
function formatDate(value) {

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "an unknown date";
    }

    return date.toLocaleDateString(undefined, {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

function formatRange(start, end) {

    const from = formatDate(start);
    const to = formatDate(end);

    return from === to ? from : `${from} – ${to}`;
}

function UniversalUpload({ embedded = false }) {

    const {
        user,
        isSystemAdmin,
        hasPermission
    } = useAuth();

    const canUpload = hasPermission("data:upload");

    // ============================================
    // UPLOAD STATE
    // ============================================

    const [file, setFile] = useState(null);
    const [organizations, setOrganizations] = useState([]);

    const [organizationId, setOrganizationId] = useState(
        user?.organization?._id || ""
    );

    const [displayName, setDisplayName] = useState("");
    const [description, setDescription] = useState("");

    const [preview, setPreview] = useState(null);
    const [columns, setColumns] = useState([]);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Changing the key rebuilds the file picker, which clears it
    const [inputKey, setInputKey] = useState(0);
    const fileInputRef = useRef(null);

    // Earlier datasets whose dates overlap the selected file
    const [overlaps, setOverlaps] = useState([]);
    const [overlapRange, setOverlapRange] = useState(null);
    const [overlapModalOpen, setOverlapModalOpen] = useState(false);

    // ============================================
    // LOAD AVAILABLE ORGANIZATIONS
    // ============================================

    useEffect(() => {

        if (!isSystemAdmin) {
            return;
        }

        let cancelled = false;

        get("/organization")
            .then(result => {

                if (!cancelled) {

                    setOrganizations(
                        (result.organizations || [])
                            .filter(org => org.active)
                    );
                }
            })
            .catch(error => {

                if (!cancelled) {
                    setError(error.message);
                }
            });

        return () => {
            cancelled = true;
        };

    }, [isSystemAdmin]);

    // ============================================
    // FILE SELECTION
    // ============================================

    function handleFileChange(event) {

        const selected = event.target.files?.[0];

        setPreview(null);
        setColumns([]);
        setOverlaps([]);
        setOverlapRange(null);
        setError("");
        setSuccess("");
        setFile(null);

        if (!selected) {
            return;
        }

        if (!/\.(csv|xlsx)$/i.test(selected.name)) {

            setError("Please select a CSV or XLSX file");
            setInputKey(key => key + 1);

            return;
        }

        if (selected.size > 5 * 1024 * 1024) {

            setError("Files must not exceed 5 MB");
            setInputKey(key => key + 1);

            return;
        }

        setFile(selected);

        setDisplayName(
            selected.name.replace(/\.(csv|xlsx)$/i, "")
        );
    }

    // Clear the selected file and everything built from it
    function removeFile() {

        setFile(null);
        setPreview(null);
        setColumns([]);
        setOverlaps([]);
        setOverlapRange(null);
        setOverlapModalOpen(false);
        setDisplayName("");
        setDescription("");
        setError("");
        setSuccess("");
        setInputKey(key => key + 1);

        requestAnimationFrame(() => fileInputRef.current?.focus());
    }

    // ============================================
    // PREVIEW DATASET
    // ============================================

    async function handlePreview() {

        if (!file || !organizationId) {

            setError(
                "Select a file and organization first"
            );

            return;
        }

        setLoading(true);
        setError("");
        setSuccess("");
        setPreview(null);
        setOverlaps([]);
        setOverlapRange(null);

        try {

            const formData = new FormData();

            formData.append("file", file);
            formData.append("organizationId", organizationId);

            const result = await upload(
                "/datasets/preview",
                formData
            );

            setPreview(result);
            setColumns(result.columns || []);
            setOverlaps(result.overlaps || []);
            setOverlapRange(result.dateRange || null);

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    // Update a detected column's configuration
    function updateColumn(index, field, value) {

        setColumns(previous =>

            previous.map((column, currentIndex) =>

                currentIndex === index
                    ? { ...column, [field]: value }
                    : column
            )
        );
    }

    // ============================================
    // CONFIRM AND SAVE DATASET
    // ============================================

    async function handleUpload(confirmOverlap = false) {

        if (!file || !preview || !displayName.trim()) {

            setError("A dataset name and preview are required");

            return;
        }

        // Ask before importing dates that were already uploaded
        if (!confirmOverlap && overlaps.length > 0) {

            setOverlapModalOpen(true);

            return;
        }

        setOverlapModalOpen(false);
        setLoading(true);
        setError("");

        try {

            const formData = new FormData();

            formData.append("file", file);
            formData.append("organizationId", organizationId);
            formData.append("displayName", displayName);
            formData.append("description", description);

            formData.append(
                "columns",
                JSON.stringify(columns)
            );

            if (confirmOverlap) {
                formData.append("confirmOverlap", "true");
            }

            const result = await upload(
                "/datasets/upload",
                formData
            );

            setSuccess(
                `${result.recordsSaved} records uploaded successfully.`
            );

            window.dispatchEvent(
                new Event("workspace-action-completed")
            );

            setFile(null);
            setInputKey(key => key + 1);
            setPreview(null);
            setColumns([]);
            setOverlaps([]);
            setOverlapRange(null);
            setDisplayName("");
            setDescription("");

        }
        catch (error) {

            // The server found overlapping dates the preview did not show
            if (error.data?.code === "DATE_RANGE_OVERLAP") {

                setOverlaps(error.data.overlaps || []);
                setOverlapRange(error.data.dateRange || null);
                setOverlapModalOpen(true);

                return;
            }

            const firstError = error.data?.errors?.[0];

            setError(
                firstError
                    ? `${error.message}. Row ${firstError.row}: ${firstError.message}`
                    : error.message
            );

        }
        finally {

            setLoading(false);
        }
    }

    // ============================================
    // PAGE CONTENT
    // ============================================

    return (

        <div className="workspace-page">

        {!embedded && (
            <header className="workspace-header">

                <div>
                    <span className="workspace-eyebrow">
                        DATA MANAGEMENT
                    </span>

                    <h1>Upload Dataset</h1>

                    <p>
                        Import organization-specific data from
                        CSV and Excel spreadsheets.
                    </p>
                </div>

                <Link
                    className="workspace-button secondary"
                    to="/dashboard/uploads"
                >
                    Standard Uploads
                </Link>

            </header>
        )}
            {!canUpload && (
                <div className="workspace-panel">
                    You do not have permission to upload datasets.
                </div>
            )}

            {error && (
                <div className="workspace-alert error" role="alert">
                    <AlertCircle size={18} />
                    {error}
                </div>
            )}

            {success && (
                <div className="workspace-alert success" role="status">
                    <CheckCircle size={18} />
                    {success}
                </div>
            )}

            {canUpload && (

                <>

                    {/* Step 1: Select the spreadsheet */}
                    <section className="workspace-panel">

                        <h2>1. Select your file</h2>

                        {isSystemAdmin && (

                            <label className="workspace-field">

                                Organization

                                <select
                                    value={organizationId}
                                    disabled={loading}
                                    onChange={event => {
                                        setOrganizationId(event.target.value);
                                        setPreview(null);
                                        setColumns([]);
                                    }}
                                >

                                    <option value="">
                                        Select organization
                                    </option>

                                    {organizations.map(org => (

                                        <option
                                            key={org._id}
                                            value={org._id}
                                        >
                                            {org.displayName || org.name}
                                        </option>
                                    ))}

                                </select>

                            </label>
                        )}

                        <label className="workspace-upload-zone">

                            <UploadCloud size={38} />

                            <strong>
                                Choose a spreadsheet
                            </strong>

                            <span>
                                CSV or XLSX · Maximum 5 MB
                            </span>

                            <input
                                key={inputKey}
                                ref={fileInputRef}
                                type="file"
                                accept=".csv,.xlsx"
                                disabled={loading}
                                onChange={handleFileChange}
                            />

                        </label>

                        {file && (

                            <div className="workspace-file">

                                <FileSpreadsheet size={22} />

                                <div>
                                    <strong>{file.name}</strong>

                                    <p>
                                        {(file.size / 1024).toFixed(1)} KB
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    className="workspace-file-remove"
                                    onClick={removeFile}
                                    disabled={loading}
                                    aria-label={`Remove ${file.name}`}
                                    title="Remove file"
                                >
                                    <X size={18} />
                                </button>

                            </div>
                        )}

                        <button
                            className="workspace-button"
                            onClick={handlePreview}
                            disabled={!file || loading}
                        >
                            {loading ? "Processing..." : "Preview Dataset"}
                        </button>

                    </section>

                    {preview && (

                        <>

                            {/* Step 2: Confirm detected columns */}
                            <section className="workspace-panel">

                                <h2>2. Configure dataset</h2>

                                <p>
                                    Review the automatically detected
                                    data types before importing.
                                </p>

                                {preview.duplicate && (

                                    <div className="workspace-alert error">
                                        This file has already been uploaded.
                                    </div>
                                )}

                                {!preview.duplicate && overlaps.length > 0 && (

                                    <div className="workspace-alert warning">
                                        <AlertCircle size={18} />
                                        <span>
                                            {overlapRange
                                                ? `This file covers ${formatRange(overlapRange.start, overlapRange.end)}, which overlaps `
                                                : "This file overlaps "}
                                            {overlaps.length === 1
                                                ? "an earlier upload"
                                                : `${overlaps.length} earlier uploads`}
                                            . You'll be asked to confirm before importing.
                                        </span>
                                    </div>
                                )}

                                <div className="workspace-form-grid">

                                    <label className="workspace-field">

                                        Dataset name

                                        <input
                                            value={displayName}
                                            maxLength={150}
                                            disabled={loading}
                                            onChange={event =>
                                                setDisplayName(event.target.value)
                                            }
                                        />

                                    </label>

                                    <label className="workspace-field">

                                        Description

                                        <textarea
                                            value={description}
                                            maxLength={1000}
                                            disabled={loading}
                                            onChange={event =>
                                                setDescription(event.target.value)
                                            }
                                        />

                                    </label>

                                </div>

                                <div className="workspace-stats">

                                    <div>
                                        <span>Rows detected</span>
                                        <strong>{preview.totalRows}</strong>
                                    </div>

                                    <div>
                                        <span>Columns detected</span>
                                        <strong>{columns.length}</strong>
                                    </div>

                                    <div>
                                        <span>Initial validation errors</span>
                                        <strong>{preview.invalidRows}</strong>
                                    </div>

                                </div>

                                <div className="workspace-table-wrapper">

                                    <table className="workspace-table">

                                        <thead>
                                            <tr>
                                                <th>Column</th>
                                                <th>Data type</th>
                                                <th>Required</th>
                                            </tr>
                                        </thead>

                                        <tbody>

                                            {columns.map((column, index) => (

                                                <tr key={column.key}>

                                                    <td>{column.label}</td>

                                                    <td>

                                                        <select
                                                            aria-label={`Type of ${column.label}`}
                                                            value={column.dataType}
                                                            disabled={loading}
                                                            onChange={event =>
                                                                updateColumn(
                                                                    index,
                                                                    "dataType",
                                                                    event.target.value
                                                                )
                                                            }
                                                        >

                                                            {DATA_TYPES.map(type => (

                                                                <option
                                                                    key={type.value}
                                                                    value={type.value}
                                                                >
                                                                    {type.label}
                                                                </option>
                                                            ))}

                                                        </select>

                                                    </td>

                                                    <td>

                                                        <input
                                                            type="checkbox"
                                                            aria-label={`Require ${column.label}`}
                                                            checked={column.required}
                                                            disabled={loading}
                                                            onChange={event =>
                                                                updateColumn(
                                                                    index,
                                                                    "required",
                                                                    event.target.checked
                                                                )
                                                            }
                                                        />

                                                    </td>

                                                </tr>
                                            ))}

                                        </tbody>

                                    </table>

                                </div>

                            </section>

                            {/* Step 3: Preview the original detected data */}
                            <section className="workspace-panel">

                                <h2>3. Review and import</h2>

                                <p>
                                    Preview of the first valid records.
                                    All rows will be revalidated using
                                    your confirmed column settings.
                                </p>

                                <div className="workspace-table-wrapper">

                                    <table className="workspace-table">

                                        <thead>

                                            <tr>

                                                {columns.map(column => (

                                                    <th key={column.key}>
                                                        {column.label}
                                                    </th>
                                                ))}

                                            </tr>

                                        </thead>

                                        <tbody>

                                            {preview.preview.map((record, index) => (

                                                <tr key={index}>

                                                    {columns.map(column => (

                                                        <td key={column.key}>
                                                            {record[column.key] == null
                                                                ? "—"
                                                                : String(record[column.key])}
                                                        </td>
                                                    ))}

                                                </tr>
                                            ))}

                                        </tbody>

                                    </table>

                                </div>

                                <button
                                    className="workspace-button"
                                    onClick={() => handleUpload()}
                                    disabled={
                                        loading ||
                                        preview.duplicate ||
                                        !displayName.trim()
                                    }
                                >
                                    {loading
                                        ? "Importing..."
                                        : "Confirm and Import Dataset"}
                                </button>

                            </section>

                        </>
                    )}

                </>
            )}

            <Modal
                open={overlapModalOpen}
                title="Dates already uploaded"
                onClose={() => setOverlapModalOpen(false)}
            >
                <div className="overlap-dialog">

                    <p>
                        {overlapRange
                            ? <>This file covers <strong>{formatRange(overlapRange.start, overlapRange.end)}</strong>. </>
                            : null}
                        You already uploaded data for these dates:
                    </p>

                    <ul className="overlap-list">
                        {overlaps.map(item => (
                            <li key={item._id}>
                                <strong>{item.displayName || item.fileName}</strong>
                                <span>{formatRange(item.dateRangeStart, item.dateRangeEnd)}</span>
                            </li>
                        ))}
                    </ul>

                    <p>
                        Importing it again may count the same records twice.
                        Upload anyway?
                    </p>

                    <div className="modal-actions">
                        <button
                            type="button"
                            className="workspace-button secondary"
                            onClick={() => setOverlapModalOpen(false)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="workspace-button"
                            disabled={loading}
                            onClick={() => handleUpload(true)}
                        >
                            Upload anyway
                        </button>
                    </div>

                </div>
            </Modal>

        </div>
    );
}

export default UniversalUpload;