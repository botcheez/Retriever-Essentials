import { useState } from "react";
import { BarChart3, LayoutDashboard } from "lucide-react";

import VisualizationBuilder from "./VisualizationBuilder";
import Visuals from "./Visuals";

import { useAuth } from "../../context/AuthContext";
import "../../styles/Workspace.css";

function Visualizations() {

    const { hasPermission } = useAuth();
    const canViewData = hasPermission("data:view");

    const [activeTab, setActiveTab] = useState("builder");

    return (
        <div className="workspace-page">

            <header className="workspace-header">
                <div>
                    <span className="workspace-eyebrow">
                        DATA ANALYTICS
                    </span>
                    <h1>Visualizations</h1>
                    <p>
                        Create, explore and manage organizational
                        visualizations.
                    </p>
                </div>
            </header>

            <div className="workspace-tabs">

                <button
                    className={activeTab === "builder" ? "active" : ""}
                    onClick={() => setActiveTab("builder")}
                >
                    <BarChart3 size={18} />
                    Custom Visualizations
                </button>

                <button
                    className={activeTab === "standard" ? "active" : ""}
                    onClick={() => setActiveTab("standard")}
                >
                    <LayoutDashboard size={18} />
                    Standard Visuals
                </button>

            </div>

            {!canViewData ? (
                <div className="workspace-alert error">
                    Data viewing permission is required to access
                    visualizations.
                </div>
            ) : activeTab === "builder" ? (
                <VisualizationBuilder embedded />
            ) : (
                <Visuals embedded />
            )}

        </div>
    );
}

export default Visualizations;