import { useState } from "react";
import { FileSpreadsheet, ClipboardList } from "lucide-react";

import DashboardHome from "./DashboardHome";
import UniversalUpload from "./UniversalUpload";

import { useAuth } from "../../context/AuthContext";
import "../../styles/Workspace.css";

function Uploads() {

    const { hasPermission } = useAuth();
    const canUpload = hasPermission("data:upload");

    const [activeTab, setActiveTab] = useState(
        canUpload ? "custom" : "standard"
    );

    return (
        <div className="workspace-page">

            <header className="workspace-header">
                <div>
                    <span className="workspace-eyebrow">
                        DATA MANAGEMENT
                    </span>
                    <h1>Uploads</h1>
                    <p>Import and manage your organization's data.</p>
                </div>
            </header>

            <div className="workspace-tabs">

                {canUpload && (
                    <button
                        className={activeTab === "custom" ? "active" : ""}
                        onClick={() => setActiveTab("custom")}
                    >
                        <FileSpreadsheet size={18} />
                        Custom Dataset
                    </button>
                )}

                <button
                    className={activeTab === "standard" ? "active" : ""}
                    onClick={() => setActiveTab("standard")}
                >
                    <ClipboardList size={18} />
                    Standard Uploads & History
                </button>

            </div>

            {activeTab === "custom" && canUpload && (
                <UniversalUpload embedded />
            )}

            {activeTab === "standard" && (
                <DashboardHome embedded />
            )}

        </div>
    );
}

export default Uploads;