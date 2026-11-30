import { useEffect, useState } from "react";
import { Star, MessageSquare } from "lucide-react";

import { get, patch } from "../../api";

import "../../styles/Workspace.css";

function Feedback() {

    const [feedback, setFeedback] = useState([]);
    const [statusFilter, setStatusFilter] = useState("all");
    const [sourceFilter, setSourceFilter] = useState("all");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    async function loadFeedback() {

        try {

            const result = await get("/feedback");

            setFeedback(result.feedback || []);

        }
        catch (error) {

            setError(error.message);

        }
        finally {

            setLoading(false);
        }
    }

    useEffect(() => {

        loadFeedback();

    }, []);

    async function changeStatus(id, status) {

        try {

            await patch(`/feedback/${id}/status`, { status });

            setFeedback(previous =>
                previous.map(item =>
                    item._id === id
                        ? { ...item, status }
                        : item
                )
            );

        }
        catch (error) {

            setError(error.message);
        }
    }

    const averageRating = feedback.length
        ? (
            feedback.reduce((total, item) => total + item.rating, 0)
            / feedback.length
        ).toFixed(1)
        : "—";

    const filteredFeedback = feedback.filter(item => (

        (statusFilter === "all" || item.status === statusFilter) &&
        (sourceFilter === "all" || item.source === sourceFilter)

    ));

    return (

        <div className="workspace-page">

            <header className="workspace-header">

                <div>

                    <span className="workspace-eyebrow">
                        PRODUCT IMPROVEMENT
                    </span>

                    <h1>User Feedback</h1>

                    <p>
                        Review user experiences, reported issues
                        and feature suggestions.
                    </p>

                </div>

            </header>

            {error && (
                <div className="workspace-alert error">{error}</div>
            )}

            {loading && <p>Loading feedback...</p>}

            <div className="overview-stat-grid">

                <article className="overview-stat-card">

                    <span>Total Feedback</span>

                    <strong>{feedback.length}</strong>

                </article>

                <article className="overview-stat-card">

                    <span>Average Rating</span>

                    <strong>{averageRating} / 5</strong>

                </article>

                <article className="overview-stat-card">

                    <span>Awaiting Review</span>

                    <strong>
                        {feedback.filter(item => item.status === "new").length}
                    </strong>

                </article>

                <article className="overview-stat-card">

                    <span>Resolved</span>

                    <strong>
                        {feedback.filter(item =>
                            item.status === "resolved"
                        ).length}
                    </strong>

                </article>

            </div>

            <section className="workspace-panel">

                <div className="workspace-form-grid">

                    <label className="workspace-field">

                        Status

                        <select
                            value={statusFilter}
                            onChange={e => setStatusFilter(e.target.value)}
                        >
                            <option value="all">All</option>
                            <option value="new">New</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="resolved">Resolved</option>
                        </select>

                    </label>

                    <label className="workspace-field">

                        Source

                        <select
                            value={sourceFilter}
                            onChange={e => setSourceFilter(e.target.value)}
                        >
                            <option value="all">All Sources</option>
                            <option value="upload">Uploads</option>
                            <option value="visualization">Visualizations</option>
                            <option value="general">General</option>
                        </select>

                    </label>

                </div>

            </section>

            <div className="workspace-story-grid">

                {filteredFeedback.map(item => (

                    <article
                        className="workspace-story-card"
                        key={item._id}
                    >

                        <div className="workspace-story-heading">

                            <div className="feedback-rating">

                                {[1, 2, 3, 4, 5].map(value => (

                                    <Star
                                        key={value}
                                        size={18}
                                        fill={value <= item.rating
                                            ? "#fdb515"
                                            : "none"}
                                        color={value <= item.rating
                                            ? "#b8860b"
                                            : "#94a3b8"}
                                    />

                                ))}

                            </div>

                            <span className={`story-status ${item.status}`}>
                                {item.status}
                            </span>

                        </div>

                        <h3>{item.category}</h3>

                        <small>Source: {item.source}</small>

                        <p>
                            {item.comment || "No additional comments."}
                        </p>

                        <small>
                            {item.user?.email || "Unknown user"}
                        </small>

                        <small>
                            {item.organization?.displayName ||
                             item.organization?.name ||
                             "System"}
                        </small>

                        <small>
                            {new Date(item.createdAt).toLocaleString()}
                        </small>

                        <label className="workspace-field">

                            Review Status

                            <select
                                value={item.status}
                                onChange={e =>
                                    changeStatus(item._id, e.target.value)
                                }
                            >
                                <option value="new">New</option>
                                <option value="reviewed">Reviewed</option>
                                <option value="resolved">Resolved</option>
                            </select>

                        </label>

                    </article>

                ))}

            </div>

            {!loading && !filteredFeedback.length && (

                <div className="workspace-empty">

                    <MessageSquare size={32} />

                    <p>No feedback found.</p>

                </div>

            )}

        </div>
    );
}

export default Feedback;