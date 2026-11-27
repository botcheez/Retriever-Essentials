import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";


// Restrict frontend pages based on the user's permissions.
//
// This improves navigation and prevents unauthorized pages
// from rendering, but backend authorization is still required.
function PermissionRoute({

  permission,
  adminOnly = false,
  children,

}) {

  const {
    user,
    loading,
    isSystemAdmin,
    hasPermission,
  } = useAuth();


  // Wait until the existing authentication session
  // has been verified by the backend.
  if (loading) {

    return <p>Verifying permissions...</p>;
  }


  // Redirect unauthenticated users to the login page.
  if (!user) {

    return <Navigate to="/login" replace />;
  }


  // Restrict system-wide administrative pages.
  if (adminOnly && !isSystemAdmin) {

    return <Navigate to="/dashboard" replace />;
  }


  // Restrict pages requiring a particular permission.
  if (permission && !hasPermission(permission)) {

    return <Navigate to="/dashboard" replace />;
  }


  // The user is authorized to render the requested page.
  return children;
}

export default PermissionRoute;