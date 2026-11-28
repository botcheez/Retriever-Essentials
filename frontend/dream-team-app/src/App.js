import "./App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import Register from "./pages/Register";
import DashboardLayout from "./pages/dashboard/DashboardLayout";
import Profile from "./pages/dashboard/Profile";
import Settings from "./pages/dashboard/Settings";
import Visuals from "./pages/dashboard/Visuals";
import Overview from "./pages/dashboard/Overview";
import DashboardHome from "./pages/dashboard/DashboardHome";
// Permission-based route protection --NEW
import PermissionRoute from "./components/PermissionRoute";

// Administrative dashboard pages -- NEW
import Organizations from "./pages/dashboard/Organizations";
import Activity from "./pages/dashboard/Activity";
import Members from "./pages/dashboard/Members";

// BrowserRouter turns on URL-based routing for everything inside it.
// Routes looks at the current URL and shows the first Route that matches.
function App() {
  return (
    <BrowserRouter>
      {/* AuthProvider makes the logged-in user available to every page */}
      <AuthProvider>
      <div className="App">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Nested routes: DashboardLayout is always shown, and the child
              route decides what appears in its <Outlet />. */}
          {/* ProtectedRoute has no path: it just guards its children.
              Logged-out users are redirected to /login. */}
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardLayout />}>
              <Route index element={<Overview />} />
              <Route path="profile" element={<Profile />} />
              <Route path="settings" element={<Settings />} />
              <Route path="visuals" element={<PermissionRoute permission="visualization:view"><Visuals /></PermissionRoute>} />
              <Route path="uploads" element={<PermissionRoute permission="data:view"><DashboardHome /></PermissionRoute>} />
              <Route path="organizations" element={<PermissionRoute adminOnly><Organizations /></PermissionRoute>} />
              <Route path="activity" element={<PermissionRoute permission="activity:view"><Activity /></PermissionRoute>} />
              <Route path="members" element={<PermissionRoute permission="members:view"><Members /></PermissionRoute>} />
            </Route>
          </Route>

          {/* Visiting "/" (or anything unknown) sends you to /login */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
