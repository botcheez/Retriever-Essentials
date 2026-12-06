import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "../context/AuthContext";


// Wraps routes that need a login.
// Logged in -> show the child routes.
// Not logged in -> send to /login.
function ProtectedRoute() {

    // Retrieve the current user and session verification
    // status from the authentication context
    const { user, loading } = useAuth();


    // Wait for the backend to verify the user's saved session
    // before allowing access to protected pages
    //
    // This prevents the dashboard from briefly loading
    // before an expired or invalid session is detected
    if (loading) {

        return <p>Verifying account...</p>;
    }


    // If the user is authenticated, display the requested
    // protected page through the Outlet component
    //
    // Otherwise, redirect the user to the login page
    return user
        ? <Outlet />
        : <Navigate to="/login" replace />;
}

export default ProtectedRoute;