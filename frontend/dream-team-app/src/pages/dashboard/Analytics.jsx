import { useEffect, useState } from "react";

import {
    ResponsiveContainer,
    BarChart,
    Bar,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend
} from "recharts";

import { get } from "../../api";
import "../../styles/Workspace.css";

function Analytics() {

    const [analytics, setAnalytics] = useState(null);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [metric, setMetric] = useState("records");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const metrics = {
        records: "Data Records",
        uploads: "Datasets",
        members: "Active Memberships",
        visualizations: "Visualizations",
        stories: "Published Stories"
    };

    async function loadAnalytics(start = "", end = "") {

        try {

            setLoading(true);
            setError("");

            const params = new URLSearchParams();

            if (start) params.set("startDate", start);
            if (end) params.set("endDate", end);

            const result = await get(
                `/analytics?${params.toString()}`
            );

            setAnalytics(result);

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    useEffect(() => {

        loadAnalytics();

    }, []);

    return (

        <div className="workspace-page">

            <header className="workspace-header">

                <div>

                    <span className="workspace-eyebrow">
                        SYSTEM-WIDE ANALYTICS
                    </span>

                    <h1>Organization Analytics</h1>

                    <p>
                        Compare data contributions and engagement
                        across organizations.
                    </p>

                </div>

            </header>

            {/* ANALYTICS FILTERS */}

            <section className="workspace-panel">

                <div className="workspace-form-grid">

                    <label className="workspace-field">

                        Start Date

                        <input
                            type="date"
                            value={startDate}
                            onChange={e => setStartDate(e.target.value)}
                        />

                    </label>

                    <label className="workspace-field">

                        End Date

                        <input
                            type="date"
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                        />

                    </label>

                    <label className="workspace-field">

                        Comparison Metric

                        <select
                            value={metric}
                            onChange={e => setMetric(e.target.value)}
                        >

                            {Object.entries(metrics).map(([key, label]) => (

                                <option key={key} value={key}>
                                    {label}
                                </option>

                            ))}

                        </select>

                    </label>

                </div>

                <div className="workspace-actions">

                    <button
                        className="workspace-button"
                        onClick={() => loadAnalytics(startDate, endDate)}
                        disabled={loading}
                    >
                        Apply Filters
                    </button>

                    <button
                        className="workspace-button secondary"
                        onClick={() => {

                            setStartDate("");
                            setEndDate("");
                            loadAnalytics();

                        }}
                    >
                        Reset
                    </button>

                </div>

                <p className="workspace-note">
                    Date filters apply to record creation, uploads,
                    visualization creation and story publication.
                    Active memberships reflect the current total.
                </p>

            </section>

            {loading && <p>Loading analytics...</p>}

            {error && (
                <div className="workspace-alert error">{error}</div>
            )}

            {!loading && analytics && !error && (

                <>

                    <div className="overview-stat-grid">

                        {Object.entries(metrics).map(([key, label]) => (

                            <article
                                className="overview-stat-card"
                                key={key}
                            >

                                <span>{label}</span>

                                <strong>
                                    {analytics.totals[key].toLocaleString()}
                                </strong>

                            </article>

                        ))}

                    </div>

                    {/* ORGANIZATION COMPARISON */}

                    <section className="workspace-panel">

                        <h2>{metrics[metric]} by Organization</h2>

                        <ResponsiveContainer width="100%" height={350}>

                            <BarChart data={analytics.comparison}>

                                <CartesianGrid strokeDasharray="3 3" />

                                <XAxis dataKey="name" />

                                <YAxis allowDecimals={false} />

                                <Tooltip />

                                <Bar
                                    dataKey={metric}
                                    name={metrics[metric]}
                                    fill="#fdb515"
                                    radius={[5, 5, 0, 0]}
                                />

                            </BarChart>

                        </ResponsiveContainer>

                    </section>

                    {/* UPLOAD TRENDS */}

                    <section className="workspace-panel">

                        <h2>Monthly Upload Trends</h2>

                        <ResponsiveContainer width="100%" height={320}>

                            <LineChart data={analytics.uploadTrends}>

                                <CartesianGrid strokeDasharray="3 3" />

                                <XAxis dataKey="month" />

                                <YAxis allowDecimals={false} />

                                <Tooltip />

                                <Legend />

                                <Line
                                    type="monotone"
                                    dataKey="uploads"
                                    name="Datasets Uploaded"
                                    stroke="#b8860b"
                                    strokeWidth={3}
                                />

                            </LineChart>

                        </ResponsiveContainer>

                    </section>

                    {/* ORGANIZATION BREAKDOWN */}

                    <section className="workspace-panel">

                        <h2>Organization Breakdown</h2>

                        <div className="workspace-table-wrapper">

                            <table className="workspace-table">

                                <thead>
                                    <tr>
                                        <th>Organization</th>
                                        <th>Datasets</th>
                                        <th>Records</th>
                                        <th>Memberships</th>
                                        <th>Visualizations</th>
                                        <th>Stories</th>
                                    </tr>
                                </thead>

                                <tbody>

                                    {analytics.comparison.map(org => (

                                        <tr key={org.organizationId}>
                                            <td>{org.name}</td>
                                            <td>{org.uploads}</td>
                                            <td>{org.records}</td>
                                            <td>{org.members}</td>
                                            <td>{org.visualizations}</td>
                                            <td>{org.stories}</td>
                                        </tr>

                                    ))}

                                </tbody>

                            </table>

                        </div>

                    </section>

                </>

            )}

        </div>
    );
}

export default Analytics;