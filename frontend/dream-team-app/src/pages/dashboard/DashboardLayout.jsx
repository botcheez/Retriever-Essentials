import {
  NavLink,
  Outlet,
  useNavigate,
} from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import "../../styles/Dashboard.css";
import FeedbackPrompt from "../../components/FeedbackPrompt";


// The frame around every dashboard page.
function DashboardLayout() {

  const navigate = useNavigate();

  // Retrieve account information and permission helpers
  // from the shared authentication context.
  const {
    user,
    logout,
    isSystemAdmin,
    hasPermission,
  } = useAuth();


  // ============================================
  // SESSION MANAGEMENT
  // ============================================

  function handleLogout() {

    logout();

    navigate("/login");
  }


  // Convert internal role identifiers into readable labels.
  function formatRole(role) {

    const labels = {
      system_admin: "System Administrator",
      org_lead: "Organization Lead",
      staff: "Staff",
      viewer: "Viewer",
    };

    return labels[role] || "Member";
  }


  // ============================================
  // DASHBOARD NAVIGATION AND PAGE LAYOUT
  // ============================================

  return (

    <div className="dashboard">

      <nav className="sidebar">

        <h2>Retriever Essentials</h2>


        {/* Current account information */}
        <p className="sidebar-user">

          {user?.firstName
            ? `${user.firstName} ${user.lastName || ""}`
            : user?.email}

        </p>

        <p className="sidebar-role">
          {formatRole(user?.role)}
        </p>

        <p className="sidebar-organization">

          {isSystemAdmin
            ? "System-wide Access"
            : user?.organization?.displayName ||
              user?.organization?.name}

        </p>


        {/* General dashboard navigation */}
        <span className="sidebar-section">
          WORKSPACE
        </span>

        {/* ============================================
            WORKSPACE NAVIGATION
            ============================================ */}

        <NavLink to="/dashboard" end>
            Home
        </NavLink>

        {hasPermission("data:view") && (
            <NavLink to="/dashboard/uploads">
                Uploads
            </NavLink>
        )}

        {hasPermission("data:view") && (
            <NavLink to="/dashboard/datasets">
                Datasets
            </NavLink>
        )}

        {hasPermission("visualization:view") && hasPermission("data:view") && (
            <NavLink to="/dashboard/visuals">
                Visualizations
            </NavLink>
        )}

        {hasPermission("stories:view") && (
            <NavLink to="/dashboard/stories">Impact Stories</NavLink>
        )}

        {isSystemAdmin && (
            <NavLink to="/dashboard/analytics">Analytics</NavLink>
        )}


        {/* Administrative navigation */}
        {(isSystemAdmin ||
          hasPermission("activity:view") || hasPermission("members:view")) && (

          <span className="sidebar-section">
            MANAGEMENT
          </span>

        )}

        {isSystemAdmin && (
          <NavLink to="/dashboard/feedback">Feedback</NavLink>
        )}


        {/* Organization management is system-wide */}
        {isSystemAdmin && (

          <NavLink to="/dashboard/organizations">
            Organizations
          </NavLink>

        )}

        {/* Organization membership and role management */}
          {hasPermission("members:view") && (
            <NavLink to="/dashboard/members">Members</NavLink>
        )}


        {/* Organization and system activity history */}
        {hasPermission("activity:view") && (

          <NavLink to="/dashboard/activity">
            Activity History
          </NavLink>

        )}


        {/* Account navigation */}
        <span className="sidebar-section">
          ACCOUNT
        </span>

        <NavLink to="/dashboard/profile">
          Profile
        </NavLink>

        <NavLink to="/dashboard/settings">
          Settings
        </NavLink>

        <button onClick={handleLogout}>
          Log out
        </button>

      </nav>


      {/* The selected dashboard page appears here */}
      <main className="dashboard-content">

        <Outlet />
        <FeedbackPrompt />

      </main>

    </div>
  );
}

export default DashboardLayout;