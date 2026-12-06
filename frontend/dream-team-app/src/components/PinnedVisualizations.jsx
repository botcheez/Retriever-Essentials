import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Pin } from "lucide-react";

import { get } from "../api";
import UniversalChart from "./UniversalChart";
import "../styles/Workspace.css";

function PinnedVisualizations() {

    const [visualizations, setVisualizations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {

        let cancelled = false;

        async function loadVisualizations() {

            try {

                const result = await get(
                    "/visualizations?pinned=true"
                );

                const datasetRequests = new Map();

                const charts = await Promise.all(
                    (result.visualizations || []).map(async visual => {

                        const datasetId =
                            visual.dataset?._id || visual.dataset;

                        try {

                            if (!datasetId) {
                                throw new Error("Dataset unavailable");
                            }

                            if (!datasetRequests.has(datasetId)) {

                                datasetRequests.set(
                                    datasetId,
                                    get(`/visualizations/dataset/${datasetId}`)
                                );
                            }

                            const dataset = await datasetRequests.get(
                                datasetId
                            );

                            return {
                                ...visual,
                                records: dataset.records || []
                            };

                        }
                        catch (error) {

                            return {
                                ...visual,
                                records: [],
                                unavailable: true
                            };
                        }
                    })
                );

                if (!cancelled) {
                    setVisualizations(charts);
                }

            }
            catch (error) {

                if (!cancelled) {
                    setError(error.message);
                }

            }
            finally {

                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadVisualizations();

        return () => {
            cancelled = true;
        };

    }, []);

    return (
        <section className="workspace-panel">

            <div className="workspace-header">

                <div>
                    <h2>Pinned Visualizations</h2>
                    <p>Your organization's important charts.</p>
                </div>

                <Link
                    to="/dashboard/visuals"
                    className="workspace-button secondary"
                >
                    Manage Visualizations
                </Link>

            </div>

            {loading && (
                <p>Loading visualizations...</p>
            )}

            {error && (
                <div className="workspace-alert error">
                    {error}
                </div>
            )}

            {!loading && !error && !visualizations.length && (

                <div className="workspace-empty">
                    <Pin size={32} />
                    <p>No pinned visualizations yet.</p>
                    <p>Pin a saved chart to display it here.</p>
                </div>

            )}

            <div className="workspace-pinned-grid">

                {visualizations.map(visual => (

                    <article
                        className="workspace-pinned-card"
                        key={visual._id}
                    >

                        <h3>{visual.title}</h3>

                        <p>
                            {visual.organization?.displayName ||
                             visual.organization?.name}
                        </p>

                        {visual.unavailable ? (

                            <div className="workspace-empty">
                                Dataset unavailable.
                            </div>

                        ) : (

                            <UniversalChart
                                records={visual.records}
                                config={visual}
                                height={280}
                            />

                        )}

                    </article>
                ))}

            </div>

        </section>
    );
}

export default PinnedVisualizations;