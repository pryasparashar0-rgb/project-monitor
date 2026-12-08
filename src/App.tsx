import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppProvider, useApp } from "./state/AppContext";
import { Layout } from "./components/Layout";
import { Spinner, Toasts } from "./components/ui";
import { Landing } from "./pages/Landing";
import { Login, ResetPassword } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Projects } from "./pages/Projects";
import { ProjectDetail } from "./pages/ProjectDetail";
import { Tasks } from "./pages/Tasks";
import { Timeline } from "./pages/Timeline";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { Shared } from "./pages/Shared";

function RequireMode({ children }: { children: React.ReactNode }) {
  const app = useApp();
  if (!app.ready) return <Spinner />;
  if (app.mode === "none") return <Navigate to="/" replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="landing auth-wrap">
      <div className="card stack" style={{ maxWidth: 420, textAlign: "center", alignItems: "center" }}>
        <h1>Page not found</h1>
        <p className="muted">That link doesn't go anywhere.</p>
        <Link className="btn primary" to="/">Go home</Link>
      </div>
    </div>
  );
}

/** Toasts for pages outside the app shell (landing, login). The shell renders its own. */
function OutsideToasts() {
  const { pathname } = useLocation();
  return pathname.startsWith("/app") ? null : <Toasts />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/s/:token" element={<Shared />} />
          <Route path="/app" element={<RequireMode><Layout /></RequireMode>}>
            <Route index element={<Dashboard />} />
            <Route path="projects" element={<Projects />} />
            <Route path="projects/:id" element={<ProjectDetail />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="timeline" element={<Timeline />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
        <OutsideToasts />
      </AppProvider>
    </BrowserRouter>
  );
}
