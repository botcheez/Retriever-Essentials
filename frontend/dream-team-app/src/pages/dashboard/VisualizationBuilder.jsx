import { useEffect, useState, useRef, useCallback } from "react";
import { Link } from "react-router-dom";

import {
    BarChart3,
    Save,
    Pin,
    Trash2,
    Download,
    Pencil
} from "lucide-react";

import { toPng } from "html-to-image";

import { get, post, patch, remove } from "../../api";
import { useAuth } from "../../context/AuthContext";

import UniversalChart from "../../components/UniversalChart";

import "../../styles/Workspace.css";

const INITIAL_CONFIG = {
    title: "",
    description: "",
    chartType: "bar",
    xAxis: "",
    yAxis: "",
    aggregation: "count",
    color: "#fdb515",
    xAxisLabel: "",
    yAxisLabel: "",
    showLegend: true,
    showGrid: true,
    pinned: false
};

const CHART_TYPES = [
    ["bar", "Bar Chart"],
    ["line", "Line Chart"],
    ["area", "Area Chart"],
    ["pie", "Pie Chart"],
    ["donut", "Donut Chart"],
    ["scatter", "Scatter Plot"],
    ["histogram", "Histogram"]
];

function VisualizationBuilder({ embedded = false }) {

    const { hasPermission } = useAuth();

    const canCreate = hasPermission("visualization:create");
    const canEdit = hasPermission("visualization:edit");
    const canDelete = hasPermission("visualization:delete");

    const chartRef = useRef(null);

    const [datasets, setDatasets] = useState([]);
    const [saved, setSaved] = useState([]);

    const [datasetId, setDatasetId] = useState("");
    const [dataset, setDataset] = useState(null);
    const [records, setRecords] = useState([]);

    const [config, setConfig] = useState(INITIAL_CONFIG);
    const [editingId, setEditingId] = useState(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [builderTab, setBuilderTab] = useState("saved");

    // ============================================
    // INITIAL DATA
    // ============================================

    const loadSaved = useCallback(async () => {

        try {

            const result = await get("/visualizations");

            setSaved(result.visualizations || []);

        }
        catch (error) {

            setError(error.message);
        }

    }, []);

    useEffect(() => {

        get("/datasets")

            .then(result => {

                setDatasets(
                    (result.datasets || []).filter(dataset =>

                        dataset.schemaType === "custom" &&
                        dataset.linkedRecords
                    )
                );
            })

            .catch(error => setError(error.message));

        loadSaved();

    }, [loadSaved]);

    // ============================================
    // LOAD SELECTED DATASET
    // ============================================

    useEffect(() => {

        if (!datasetId) {

            setDataset(null);
            setRecords([]);

            return;
        }

        let cancelled = false;

        setLoading(true);
        setDataset(null);
        setRecords([]);

        get(`/visualizations/dataset/${datasetId}`)

            .then(result => {

                if (!cancelled) {

                    setDataset(result.dataset);
                    setRecords(result.records || []);

                    setConfig(previous => {

                        const columns = result.dataset.columns;

                        const numericColumn = columns.find(
                            column => column.dataType === "number"
                        );

                        return {
                            ...previous,

                            xAxis: columns.some(
                                column => column.key === previous.xAxis
                            )
                                ? previous.xAxis
                                : columns[0]?.key || "",

                            yAxis: columns.some(
                                column => column.key === previous.yAxis
                            )
                                ? previous.yAxis
                                : numericColumn?.key || ""
                        };
                    });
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

    }, [datasetId]);

    const columns = dataset?.columns || [];

    const numericColumns = columns.filter(
        column => column.dataType === "number"
    );

    function updateConfig(field, value) {

        setConfig(previous => ({
            ...previous,
            [field]: value
        }));
    }

    function selectDataset(id) {

        setEditingId(null);
        setConfig(INITIAL_CONFIG);
        setDatasetId(id);
        setError("");
        setSuccess("");
    }

    // ============================================
    // SAVE VISUALIZATION
    // ============================================

    async function saveVisualization() {

        if (!datasetId || !config.title.trim()) {

            setError("Select a dataset and enter a chart title");

            return;
        }

        setError("");
        setSuccess("");

        try {

            setLoading(true);

            const payload = {
                ...config,
                dataset: datasetId
            };

            if (editingId) {

                await patch(
                    `/visualizations/${editingId}`,
                    payload
                );

            }
            else {

                const result = await post(
                    "/visualizations",
                    payload
                );

                setEditingId(result.visualization._id);
            }

            setSuccess("Visualization saved successfully");

            await loadSaved();

            if (!editingId) {

                window.dispatchEvent(
                    new Event("workspace-action-completed")
                );
            }

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    // ============================================
    // OPEN SAVED VISUALIZATION
    // ============================================

    function openVisualization(visual) {

        setEditingId(visual._id);
        setBuilderTab("create");

        setDatasetId(
            visual.dataset?._id || visual.dataset || ""
        );

        const nextConfig = { ...INITIAL_CONFIG };

        Object.keys(INITIAL_CONFIG).forEach(key => {

            if (visual[key] !== undefined) {

                nextConfig[key] = visual[key];
            }
        });

        setConfig(nextConfig);

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    // ============================================
    // PIN AND DELETE SAVED VISUALIZATIONS
    // ============================================

    async function togglePin(visual) {

        try {

            await patch(
                `/visualizations/${visual._id}`,
                { pinned: !visual.pinned }
            );

            if (editingId === visual._id) {

                updateConfig("pinned", !visual.pinned);
            }

            await loadSaved();

        }
        catch (error) {

            setError(error.message);
        }
    }

    async function deleteVisualization(visual) {

        if (!window.confirm(`Delete "${visual.title}"?`)) {
            return;
        }

        try {

            await remove(`/visualizations/${visual._id}`);

            if (editingId === visual._id) {

                setEditingId(null);
                setConfig(INITIAL_CONFIG);
            }

            await loadSaved();

        }
        catch (error) {

            setError(error.message);
        }
    }

    // ============================================
    // EXPORT CHART IMAGE
    // ============================================

    async function exportChart() {

        if (!chartRef.current) {
            return;
        }

        try {

            const image = await toPng(
                chartRef.current,
                {
                    backgroundColor: "#ffffff",
                    pixelRatio: 2
                }
            );

            const link = document.createElement("a");

            link.download =
                `${config.title || "visualization"}.png`;

            link.href = image;

            link.click();

        }
        catch (error) {

            setError("Unable to export visualization");
        }
    }

    const requiresNumericX = [
        "histogram",
        "scatter"
    ].includes(config.chartType);

    const requiresY =
        config.chartType === "scatter" ||
        (
            config.chartType !== "histogram" &&
            config.aggregation !== "count"
        );

    const validAxes =
        columns.some(column =>
            column.key === config.xAxis &&
            (!requiresNumericX || column.dataType === "number")
        ) &&
        (
            !requiresY ||
            numericColumns.some(
                column => column.key === config.yAxis
            )
        );

    // ============================================
    // PAGE CONTENT
    // ============================================

    return (

        <div className="workspace-page">
            {!embedded && (
            <header className="workspace-header">

                <div>

                    <span className="workspace-eyebrow">
                        DATA ANALYTICS
                    </span>

                    <h1>Visualization Builder</h1>

                    <p>
                        Create custom charts from any organization's
                        uploaded datasets.
                    </p>

                </div>

                <Link
                    className="workspace-button secondary"
                    to="/dashboard/visuals"
                >
                    Standard Visuals
                </Link>

            </header>
            )}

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

            <div className="workspace-tabs secondary-tabs">

                <button
                    className={builderTab === "saved" ? "active" : ""}
                    onClick={() => setBuilderTab("saved")}
                >
                    Saved Visualizations ({saved.length})
                </button>

                <button
                    className={builderTab === "create" ? "active" : ""}
                    onClick={() => setBuilderTab("create")}
                >
                    Chart Builder
                </button>

            </div>

        {builderTab === "create" && (
            <div className="workspace-builder-grid">

                {/* Visualization configuration */}

                <section className="workspace-panel">

                    <h2>Chart Configuration</h2>

                    <label className="workspace-field">

                        Dataset

                        <select
                            value={datasetId}
                            disabled={loading}
                            onChange={event =>
                                selectDataset(event.target.value)
                            }
                        >

                            <option value="">
                                Select a dataset
                            </option>

                            {datasets.map(dataset => (

                                <option
                                    key={dataset._id}
                                    value={dataset._id}
                                >
                                    {dataset.displayName || dataset.fileName}
                                    {" — "}
                                    {dataset.organization?.displayName ||
                                     dataset.organization?.name}
                                </option>

                            ))}

                        </select>

                    </label>

                    <label className="workspace-field">

                        Chart title

                        <input
                            value={config.title}
                            maxLength={150}
                            placeholder="Enter chart title"
                            onChange={event =>
                                updateConfig("title", event.target.value)
                            }
                        />

                    </label>

                    <label className="workspace-field">

                        Chart type

                        <select
                            value={config.chartType}
                            onChange={event =>
                                updateConfig("chartType", event.target.value)
                            }
                        >

                            {CHART_TYPES.map(([value, label]) => (

                                <option key={value} value={value}>
                                    {label}
                                </option>

                            ))}

                        </select>

                    </label>

                    <label className="workspace-field">

                        X-axis / Category

                        <select
                            value={config.xAxis}
                            onChange={event =>
                                updateConfig("xAxis", event.target.value)
                            }
                        >

                            <option value="">Select column</option>

                            {(requiresNumericX
                                ? numericColumns
                                : columns
                            ).map(column => (

                                <option
                                    key={column.key}
                                    value={column.key}
                                >
                                    {column.label}
                                </option>

                            ))}

                        </select>

                    </label>

                    {!["scatter", "histogram"].includes(config.chartType) && (

                        <label className="workspace-field">

                            Aggregation

                            <select
                                value={config.aggregation}
                                onChange={event =>
                                    updateConfig("aggregation", event.target.value)
                                }
                            >

                                <option value="count">
                                    Count records
                                </option>

                                <option value="sum">
                                    Sum values
                                </option>

                                <option value="average">
                                    Average values
                                </option>

                            </select>

                        </label>
                    )}

                    {requiresY && (

                        <label className="workspace-field">

                            Y-axis / Value

                            <select
                                value={config.yAxis}
                                onChange={event =>
                                    updateConfig("yAxis", event.target.value)
                                }
                            >

                                <option value="">
                                    Select numeric column
                                </option>

                                {numericColumns.map(column => (

                                    <option
                                        key={column.key}
                                        value={column.key}
                                    >
                                        {column.label}
                                    </option>

                                ))}

                            </select>

                        </label>
                    )}

                    <label className="workspace-field">

                        Chart color

                        <input
                            type="color"
                            value={config.color}
                            onChange={event =>
                                updateConfig("color", event.target.value)
                            }
                        />

                    </label>

                    <label className="workspace-field">

                        X-axis label

                        <input
                            value={config.xAxisLabel}
                            onChange={event =>
                                updateConfig("xAxisLabel", event.target.value)
                            }
                        />

                    </label>

                    <label className="workspace-field">

                        Y-axis label

                        <input
                            value={config.yAxisLabel}
                            onChange={event =>
                                updateConfig("yAxisLabel", event.target.value)
                            }
                        />

                    </label>

                    <div className="workspace-checkboxes">

                        {[
                            ["showLegend", "Show legend"],
                            ["showGrid", "Show grid"],
                            ["pinned", "Pin to dashboard"]
                        ].map(([field, label]) => (

                            <label key={field}>

                                <input
                                    type="checkbox"
                                    checked={config[field]}
                                    onChange={event =>
                                        updateConfig(field, event.target.checked)
                                    }
                                />

                                {label}

                            </label>

                        ))}

                    </div>

                    {(editingId ? canEdit : canCreate) && (

                        <button
                            className="workspace-button"
                            disabled={
                                loading ||
                                !dataset ||
                                !validAxes ||
                                !config.title.trim()
                            }
                            onClick={saveVisualization}
                        >
                            <Save size={17} />

                            {editingId
                                ? "Update Visualization"
                                : "Save Visualization"}
                        </button>

                    )}

                    {editingId && (

                        <button
                            className="workspace-button secondary"
                            onClick={() => selectDataset(datasetId)}
                        >
                            Create New
                        </button>
                    )}

                </section>

                {/* Live visualization preview */}

                <section className="workspace-panel">

                    <div className="workspace-header">

                        <h2>Live Preview</h2>

                        <button
                            className="workspace-button secondary"
                            disabled={!dataset || !validAxes}
                            onClick={exportChart}
                        >
                            <Download size={16} />
                            Export PNG
                        </button>

                    </div>

                    <div
                        ref={chartRef}
                        className="workspace-chart-preview"
                    >

                        <h2>
                            {config.title || "Untitled Visualization"}
                        </h2>

                        {loading ? (

                            <div className="workspace-empty">
                                Loading dataset...
                            </div>

                        ) : dataset && validAxes ? (

                            <UniversalChart
                                records={records}
                                config={config}
                                height={400}
                            />

                        ) : (

                            <div className="workspace-empty">

                                <BarChart3 size={48} />

                                <p>
                                    Select a dataset and compatible
                                    chart variables to begin.
                                </p>

                            </div>

                        )}

                    </div>

                    {dataset && (
                        <p>
                            {records.length.toLocaleString()} source records
                        </p>
                    )}

                </section>

            </div>
        )}

            {/* Saved visualization library */}
        {builderTab === "saved" && (
            <section className="workspace-panel">

                <h2>Saved Visualizations</h2>

                <div className="workspace-visual-grid">

                    {saved.map(visual => (

                        <article
                            className="workspace-visual-card"
                            key={visual._id}
                        >

                            <BarChart3 size={28} color="#b8860b" />

                            <h3>{visual.title}</h3>

                            <p>
                                {visual.dataset?.displayName ||
                                 visual.dataset?.fileName ||
                                 "Dataset"}
                            </p>

                            <p>
                                {visual.chartType.toUpperCase()}
                                {" · "}
                                {visual.aggregation}
                            </p>

                            {visual.pinned && (
                                <span className="workspace-pinned">
                                    Pinned to dashboard
                                </span>
                            )}

                            <div className="workspace-actions">

                                <button
                                    className="workspace-icon-button"
                                    title="Open visualization"
                                    onClick={() =>
                                        openVisualization(visual)
                                    }
                                >
                                    <Pencil size={16} />
                                </button>

                                {canEdit && (

                                    <button
                                        className="workspace-icon-button"
                                        title="Pin or unpin"
                                        onClick={() => togglePin(visual)}
                                    >
                                        <Pin size={16} />
                                    </button>
                                )}

                                {canDelete && (

                                    <button
                                        className="workspace-icon-button danger"
                                        title="Delete visualization"
                                        onClick={() =>
                                            deleteVisualization(visual)
                                        }
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}

                            </div>

                        </article>

                    ))}

                </div>

                {!saved.length && (

                    <div className="workspace-empty">
                        No saved visualizations yet.
                    </div>

                )}

            </section>
        )}

        </div>
    );
}

export default VisualizationBuilder;