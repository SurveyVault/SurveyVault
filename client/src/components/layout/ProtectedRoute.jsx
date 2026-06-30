import { useEffect, useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { PageLoader } from "../common/Loader";

// ─── Access denial reasons ────────────────────────────────────────────────────
const BLOCK_MESSAGES = {
  blocked:  {
    title:    "Account Suspended",
    message:  "Your account has been suspended. Please contact the admin for assistance.",
    icon:     "🚫",
    color:    "red",
  },
  inactive: {
    title:    "Account Inactive",
    message:  "Your account is currently inactive. Please complete your payment to restore access.",
    icon:     "⏸️",
    color:    "orange",
  },
};

// ─── Access denied screen ─────────────────────────────────────────────────────
function AccessDenied({ reason = "blocked" }) {
  const cfg = BLOCK_MESSAGES[reason] || BLOCK_MESSAGES.blocked;
  const colors = {
    red:    { bg: "bg-red-50",    border: "border-red-200",   title: "text-red-800",   btn: "bg-red-600 hover:bg-red-700" },
    orange: { bg: "bg-orange-50", border: "border-orange-200",title: "text-orange-800",btn: "bg-orange-500 hover:bg-orange-600" },
  };
  const c = colors[cfg.color] || colors.red;

  return (
    <div className="fixed inset-0 bg-slate-50 flex items-center justify-center p-4 z-50">
      <div className={`w-full max-w-sm bg-white rounded-3xl border-2 ${c.border} shadow-xl p-8 text-center`}>
        <div className={`w-16 h-16 ${c.bg} rounded-2xl flex items-center justify-center mx-auto mb-5 text-3xl`}>
          {cfg.icon}
        </div>
        <h2 className={`text-lg font-bold ${c.title} mb-2`}>{cfg.title}</h2>
        <p className="text-sm text-slate-500 leading-relaxed mb-6">{cfg.message}</p>
        <a
          href="tel:+919999999999"
          className={`inline-flex items-center gap-2 px-6 py-2.5 ${c.btn} text-white text-sm font-semibold rounded-xl transition-all active:scale-95`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0s 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/>
          </svg>
          Contact Admin
        </a>
      </div>
    </div>
  );
}

// ─── Main ProtectedRoute ───────────────────────────────────────────────────────
export default function ProtectedRoute({
  children,
  requiredRole,        // "admin" | "client" | undefined (any authenticated)
  allowedStatuses,     // string[] — e.g. ["active","in-progress"] — undefined = all
}) {
  const { user, userProfile, loading } = useAuth();
  const location = useLocation();
  const redirected = useRef(false);

  // Still resolving auth state
  if (loading) {
    return <PageLoader message="Verifying access…" />;
  }

  // Not logged in → send to login, preserve intended destination
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Profile not yet loaded (edge case — show loader briefly)
  if (!userProfile) {
    return <PageLoader message="Loading profile…" />;
  }

  // ── Role check ──────────────────────────────────────────────────────────────
  if (requiredRole && userProfile.role !== requiredRole) {
    // Wrong role → redirect to their own home
    const home = userProfile.role === "admin" ? "/admin/dashboard" : "/client/dashboard";
    return <Navigate to={home} replace />;
  }

  // ── Status checks (client only) ─────────────────────────────────────────────
  if (userProfile.role === "client") {
    if (userProfile.status === "blocked") {
      return <AccessDenied reason="blocked" />;
    }

    // If route requires specific statuses and client doesn't have one
    if (
      allowedStatuses &&
      allowedStatuses.length > 0 &&
      !allowedStatuses.includes(userProfile.status)
    ) {
      return <AccessDenied reason="inactive" />;
    }
  }

  // ── Admin secret route guard ─────────────────────────────────────────────────
  // Admin routes are prefixed /admin — non-admins caught by role check above.
  // Extra: admins trying to access /admin must have come via the hidden route.
  // No further checks needed; role check handles it.

  return children;
}

// ─── Layout wrapper (adds pt-16 for fixed Navbar + lg:pl-64 for sidebar) ──────
export function AppLayout({ children, navbar, sidebar }) {
  return (
    <div className="min-h-screen bg-slate-50">
      {navbar}
      {sidebar}
      <main className="pt-16 lg:pl-64 min-h-screen transition-all duration-300">
        <div className="p-4 sm:p-6 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
