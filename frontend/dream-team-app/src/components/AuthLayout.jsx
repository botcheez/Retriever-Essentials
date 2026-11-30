import {
    BarChart3,
    Database,
    ShieldCheck,
    ChartNoAxesCombined
} from "lucide-react";

import "../styles/Auth.css";

function AuthLayout({ children, register = false }) {

    return (

        <div className="auth-layout">

            {/* BRANDING PANEL */}

            <aside className="auth-brand">

                <div className="auth-brand-header">

                    <div className="auth-logo">
                        <ChartNoAxesCombined size={28} />
                    </div>

                    <div>
                        <h2>Retriever Essentials</h2>
                        <p>Basic Needs Impact Dashboard</p>
                    </div>

                </div>

                <div className="auth-brand-content">

                    <span className="auth-eyebrow">
                        CONNECTING DATA. EMPOWERING IMPACT.
                    </span>

                    <h1>
                        Better insights.
                        <br />
                        Stronger communities.
                    </h1>

                    <p>
                        A centralized workspace for understanding
                        and improving student support across campus.
                    </p>

                    <div className="auth-features">

                        <div className="auth-feature">
                            <Database size={22} />
                            <span>Centralized data management</span>
                        </div>

                        <div className="auth-feature">
                            <BarChart3 size={22} />
                            <span>Meaningful visualizations</span>
                        </div>

                        <div className="auth-feature">
                            <ShieldCheck size={22} />
                            <span>Role-based access</span>
                        </div>

                    </div>

                </div>

                <footer className="auth-brand-footer">
                    UMBC · Dean of Students
                </footer>

            </aside>

            {/* AUTHENTICATION FORM */}

            <main className="auth-main">

                <div className={`auth-card ${register ? "auth-register" : ""}`}>

                    {children}

                </div>

            </main>

        </div>
    );
}

export default AuthLayout;