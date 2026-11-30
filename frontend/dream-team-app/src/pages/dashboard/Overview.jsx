import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
    Building2,
    Database,
    FileSpreadsheet,
    Users,
    BarChart3,
    BookOpen,
    UploadCloud,
    Activity
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { get } from "../../api";
import PinnedVisualizations from "../../components/PinnedVisualizations";

import "../../styles/Workspace.css";

function Overview() {

    const { user, isSystemAdmin, hasPermission } = useAuth();

    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // ============================================
    // LOAD DASHBOARD INFORMATION
    // ============================================

    useEffect(() => {

        async function loadOverview() {

            try {

                const result = await get("/overview");
                setOverview(result);

            }
            catch (error) {

                setError(error.message);

            }
            finally {

                setLoading(false);
            }
        }

        loadOverview();

    }, []);

    if (loading) {
        return <p>Loading dashboard...</p>;
    }

    if (error) {
        return <div className="workspace-alert error">{error}</div>;
    }

    const statistics = overview?.statistics || {};

    const cards = [

        {
            label: "Organizations",
            value: isSystemAdmin ? statistics.organizations : null,
            icon: Building2
        },
        {
            label: "Datasets",
            value: statistics.datasets,
            icon: Database
        },
        {
            label: "Data Records",
            value: statistics.records,
            icon: FileSpreadsheet
        },
        {
            label: "Active Memberships",
            value: statistics.members,
            icon: Users
        },
        {
            label: "Saved Visualizations",
            value: statistics.visualizations,
            icon: BarChart3
        },
        {
            label: "Published Stories",
            value: statistics.stories,
            icon: BookOpen
        }

    ];

    return (

        <div className="workspace-page">

            <header className="workspace-header">

                <div>

                    <span className="workspace-eyebrow">
                        DASHBOARD OVERVIEW
                    </span>

                    <h1>
                        {isSystemAdmin
                            ? "System Overview"
                            : user?.organization?.displayName ||
                              user?.organization?.name}
                    </h1>

                    <p>
                        Welcome back, {user?.firstName || user?.email}.
                    </p>

                </div>

                <span className="workspace-scope">

                    {isSystemAdmin
                        ? "System Administrator"
                        : "Organization Workspace"}

                </span>

            </header>

            {/* DASHBOARD STATISTICS */}

            <div className="overview-stat-grid">

                {cards.filter(card => card.value != null)
                    .map(card => {

                        const Icon = card.icon;

                        return (

                            <article
                                className="overview-stat-card"
                                key={card.label}
                            >

                                <div className="overview-stat-heading">
                                    <span>{card.label}</span>
                                    <Icon size={21} />
                                </div>

                                <strong>
                                    {card.value.toLocaleString()}
                                </strong>

                            </article>

                        );
                    })}

            </div>

            {/* QUICK ACTIONS */}

            <section className="workspace-panel">

                <h2>Quick Actions</h2>

                <div className="workspace-actions">

                    {hasPermission("data:upload") && (

                        <Link
                            className="workspace-button"
                            to="/dashboard/uploads"
                        >
                            <UploadCloud size={18} />
                            Upload Dataset
                        </Link>

                    )}

                    {hasPermission("visualization:view") &&
                     hasPermission("data:view") && (

                        <Link
                            className="workspace-button secondary"
                            to="/dashboard/visuals"
                        >
                            <BarChart3 size={18} />
                            Visualizations
                        </Link>

                    )}

                    {hasPermission("stories:view") && (

                        <Link
                            className="workspace-button secondary"
                            to="/dashboard/stories"
                        >
                            <BookOpen size={18} />
                            Impact Stories
                        </Link>

                    )}

                    {isSystemAdmin && (

                        <Link
                            className="workspace-button secondary"
                            to="/dashboard/analytics"
                        >
                            <Activity size={18} />
                            View Analytics
                        </Link>

                    )}

                </div>

            </section>

            {/* PINNED VISUALIZATIONS */}

            {hasPermission("visualization:view") &&
             hasPermission("data:view") && (

                <PinnedVisualizations />

            )}

            {/* RECENT UPLOADS AND ACTIVITY */}

            <div className="overview-detail-grid">

                {hasPermission("data:view") && (

                    <section className="workspace-panel">

                        <h2>Recent Uploads</h2>

                        {!overview.recentUploads.length && (
                            <p>No datasets uploaded yet.</p>
                        )}

                        {overview.recentUploads.map(item => (

                            <div
                                className="overview-list-item"
                                key={item._id}
                            >

                                <FileSpreadsheet size={22} />

                                <div>

                                    <strong>
                                        {item.displayName || item.fileName}
                                    </strong>

                                    <p>
                                        {item.recordsUploaded} records
                                        {" · "}
                                        {item.organization?.displayName ||
                                         item.organization?.name}
                                    </p>

                                    <small>
                                        {new Date(item.createdAt)
                                            .toLocaleString()}
                                    </small>

                                </div>

                            </div>

                        ))}

                        <Link to="/dashboard/datasets">
                            View all datasets
                        </Link>

                    </section>

                )}

                {hasPermission("activity:view") && (

                    <section className="workspace-panel">

                        <h2>Recent Activity</h2>

                        {!overview.recentActivity.length && (
                            <p>No recent activity.</p>
                        )}

                        {overview.recentActivity.map(item => (

                            <div
                                className="overview-list-item"
                                key={item._id}
                            >

                                <Activity size={21} />

                                <div>

                                    <strong>{item.description}</strong>

                                    <p>
                                        {item.organization?.displayName ||
                                         item.organization?.name ||
                                         "System"}
                                    </p>

                                    <small>
                                        {new Date(item.createdAt)
                                            .toLocaleString()}
                                    </small>

                                </div>

                            </div>

                        ))}

                        <Link to="/dashboard/activity">
                            View activity history
                        </Link>

                    </section>

                )}

            </div>

        </div>
    );
}

export default Overview;