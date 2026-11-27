import {
    createContext,
    useContext,
    useEffect,
    useState,
} from "react";

import { get } from "../api";

// Auth context: a shared "box" holding who is logged in.
// Any component can read it with useAuth(), no passing props down.
const AuthContext = createContext(null);

// Must match the storage key used in api.js
const STORAGE_KEY = "auth";


// Read the saved login (if any) so a page refresh
// doesn't log the user out.
function loadSaved() {

    try {

        return JSON.parse(
            localStorage.getItem(STORAGE_KEY)
        );
    }

    catch {

        return null;
    }
}


// Wrap the app in this (see App.js).
// Everything inside can use useAuth().
export function AuthProvider({ children }) {

    // Store the currently authenticated user and their JWT token
    // The initial value comes from local storage
    const [auth, setAuth] = useState(loadSaved);

    // Track whether we are verifying an existing login session
    // This prevents protected pages from loading before verification
    const [loading, setLoading] = useState(
        () => Boolean(loadSaved()?.token)
    );


    // ============================================
    // LOGIN AND LOGOUT
    // ============================================

    // Save the user's information and authentication token
    // in both React state and local storage
    function login(user, token) {

        const value = { user, token };

        // Store the login information so it persists
        // when the user refreshes or reopens the website
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(value)
        );

        setAuth(value);
    }


    // Remove the user's authentication information
    // and clear their current session
    function logout() {

        localStorage.removeItem(STORAGE_KEY);

        setAuth(null);
        setLoading(false);
    }


    // ============================================
    // SESSION VERIFICATION
    // ============================================

    // Verify the saved authentication session when the app loads
    // This ensures that the user's account, organization,
    // role and permissions are still valid
    useEffect(() => {

        // Prevent an unfinished request from updating state
        // after the component has been unmounted
        let cancelled = false;

        const saved = loadSaved();

        // If there is no saved token, the user is not logged in
        // and there is no session to verify
        if (!saved?.token) {

            setLoading(false);

            return;
        }


        // Retrieve the user's latest account information
        // and permissions directly from the backend
        async function refreshUser() {

            try {

                // The API helper automatically includes
                // the saved JWT token in the request
                const result = await get("/auth/me");

                // Stop if the component has been unmounted
                if (cancelled) return;

                const current = loadSaved();

                // Make sure the user has not logged out or
                // switched accounts while the request was running
                if (current?.token !== saved.token) {
                    return;
                }

                // Update the saved account information with
                // the latest information returned by the server
                login(result.user, saved.token);

            }

            catch {

                // If session verification fails, clear the
                // saved session and require the user to log in again
                //
                // Make sure we do not accidentally log out a
                // different account that has since signed in
                if (
                    !cancelled &&
                    loadSaved()?.token === saved.token
                ) {

                    logout();
                }
            }

            finally {

                // Session verification has finished,
                // regardless of whether it succeeded or failed
                if (!cancelled) {

                    setLoading(false);
                }
            }
        }


        // Verify the saved session when the application starts
        refreshUser();


        // Cleanup function that runs when the
        // AuthProvider component is unmounted
        return () => {

            cancelled = true;
        };

    }, []);


    // ============================================
    // USER ROLES AND PERMISSIONS
    // ============================================

    // Retrieve the user's effective permissions
    // These include their default role permissions,
    // additional granted permissions and revoked permissions
    const permissions = auth?.user?.permissions || [];


    // Determine whether the current user is a system administrator
    // System administrators have system-wide access rather than
    // being restricted to a single organization
    const isSystemAdmin =
        auth?.user?.systemRole === "system_admin";


    // Check whether the current user has a specific permission
    //
    // This function can be used throughout the frontend
    // to determine which pages, buttons and actions to display
    //
    // IMPORTANT:
    // The backend must still enforce all permissions.
    // Hiding a button does not prevent unauthorized API requests.
    function hasPermission(permission) {

        return isSystemAdmin ||
            permissions.includes(permission);
    }


    // ============================================
    // AUTHENTICATION CONTEXT VALUES
    // ============================================

    // Make authentication information and helper functions
    // available to all components inside AuthProvider
    const value = {

        // Current user and their authentication token
        user: auth?.user ?? null,
        token: auth?.token ?? null,

        // Role and permission information
        permissions,
        isSystemAdmin,
        hasPermission,

        // Whether an existing session is being verified
        loading,

        // Functions for managing authentication
        login,
        logout,

    };


    // Provide the authentication context to all child components
    return (

        <AuthContext.Provider value={value}>

            {children}

        </AuthContext.Provider>
    );
}


// The hook pages use: const { user, login, logout } = useAuth().
//
// Components can also retrieve permissions and administrator
// information without having to make separate API requests.
export function useAuth() {

    const context = useContext(AuthContext);

    // Make sure this hook is only used inside AuthProvider
    if (!context) {

        throw new Error(
            "useAuth must be used inside AuthProvider"
        );
    }

    return context;
}