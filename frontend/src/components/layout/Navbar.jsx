import { useState, useRef, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { doc, onSnapshot, collection, query, where, orderBy, limit, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../../services/firebase";
import { sortNotificationsDesc } from "../../services/notificationSort";
import { ADMIN_REQUESTS_PATH } from "../../services/routePaths";
import { useAuth } from "../../hooks/useAuth";
import { CountBadge } from "../common/Badge";
import { Menu, Bell, LogOut, Settings, User, Map as MapIcon } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const STATUS_DOT = {
  active:       "bg-green-500",
  "in-progress":"bg-blue-500",
  new:          "bg-slate-400",
  inactive:     "bg-orange-500",
  blocked:      "bg-red-500",
};

export default function Navbar({ pendingRequests = 0, onMenuToggle, sidebarOpen }) {
  const { user, userProfile, logout } = useAuth();
  const navigate   = useNavigate();
  const location   = useLocation();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen]       = useState(false);
  const [loggingOut, setLoggingOut]     = useState(false);
  const [profile, setProfile]           = useState(userProfile || null);
  const [notifications, setNotifications] = useState([]);
  const dropdownRef = useRef(null);
  const notifRef = useRef(null);

  // Real-time profile listener
  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    let fallbackUnsub = () => {};
    const unsub = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) setProfile(snap.data());
    });

    const applyNotifs = (snap) => {
      if (!active) return;
      setNotifications(sortNotificationsDesc(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    };
    const notifsRef = collection(db, "notifications");
    const canonicalQuery = query(
      notifsRef,
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(50)
    );
    const unsubNotif = onSnapshot(canonicalQuery, applyNotifs, (err) => {
      if (!active) return;
      console.error("Canonical notifications query failed:", err);
      fallbackUnsub = onSnapshot(
        query(notifsRef, where("userId", "==", user.uid), limit(50)),
        applyNotifs,
        (fallbackErr) => {
          if (!active) return;
          console.error("Notifications subscription error:", fallbackErr);
          setNotifications([]);
        }
      );
    });

    return () => {
      active = false;
      unsub();
      unsubNotif();
      fallbackUnsub();
    };
  }, [user?.uid]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const markAsRead = async (notifId) => {
    try {
      await updateDoc(doc(db, "notifications", notifId), { read: true });
    } catch (err) { /* ignore */ }
  };

  const handleClearAll = async () => {
    if (!notifications.length) return;
    try {
      const batch = writeBatch(db);
      notifications.forEach(n => {
        batch.delete(doc(db, "notifications", n.id));
      });
      await batch.commit();
    } catch (err) { /* ignore */ }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setLoggingOut(false);
    }
  };

  const isAdmin  = profile?.role === "admin";
  const initials = (profile?.name || "U").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  const PAGE_TITLES = {
    "/admin/dashboard":       "Dashboard",
    "/admin/clients":         "Clients",
    [ADMIN_REQUESTS_PATH]:     "Service Requests",
    "/admin/offers":          "Offers",
    "/admin/payments":        "Payments",
    "/client/dashboard":      "Dashboard",
    "/client/services":       "Services",
    "/client/files":          "My Files",
    "/client/invoices":       "Invoices",
    "/client/profile":        "Profile",
    "/client/requests":       "My Requests",
  };
  const pageTitle = PAGE_TITLES[location.pathname] || Object.entries(PAGE_TITLES).find(([k]) => location.pathname.startsWith(k))?.[1] || "BHARAT LAND SURVEYORS";

  return (
    <header
      className="sticky top-0 left-0 right-0 z-40 bg-background/80 backdrop-blur-md border-b border-border shadow-subtle transition-all"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 3rem)', paddingBottom: '0.75rem' }}
    >
      <div className="h-full flex items-center justify-between px-4 sm:px-6">

        {/* Left — hamburger + title */}
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuToggle}
            className="w-9 h-9 rounded-md hover:bg-muted active:scale-95 flex items-center justify-center transition-all flex-shrink-0 lg:hidden text-foreground"
            aria-label="Toggle menu"
          >
            <Menu strokeWidth={2} className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div
              className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center cursor-pointer"
              onClick={() => navigate(isAdmin ? "/admin/dashboard" : "/client/dashboard")}
            >
              <img src="/logo.png" alt="Logo" className="w-full h-full object-contain drop-shadow-sm rounded-lg" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-foreground font-sora leading-tight">{pageTitle}</h1>
              <p className="hidden sm:block text-[10px] font-medium text-muted-foreground uppercase tracking-wider mt-0.5">BHARAT LAND SURVEYORS</p>
            </div>
          </div>
        </div>

        {/* Right — notifications + profile */}
        <div className="flex items-center gap-4">

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => {
                if (isAdmin) navigate(ADMIN_REQUESTS_PATH);
                else setNotifOpen(!notifOpen);
              }}
              className="relative w-9 h-9 rounded-md hover:bg-muted active:scale-95 flex items-center justify-center transition-all text-muted-foreground hover:text-foreground"
              aria-label="Notifications"
            >
              <Bell strokeWidth={2} className="w-5 h-5" />
              {(isAdmin ? pendingRequests > 0 : notifications.filter(n => !n.read).length > 0) && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 border border-background rounded-full"></span>
              )}
            </button>
            
            {/* Client Notifications Dropdown */}
            <AnimatePresence>
              {notifOpen && !isAdmin && (
                <motion.div 
                  initial={{ opacity: 0, y: 5, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 5, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-2 w-80 bg-surface rounded-xl border border-border shadow-elevated py-2 z-50 overflow-hidden max-h-96 flex flex-col"
                >
                  <div className="px-4 py-2.5 border-b border-border bg-surface sticky top-0 z-10 flex justify-between items-center">
                    <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
                    {notifications.length > 0 && (
                      <button onClick={handleClearAll} className="text-xs font-bold text-red-500 hover:text-red-400 transition-colors">
                        Clear All
                      </button>
                    )}
                  </div>
                  <div className="overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-sm text-muted-foreground">No new notifications</div>
                    ) : (
                      notifications.map(n => (
                        <div 
                          key={n.id} 
                          onClick={() => markAsRead(n.id)}
                          className={`px-4 py-3 border-b border-border/50 cursor-pointer transition-colors ${!n.read ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-muted'}`}
                        >
                          <div className="flex justify-between items-start gap-2 mb-1">
                            <p className={`text-sm ${!n.read ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'}`}>{n.title}</p>
                            <div className="flex items-center">
                              {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0 mt-1.5 mr-2"></span>}
                              {n.createdAt && (
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                  {typeof n.createdAt.toDate === 'function' 
                                    ? n.createdAt.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                                    : new Date(n.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Profile dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen((p) => !p)}
              className="flex items-center gap-3 pl-2 pr-2 py-1.5 rounded-md hover:bg-muted active:scale-95 transition-all"
            >
              <div className="relative flex-shrink-0">
                <div className="w-8 h-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs shadow-sm">
                  {initials}
                </div>
                <span className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-background ${STATUS_DOT[profile?.status] || "bg-slate-400"}`} />
              </div>
            </button>

            <AnimatePresence>
              {dropdownOpen && (
                <motion.div 
                  initial={{ opacity: 0, y: 5, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 5, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-2 w-56 bg-surface rounded-xl border border-border shadow-elevated py-1.5 z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-border mb-1 bg-muted/30">
                    <p className="text-sm font-semibold text-foreground truncate">{profile?.name || "User"}</p>
                    <p className="text-xs text-muted-foreground truncate">{profile?.phone || ""}</p>
                  </div>

                  <button
                    onClick={() => { navigate(isAdmin ? "/admin/dashboard" : "/client/profile"); setDropdownOpen(false); }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-left text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <User strokeWidth={2} className="w-4 h-4 text-muted-foreground" />
                    My Profile
                  </button>
                  
                  <button
                    onClick={() => setDropdownOpen(false)}
                    className="w-full flex items-center gap-3 px-4 py-2 text-left text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <Settings strokeWidth={2} className="w-4 h-4 text-muted-foreground" />
                    Settings
                  </button>

                  <div className="border-t border-border mt-1 pt-1">
                    <button
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className="w-full flex items-center gap-3 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                    >
                      <LogOut strokeWidth={2} className="w-4 h-4" />
                      {loggingOut ? "Signing out…" : "Sign Out"}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
