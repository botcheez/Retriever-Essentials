import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";

import {
    Database,
    Search,
    Trash2,
    Download,
    Pencil
} from "lucide-react";

import { get, patch, remove } from "../../api";
import { useAuth } from "../../context/AuthContext";

import "../../styles/Workspace.css";

function Datasets() {

    const { hasPermission } = useAuth();

    const canEdit = hasPermission("data:edit");
    const canDelete = hasPermission("data:delete");
    const canExport = hasPermission("data:export");

    const [datasets, setDatasets] = useState([]);
    const [selected, setSelected] = useState(null);
    const [records, setRecords] = useState([]);

    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [pages, setPages] = useState(1);

    const [editingRecord, setEditingRecord] = useState(null);
    const [values, setValues] = useState({});

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // ============================================
    // LOAD DATASETS
    // ============================================

    const loadDatasets = useCallback(async () => {

        try {

            const result = await get("/datasets");

            setDatasets(result.datasets || []);

        }
        catch (error) {

            setError(error.message);
        }

    }, []);

    useEffect(() => {

        loadDatasets();

    }, [loadDatasets]);

    // ============================================
    // LOAD DATASET RECORDS
    // ============================================

    useEffect(() => {

        if (!selected) {
            return;
        }

        let cancelled = false;

        setLoading(true);
        setRecords([]);

        get(`/datasets/${selected._id}/records?page=${page}&limit=50`)

            .then(result => {

                if (!cancelled) {

                    setRecords(result.records || []);
                    setPages(result.pages || 1);
                }
            })

            .catch(error => {

                if (!cancelled) {
                    setError(error.message);
                }
            })

            .finally(() => {

                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };

    }, [selected, page]);

    function selectDataset(dataset) {

        setSelected(dataset);
        setPage(1);
        setEditingRecord(null);
        setError("");
        setSuccess("");
    }

    // ============================================
    // UPDATE DATASET
    // ============================================

    async function renameDataset(dataset) {

        const name = window.prompt(
            "Enter a new dataset name:",
            dataset.displayName || dataset.fileName
        );

        if (!name?.trim()) {
            return;
        }

        try {

            const result = await patch(
                `/datasets/${dataset._id}`,
                { displayName: name.trim() }
            );

            if (selected?._id === dataset._id) {
                setSelected(result.dataset);
            }

            setSuccess("Dataset renamed successfully");

            await loadDatasets();

        }
        catch (error) {

            setError(error.message);
        }
    }

    // ============================================
    // DELETE DATASET
    // ============================================

    async function deleteDataset(dataset) {

        const confirmed = window.confirm(
            `Delete "${dataset.displayName || dataset.fileName}"? Its records and associated visualizations will also be deleted.`
        );

        if (!confirmed) {
            return;
        }

        try {

            await remove(`/datasets/${dataset._id}`);

            if (selected?._id === dataset._id) {

                setSelected(null);
                setRecords([]);
            }

            setSuccess("Dataset deleted successfully");

            await loadDatasets();

        }
        catch (error) {

            setError(error.message);
        }
    }

    // ============================================
    // EDIT INDIVIDUAL RECORDS
    // ============================================

    function startEditing(record) {

        setEditingRecord(record._id);

        setValues(
            Object.fromEntries(
                selected.columns.map(column => [

                    column.key,

                    column.dataType === "date"
                        ? String(record.values?.[column.key] || "").slice(0, 10)
                        : record.values?.[column.key] ?? ""
                ])
            )
        );
    }

    async function saveRecord() {

        try {

            const result = await patch(
                `/datasets/${selected._id}/records/${editingRecord}`,
                { values }
            );

            setRecords(previous => previous.map(record =>

                record._id === editingRecord
                    ? result.record
                    : record
            ));

            setEditingRecord(null);

            setSuccess("Record updated successfully");

        }
        catch (error) {

            setError(error.message);
        }
    }

    // ============================================
    // EXPORT DATASET AS CSV
    // ============================================

    function escapeCSV(value) {

        let text = value == null ? "" : String(value);

        // Prevent spreadsheet formula injection
        if (
            typeof value === "string" &&
            /^[\s]*[=+\-@]/.test(text)
        ) {
            text = "'" + text;
        }

        return `"${text.replace(/"/g, '""')}"`;
    }

    async function exportDataset(dataset) {

        try {

            setLoading(true);

            const allRecords = [];

            let currentPage = 1;
            let totalPages = 1;

            do {

                const result = await get(
                    `/datasets/${dataset._id}/records?page=${currentPage}&limit=200`
                );

                allRecords.push(...result.records);

                totalPages = result.pages || 1;
                currentPage++;

            } while (currentPage <= totalPages);

            const rows = [

                dataset.columns
                    .map(column => escapeCSV(column.label))
                    .join(","),

                ...allRecords.map(record =>

                    dataset.columns.map(column => {

                        const value = record.values?.[column.key];

                        // Export dates as YYYY-MM-DD so they import back as dates
                        return escapeCSV(
                            column.dataType === "date" &&
                            typeof value === "string"
                                ? value.slice(0, 10)
                                : value
                        );

                    }).join(",")
                )
            ];

            const blob = new Blob(
                [rows.join("\r\n")],
                { type: "text/csv;charset=utf-8;" }
            );

            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = url;

            link.download =
                `${dataset.displayName || "dataset"}.csv`;

            link.click();

            setTimeout(() => URL.revokeObjectURL(url), 1000);

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    const filteredDatasets = datasets.filter(dataset =>

        [
            dataset.displayName,
            dataset.fileName,
            dataset.organization?.name,
            dataset.organization?.displayName
        ].some(value =>

            String(value || "")
                .toLowerCase()
                .includes(search.toLowerCase())
        )
    );

    // ============================================
    // PAGE CONTENT
    // ============================================

    return (

        <div className="workspace-page">

            <header className="workspace-header">

                <div>
                    <span className="workspace-eyebrow">
                        DATA MANAGEMENT
                    </span>

                    <h1>Datasets</h1>

                    <p>
                        Browse and manage your organization's data.
                    </p>
                </div>

                {hasPermission("data:upload") && (
                    <Link
                        className="workspace-button"
                        to="/dashboard/upload-dataset"
                    >
                        Upload Dataset
                    </Link>
                )}

            </header>

            {error && (
                <div className="workspace-alert error">
                    {error}
                </div>
            )}

            {success && (
                <div className="workspace-alert success">
                    {success}
                </div>
            )}

            <div className="workspace-stats">

                <div>
                    <span>Total datasets</span>
                    <strong>{datasets.length}</strong>
                </div>

                <div>
                    <span>Custom datasets</span>
                    <strong>
                        {datasets.filter(
                            dataset => dataset.schemaType === "custom"
                        ).length}
                    </strong>
                </div>

                <div>
                    <span>Total records uploaded</span>
                    <strong>
                        {datasets.reduce(
                            (sum, dataset) =>
                                sum + (dataset.recordsUploaded || 0),
                            0
                        ).toLocaleString()}
                    </strong>
                </div>

            </div>

            <section className="workspace-panel">

                <label className="workspace-field">

                    <span>
                        <Search size={15} /> Search datasets
                    </span>

                    <input
                        placeholder="Search by dataset or organization..."
                        value={search}
                        onChange={event =>
                            setSearch(event.target.value)
                        }
                    />

                </label>

                <div className="workspace-table-wrapper">

                    <table className="workspace-table">

                        <thead>
                            <tr>
                                <th>Dataset</th>
                                <th>Organization</th>
                                <th>Type</th>
                                <th>Records</th>
                                <th>Uploaded</th>
                                <th>Actions</th>
                            </tr>
                        </thead>

                        <tbody>

                            {filteredDatasets.map(dataset => (

                                <tr key={dataset._id}>

                                    <td>

                                        <button
                                            className="workspace-text-button"
                                            onClick={() =>
                                                selectDataset(dataset)
                                            }
                                        >
                                            <Database size={15} />
                                            {dataset.displayName || dataset.fileName}
                                        </button>

                                    </td>

                                    <td>
                                        {dataset.organization?.displayName ||
                                         dataset.organization?.name}
                                    </td>

                                    <td>
                                        {dataset.schemaType === "custom"
                                            ? "Custom"
                                            : "Standard"}
                                    </td>

                                    <td>{dataset.recordsUploaded}</td>

                                    <td>
                                        {new Date(
                                            dataset.createdAt
                                        ).toLocaleDateString()}
                                    </td>

                                    <td>

                                        <div className="workspace-actions">

                                            {canEdit && (
                                                <button
                                                    className="workspace-icon-button"
                                                    title="Rename dataset"
                                                    onClick={() =>
                                                        renameDataset(dataset)
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                </button>
                                            )}

                                            {canExport &&
                                             dataset.schemaType === "custom" &&
                                             dataset.linkedRecords && (

                                                <button
                                                    className="workspace-icon-button"
                                                    title="Export CSV"
                                                    disabled={loading}
                                                    onClick={() =>
                                                        exportDataset(dataset)
                                                    }
                                                >
                                                    <Download size={16} />
                                                </button>
                                            )}

                                            {canDelete && dataset.linkedRecords && (

                                                <button
                                                    className="workspace-icon-button danger"
                                                    title="Delete dataset"
                                                    onClick={() =>
                                                        deleteDataset(dataset)
                                                    }
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}

                                        </div>

                                    </td>

                                </tr>
                            ))}

                        </tbody>

                    </table>

                </div>

                {!filteredDatasets.length && (
                    <div className="workspace-empty">
                        No datasets found.
                    </div>
                )}

            </section>

            {selected && (

                <section className="workspace-panel">

                    <div className="workspace-header">

                        <div>

                            <h2>
                                {selected.displayName || selected.fileName}
                            </h2>

                            <p>{selected.description}</p>

                        </div>

                        <button
                            className="workspace-button secondary"
                            onClick={() => setSelected(null)}
                        >
                            Close
                        </button>

                    </div>

                    {!selected.linkedRecords ? (

                        <p>
                            This historical upload uses the original
                            data structure. View its data through
                            the standard Visuals page.
                        </p>

                    ) : (

                        <>

                            {loading && <p>Loading records...</p>}

                            <div className="workspace-table-wrapper">

                                <table className="workspace-table">

                                    <thead>

                                        <tr>

                                            {selected.columns.map(column => (
                                                <th key={column.key}>
                                                    {column.label}
                                                </th>
                                            ))}

                                            {canEdit && <th>Actions</th>}

                                        </tr>

                                    </thead>

                                    <tbody>

                                        {records.map(record => (

                                            <tr key={record._id}>

                                                {selected.columns.map(column => (

                                                    <td key={column.key}>

                                                        {editingRecord === record._id ? (

                                                            <input
                                                                type={
                                                                    column.dataType === "date"
                                                                        ? "date"
                                                                        : "text"
                                                                }
                                                                value={String(
                                                                    values[column.key] ?? ""
                                                                )}
                                                                onChange={event =>

                                                                    setValues(previous => ({
                                                                        ...previous,
                                                                        [column.key]: event.target.value
                                                                    }))
                                                                }
                                                            />

                                                        ) : (

                                                            record.values?.[column.key] == null
                                                                ? "—"
                                                                : column.dataType === "date"
                                                                    ? String(record.values[column.key]).slice(0, 10)
                                                                    : String(record.values[column.key])
                                                        )}

                                                    </td>

                                                ))}

                                                {canEdit && (

                                                    <td>

                                                        {editingRecord === record._id ? (

                                                            <div className="workspace-actions">

                                                                <button
                                                                    onClick={saveRecord}
                                                                >
                                                                    Save
                                                                </button>

                                                                <button
                                                                    onClick={() =>
                                                                        setEditingRecord(null)
                                                                    }
                                                                >
                                                                    Cancel
                                                                </button>

                                                            </div>

                                                        ) : (

                                                            <button
                                                                className="workspace-icon-button"
                                                                onClick={() =>
                                                                    startEditing(record)
                                                                }
                                                            >
                                                                <Pencil size={16} />
                                                            </button>
                                                        )}

                                                    </td>
                                                )}

                                            </tr>
                                        ))}

                                    </tbody>

                                </table>

                            </div>

                            <div className="workspace-pagination">

                                <button
                                    className="workspace-button secondary"
                                    disabled={page <= 1 || loading}
                                    onClick={() => setPage(page - 1)}
                                >
                                    Previous
                                </button>

                                <span>Page {page} of {pages}</span>

                                <button
                                    className="workspace-button secondary"
                                    disabled={page >= pages || loading}
                                    onClick={() => setPage(page + 1)}
                                >
                                    Next
                                </button>

                            </div>

                        </>
                    )}

                </section>
            )}

        </div>
    );
}

export default Datasets;