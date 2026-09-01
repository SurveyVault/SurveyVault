import { useEffect, useRef } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { CountBadge } from "../common/Badge";
import BrandLogo from "../common/BrandLogo";
import { 
  LayoutDashboard, Users, ClipboardList, CreditCard, Tag, 
  Layers, Folder, FileText, Receipt, User, X, Map as MapIcon, Gift
} from "lucide-react";

// ─── Nav config ────────────────────────────────────────────────────────────────
const ADMIN_NAV = [
  {
    group: "Overview",
    items: [
      { label: "Dashboard", path: "/admin/dashboard", icon: <LayoutDashboard className="w-4.5 h-4.5" /> },
    ],
  },
  {
    group: "Management",
    items: [
      { label: "Clients", path: "/admin/clients", icon: <Users className="w-4.5 h-4.5" /> },
      { label: "Service Requests", path: "/admin/service-requests", badgeKey: "pendingRequests", icon: <ClipboardList className="w-4.5 h-4.5" /> },
      { label: "Subscriptions", path: "/admin/subscriptions", icon: <Layers className="w-4.5 h-4.5" /> },
      { label: "Payments", path: "/admin/payments", icon: <CreditCard className="w-4.5 h-4.5" /> },
      { label: "Backup & Export", path: "/admin/backup", icon: <Folder className="w-4.5 h-4.5" /> },
    ],
  },
  {
    group: "Content",
    items: [
      { label: "Offers", path: "/admin/offers", icon: <Tag className="w-4.5 h-4.5" /> },
      { label: "Referrals", path: "/admin/referrals", icon: <Gift className="w-4.5 h-4.5" /> },
    ],
  },
];

const CLIENT_NAV = [
  {
    group: "Main",
    items: [
      { label: "Dashboard", path: "/client/dashboard", icon: <LayoutDashboard className="w-4.5 h-4.5" /> },
      { label: "Services", path: "/client/services", icon: <Layers className="w-4.5 h-4.5" /> },
      { label: "Subscriptions", path: "/client/subscriptions", icon: <ClipboardList className="w-4.5 h-4.5" /> },
    ],
  },
  {
    group: "My Account",
    items: [
      { label: "My Files", path: "/client/files", icon: <Folder className="w-4.5 h-4.5" /> },
      { label: "Documents", path: "/client/versions", icon: <FileText className="w-4.5 h-4.5" /> },
      { label: "Invoices", path: "/client/invoices", icon: <Receipt className="w-4.5 h-4.5" /> },
      { label: "My Requests", path: "/client/requests", icon: <ClipboardList className="w-4.5 h-4.5" /> },
      { label: "Profile", path: "/client/profile", icon: <User className="w-4.5 h-4.5" /> },
    ],
  },
];

// ─── NavItem ──────────────────────────────────────────────────────────────────
function NavItem({ item, badge, onClose }) {
  return (
    <NavLink
      to={item.path}
      onClick={onClose}
      className={({ isActive }) =>
        `group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150
        ${isActive
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:bg-muted hover:text-foreground active:scale-95"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <div className={`flex-shrink-0 transition-colors ${isActive ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground"}`}>
            {item.icon}
          </div>
          <span className="flex-1 truncate">{item.label}</span>
          {badge > 0 && (
            <CountBadge count={badge} color="red" />
          )}
        </>
      )}
    </NavLink>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────
export default function Sidebar({ open, onClose, pendingRequests = 0 }) {
  const { userProfile } = useAuth();
  const navigate  = useNavigate();
  const sidebarRef = useRef(null);
  const isAdmin   = userProfile?.role === "admin";
  const navGroups = isAdmin ? ADMIN_NAV : CLIENT_NAV;

  // Close on outside click (mobile)
  useEffect(() => {
    const handler = (e) => {
      if (open && sidebarRef.current && !sidebarRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, onClose]);

  // Close on route change (mobile)
  const location = useLocation();
  const prevPath = useRef(location.pathname);
  useEffect(() => {
    if (location.pathname !== prevPath.current) {
      prevPath.current = location.pathname;
      if (window.innerWidth < 1024) onClose();
    }
  }, [location.pathname, onClose]);

  const initials = (userProfile?.name || "U")
    .split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-background/80 backdrop-blur-sm transition-opacity duration-300 lg:hidden
          ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        aria-hidden="true"
      />

      {/* Sidebar panel */}
      <aside
        ref={sidebarRef}
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-surface border-r border-border shadow-elevated
          flex flex-col transition-transform duration-300 ease-in-out
          ${open ? "translate-x-0" : "-translate-x-full"}
          lg:translate-x-0 lg:top-16 lg:h-[calc(100vh-4rem)] lg:shadow-none lg:z-30`}
      >
        {/* Mobile header (logo) */}
        <div className="lg:hidden flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0 bg-surface">
          <BrandLogo hideSubtitle={true} className="scale-90 origin-left" />
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-muted active:scale-95 flex items-center justify-center transition-all text-muted-foreground"
          >
            <X strokeWidth={2} className="w-4 h-4" />
          </button>
        </div>

        {/* Role badge */}
        <div className="px-4 pt-5 pb-3 flex-shrink-0">
          <div className={`flex items-center gap-2 px-3 py-2 rounded-lg ${isAdmin ? "bg-accent/10 border border-accent/20" : "bg-muted border border-border"}`}>
            <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isAdmin ? "bg-accent" : "bg-muted-foreground"}`} />
            <span className={`text-xs font-semibold uppercase tracking-wider ${isAdmin ? "text-accent" : "text-muted-foreground"}`}>
              {isAdmin ? "Admin Panel" : "Client Portal"}
            </span>
          </div>
        </div>

        {/* Nav groups — scrollable */}
        <nav className="flex-1 overflow-y-auto px-4 py-2 space-y-6 overscroll-contain pb-6">
          {navGroups.map((group) => (
            <div key={group.group}>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest mb-3 px-1">
                {group.group}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={item.path}>
                    <NavItem
                      item={item}
                      badge={item.badgeKey === "pendingRequests" ? pendingRequests : 0}
                      onClose={() => window.innerWidth < 1024 && onClose()}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom — user card */}
        <div className="flex-shrink-0 p-4 border-t border-border bg-background">
          <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-surface hover:shadow-subtle transition-shadow cursor-pointer"
            onClick={() => navigate(isAdmin ? "/admin/dashboard" : "/client/profile")}
          >
            <div
              className={`w-9 h-9 rounded-md bg-primary flex items-center justify-center text-primary-foreground font-bold text-xs flex-shrink-0 shadow-sm overflow-hidden`}
            >
              {userProfile?.photo_url ? (
                <img src={userProfile.photo_url} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">
                {userProfile?.name || "User"}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {userProfile?.phone || ""}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
