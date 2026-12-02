import { useState, useEffect } from 'react';
import { NavLink, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { collection, query, where, orderBy, limit, onSnapshot, updateDoc, doc, writeBatch } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { sortNotificationsDesc } from '../../services/notificationSort';
import {
  countUnreadNotifications,
  getUnreadNotificationIds,
  isNotificationUnread,
} from '../../services/notificationState';
import { getStatusConfig } from '../../utils/helpers';
import { useSidebar } from '../../contexts/SidebarContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Layers, Folder, FileText, ClipboardList,
  User as UserIcon, Link as LinkIcon, Calculator as CalculatorIcon, Menu, Bell,
  ChevronLeft, LogOut, CheckCheck, X, ArrowLeft, Gift, ShieldCheck,
} from 'lucide-react';
import UpdateBanner from './UpdateBanner';
import useAuth from '../../hooks/useAuth';
import BrandLogo from '../common/BrandLogo';

const NAV_SECTIONS = [
  {
    title: 'Overview',
    items: [
      { to: '/client/dashboard', label: 'Dashboard', icon: <LayoutDashboard strokeWidth={2} className="w-5 h-5" /> },
      { to: '/client/services', label: 'Services', icon: <Layers strokeWidth={2} className="w-5 h-5" /> },
      { to: '/client/requests', label: 'My Requests', icon: <ClipboardList strokeWidth={2} className="w-5 h-5" /> },
    ],
  },
  {
    title: 'Documents',
    items: [
      { to: '/client/files', label: 'My Files', icon: <Folder strokeWidth={2} className="w-5 h-5" /> },
      { to: '/client/vault', label: 'Document Vault', icon: <ShieldCheck strokeWidth={2} className="w-5 h-5" /> },
      { to: '/client/govt-links', label: 'Govt Services', icon: <LinkIcon strokeWidth={2} className="w-5 h-5" /> },
    ],
  },
  {
    title: 'Billing & Rewards',
    items: [
      { to: '/client/invoice', label: 'Invoices', icon: <FileText strokeWidth={2} className="w-5 h-5" /> },
      { to: '/client/referrals', label: 'Referrals', icon: <Gift strokeWidth={2} className="w-5 h-5" /> },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/client/calculator', label: 'Calculator', icon: <CalculatorIcon strokeWidth={2} className="w-5 h-5" /> },
      { to: '/client/profile', label: 'Profile', icon: <UserIcon strokeWidth={2} className="w-5 h-5" /> },
    ],
  },
];

const ALLOWED_FOR_NEW = new Set([
  '/client/dashboard',
  '/client/services',
  '/client/requests',
  '/client/profile',
  '/client/referrals',
]);

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  services: 'Services',
  files: 'My Files',
  invoice: 'Invoices',
  requests: 'My Requests',
  vault: 'Document Vault',
  referrals: 'Referrals',
  profile: 'Profile',
  calculator: 'Calculator',
  'govt-links': 'Govt Services',
  subscriptions: 'Subscriptions',
  'call-experts': 'Call Experts',
  versions: 'Version History',
};

function formatNotificationDate(createdAt) {
  if (!createdAt) return '';
  const date = typeof createdAt.toDate === 'function'
    ? createdAt.toDate()
    : new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function ClientLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const { isCollapsed, toggleCollapse, isMobileOpen, closeMobile, toggleMobile } = useSidebar();

  const [notifications, setNotifications] = useState([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadOnOpen, setUnreadOnOpen] = useState(() => new Set());

  // Existing client notifications subscription (canonical query with legacy fallback).
  useEffect(() => {
    let active = true;
    let unsubNotifs = () => {};
    let fallbackUnsub = () => {};
    if (user?.uid) {
      const notifsRef = collection(db, 'notifications');
      const applyNotifs = (snap) => {
        if (!active) return;
        setNotifications(sortNotificationsDesc(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
      };
      const canonicalQuery = query(
        notifsRef,
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      unsubNotifs = onSnapshot(canonicalQuery, applyNotifs, (err) => {
        if (!active) return;
        console.error("[ClientLayout] Canonical notifications query failed:", err);
        fallbackUnsub = onSnapshot(
          query(notifsRef, where('userId', '==', user.uid), limit(50)),
          applyNotifs,
          (fallbackErr) => {
            if (!active) return;
            console.error("[ClientLayout] Notifications subscription error:", fallbackErr);
            setNotifications([]);
          }
        );
      });
    }
    return () => {
      active = false;
      unsubNotifs();
      fallbackUnsub();
    };
  }, [user?.uid]);

  const unreadCount = countUnreadNotifications(notifications);

  const markAsRead = async (id) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true, is_read: true });
    } catch (e) {
      console.error(e);
    }
  };

  const markAllAsRead = async () => {
    const unreadIds = getUnreadNotificationIds(notifications);
    if (!unreadIds.length) return;
    try {
      const batch = writeBatch(db);
      unreadIds.forEach(id => {
        batch.update(doc(db, 'notifications', id), { read: true, is_read: true });
      });
      await batch.commit();
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearAll = async () => {
    try {
      const batch = writeBatch(db);
      notifications.forEach(n => {
        batch.delete(doc(db, 'notifications', n.id));
      });
      await batch.commit();
    } catch (e) {
      console.error(e);
    }
  };

  const handleOpenNotifications = () => {
    setUnreadOnOpen(new Set(getUnreadNotificationIds(notifications)));
    setIsNotifOpen(true);
    // Opening the notification centre marks everything currently shown as read,
    // which clears the badge and stops the attention animation.
    if (unreadCount > 0) markAllAsRead();
  };

  const handleCloseNotifications = () => {
    setIsNotifOpen(false);
    setUnreadOnOpen(new Set());
  };

  const handleNotificationClick = async (notification) => {
    if (isNotificationUnread(notification)) {
      await markAsRead(notification.id);
    }
    if (
      typeof notification.link === 'string'
      && notification.link.startsWith('/')
      && notification.link !== '/'
    ) {
      handleCloseNotifications();
      navigate(notification.link);
    }
  };

  // Keep highlighting notifications that already were unread when the drawer
  // was opened, and pick up any new ones that arrive while it is open.
  useEffect(() => {
    if (!isNotifOpen) return;
    const ids = getUnreadNotificationIds(notifications);
    if (!ids.length) return;
    setUnreadOnOpen(prev => {
      const next = new Set(prev);
      let changed = false;
      ids.forEach(id => {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [isNotifOpen, notifications]);

  useEffect(() => {
    if (!isNotifOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsNotifOpen(false);
        setUnreadOnOpen(new Set());
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isNotifOpen]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (e) {
      console.error('[ClientLayout] Logout failed:', e);
      navigate('/login', { replace: true });
    }
  };

  const statusCfg = user ? getStatusConfig(user.status) : null;
  const isNewClient = user?.status === 'new';

  const visibleSections = NAV_SECTIONS
    .map(section => ({
      ...section,
      items: isNewClient
        ? section.items.filter(item => ALLOWED_FOR_NEW.has(item.to))
        : section.items,
    }))
    .filter(section => section.items.length > 0);

  const visibleNavItems = visibleSections.flatMap(section => section.items);

  const bottomNavPaths = isNewClient
    ? ['/client/dashboard', '/client/services', '/client/requests', '/client/profile']
    : ['/client/dashboard', '/client/services', '/client/files', '/client/invoice', '/client/profile'];

  const bottomNavItems = bottomNavPaths
    .map(path => visibleNavItems.find(item => item.to === path))
    .filter(Boolean);

  const pathSegment = location.pathname.split('/').filter(Boolean).pop() || 'dashboard';
  let pageTitle = PAGE_TITLES[pathSegment]
    || pathSegment.replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
  if (location.pathname.startsWith('/client/services/')) pageTitle = 'Service Details';

  return (
    <div className="min-h-screen bg-background flex font-sans">
      {/* ── Sidebar (Desktop + Mobile Drawer) ── */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          onClick={closeMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 bg-surface border-r border-border flex flex-col transition-all duration-300 ease-in-out shadow-elevated lg:shadow-none
          ${isCollapsed ? 'lg:w-20' : 'lg:w-64'}
          ${isMobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className="flex h-full flex-col overflow-hidden">
          {/* Branding */}
          <div className={`flex flex-col items-center justify-center py-5 border-b border-border transition-all duration-300 ${isCollapsed ? 'px-2' : 'px-5'} relative`}>
            <button
              onClick={closeMobile}
              className="lg:hidden absolute top-4 right-4 p-1.5 text-muted-foreground hover:bg-muted rounded-md transition-colors"
              aria-label="Close navigation"
            >
              <X strokeWidth={2.5} className="w-5 h-5" />
            </button>

            <BrandLogo collapsed={isCollapsed} hideSubtitle={true} />
          </div>

          {/* Signed-in client */}
          {user && (
            <div className={`px-3 py-3 border-b border-border transition-all ${isCollapsed ? 'lg:px-2' : ''}`}>
              <button
                onClick={() => { navigate('/client/profile'); closeMobile(); }}
                className={`w-full flex items-center gap-3 p-2.5 bg-muted/50 hover:bg-muted rounded-xl transition-colors border border-transparent hover:border-border ${isCollapsed ? 'lg:justify-center' : 'text-left'}`}
              >
                <div className="w-9 h-9 rounded-md bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm flex-shrink-0 shadow-sm overflow-hidden">
                  {user.photo_url ? (
                    <img src={user.photo_url} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    user.name?.[0]?.toUpperCase() || 'U'
                  )}
                </div>
                <div className={`min-w-0 transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                  <p className="text-foreground text-sm font-semibold truncate">
                    {user.name} {user.client_id ? `(${user.client_id})` : ''}
                  </p>
                  {statusCfg && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
                      {statusCfg.label}
                    </span>
                  )}
                </div>
              </button>
            </div>
          )}

          {/* Grouped navigation */}
          <nav className="flex-1 px-3 py-5 overflow-y-auto custom-scrollbar">
            {visibleSections.map((section, sectionIndex) => (
              <div key={section.title} className={sectionIndex > 0 ? 'mt-6' : ''}>
                <p className={`px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground/70 ${isCollapsed ? 'lg:hidden' : ''}`}>
                  {section.title}
                </p>
                {isCollapsed && sectionIndex > 0 && (
                  <div className="hidden lg:block mx-2 mb-3 border-t border-border" />
                )}
                <div className="space-y-1">
                  {section.items.map(({ to, label, icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={closeMobile}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group ${
                          isActive
                            ? 'text-primary-foreground bg-primary shadow-sm'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                        } ${isCollapsed ? 'lg:justify-center lg:px-0' : ''}`
                      }
                      title={isCollapsed ? label : undefined}
                    >
                      <span className="shrink-0">{icon}</span>
                      <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                        {label}
                      </span>
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          {/* Sidebar actions */}
          <div className="px-3 py-4 border-t border-border space-y-1.5">
            <button
              onClick={() => {
                if (window.innerWidth < 1024) closeMobile();
                else toggleCollapse();
              }}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              <ChevronLeft strokeWidth={2} className={`w-4 h-4 transition-transform duration-300 shrink-0 ${isCollapsed ? 'rotate-180' : ''}`} />
              <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'hidden' : 'block'}`}>
                {window.innerWidth < 1024 ? 'Close Menu' : 'Collapse'}
              </span>
            </button>

            <button
              onClick={handleLogout}
              className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-red-500 hover:bg-red-50 transition-all duration-200 ${isCollapsed ? 'lg:justify-center' : ''}`}
              title={isCollapsed ? "Sign Out" : undefined}
            >
              <LogOut strokeWidth={2} className="w-4 h-4 shrink-0" />
              <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                Sign Out
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 transition-all duration-400 ease-in-out pb-20 lg:pb-0 ${isCollapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>

        {/* Sticky header */}
        <header
          className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md shadow-sm border-b border-border px-4 md:px-6 flex items-center justify-between gap-3 transition-all"
          style={{ paddingTop: 'max(env(safe-area-inset-top), 3rem)', paddingBottom: '1rem', minHeight: '4.5rem' }}
        >
          <div className="flex items-center gap-2 md:gap-3 min-w-0">
            <button
              onClick={toggleMobile}
              className="lg:hidden p-2 -ml-2 text-muted-foreground hover:bg-muted hover:text-foreground rounded-full active:scale-95 transition-all flex items-center justify-center"
              aria-label="Open navigation"
            >
              <Menu strokeWidth={2.5} className="w-5 h-5" />
            </button>
            <button
              onClick={() => navigate(-1)}
              className="p-2 text-muted-foreground hover:bg-muted hover:text-foreground rounded-full active:scale-95 transition-all flex items-center justify-center"
              title="Back"
              aria-label="Go back"
            >
              <ArrowLeft strokeWidth={2.5} className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm md:text-base font-semibold text-foreground truncate">
                {pageTitle}
              </h1>
              <p className="hidden sm:block text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.14em]">
                SurveyVault Client Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 relative">
            <span className="sr-only" role="status" aria-live="polite">
              {unreadCount > 0 ? `${unreadCount} unread notifications` : 'No unread notifications'}
            </span>
            <button
              onClick={handleOpenNotifications}
              className={`relative w-10 h-10 flex items-center justify-center rounded-full border shadow-sm transition-all active:scale-95 ${
                unreadCount > 0
                  ? 'bg-surface border-red-200 text-foreground'
                  : 'bg-surface border-border text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
              aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
              aria-haspopup="dialog"
              aria-expanded={isNotifOpen}
            >
              <Bell
                strokeWidth={2}
                className={`w-5 h-5 transition-colors ${unreadCount > 0 ? 'text-foreground animate-bell-ring motion-reduce:animate-none' : ''}`}
              />
              {unreadCount > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full bg-red-500/10 animate-attention-pulse motion-reduce:animate-none"
                  />
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white rounded-full border-2 border-surface text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Slide-over notification drawer */}
        <AnimatePresence>
          {isNotifOpen && (
            <div className="fixed inset-0 z-[60] overflow-hidden">
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="absolute inset-0 bg-background/80 backdrop-blur-sm"
                onClick={handleCloseNotifications}
              />
              <motion.div
                initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="absolute inset-y-0 right-0 w-full max-w-sm bg-surface shadow-2xl flex flex-col border-l border-border"
                role="dialog"
                aria-modal="true"
                aria-labelledby="notifications-title"
              >
                <div className="px-5 py-4 border-b border-border bg-muted/30">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-primary/5 text-primary flex items-center justify-center shrink-0">
                        <Bell strokeWidth={2} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 id="notifications-title" className="text-lg font-bold text-foreground font-sora">
                          Notifications
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5 font-medium">
                          {unreadOnOpen.size > 0
                            ? `${unreadOnOpen.size} new notification${unreadOnOpen.size === 1 ? '' : 's'}`
                            : 'You are all caught up'}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleCloseNotifications}
                      className="p-1.5 text-muted-foreground hover:bg-muted rounded-md transition-colors active:scale-95 shrink-0"
                      aria-label="Close notifications"
                    >
                      <X strokeWidth={2} className="w-5 h-5" />
                    </button>
                  </div>

                  {notifications.length > 0 && (
                    <div className="flex items-center justify-end gap-4 mt-3">
                      {unreadCount > 0 && (
                        <button onClick={markAllAsRead} className="text-xs font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1">
                          <CheckCheck strokeWidth={2} className="w-3.5 h-3.5" />
                          Mark all read
                        </button>
                      )}
                      <button onClick={handleClearAll} className="text-xs font-bold text-red-500 hover:text-red-400 transition-colors flex items-center gap-1">
                        <X strokeWidth={2} className="w-3.5 h-3.5" />
                        Clear all
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-2 bg-background space-y-1">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-48 text-muted-foreground px-6 text-center">
                      <Bell strokeWidth={1.5} className="w-10 h-10 mb-3 opacity-20" />
                      <p className="text-sm font-semibold text-foreground">No notifications yet</p>
                      <p className="text-xs mt-1">Updates about your requests, documents and invoices will appear here.</p>
                    </div>
                  ) : (
                    notifications.map(notif => {
                      const isUnread = unreadOnOpen.has(notif.id) || isNotificationUnread(notif);
                      return (
                        <button
                          key={notif.id}
                          type="button"
                          onClick={() => handleNotificationClick(notif)}
                          className={`w-full text-left p-4 rounded-xl transition-colors border ${
                            isUnread
                              ? 'bg-surface border-border shadow-subtle relative overflow-hidden'
                              : 'bg-transparent border-transparent hover:bg-surface'
                          }`}
                        >
                          {isUnread && <span aria-hidden="true" className="absolute top-0 left-0 bottom-0 w-1 bg-primary" />}
                          <div className="flex justify-between items-start gap-2 mb-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <h4 className={`text-sm truncate ${isUnread ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'}`}>
                                {notif.title || 'Notification'}
                              </h4>
                              {isUnread && (
                                <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                                  New
                                </span>
                              )}
                            </div>
                            {notif.createdAt && (
                              <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                                {formatNotificationDate(notif.createdAt)}
                              </span>
                            )}
                          </div>
                          <p className={`text-xs leading-relaxed ${isUnread ? 'text-slate-600 font-medium' : 'text-muted-foreground'}`}>
                            {notif.message}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Main content */}
        <UpdateBanner />
        <main className="flex-1 relative overflow-x-hidden p-4 md:p-6 lg:p-8 pb-20 min-w-0">
          {user?.status === 'blocked' && (
            <div className="bg-red-500/10 text-red-600 border border-red-500/20 p-4 rounded-lg mb-6 text-center text-sm font-medium">
              Your account has been blocked. Your data will be deleted in 15 days. Please backup your data to save in future.
            </div>
          )}

          <div className="max-w-7xl mx-auto min-w-0 overflow-x-hidden">
            <Outlet context={{ user }} />
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md shadow-[0_-8px_30px_-15px_rgba(0,0,0,0.1)] px-2 py-2 pb-[env(safe-area-inset-bottom)] border-t border-slate-100">
        <div className="flex justify-around items-center">
          {bottomNavItems.map(({ to, label, icon }) => (
            <NavLink key={to} to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1.5 px-3 py-2 rounded-[20px] min-w-[4.5rem] transition-all duration-300 ${
                  isActive ? 'bg-gradient-to-br from-amber-50 to-amber-100/50 text-amber-600 font-bold shadow-[0_2px_12px_rgba(245,158,11,0.15)] border border-amber-200/50 scale-[1.02]' : 'text-slate-400 font-semibold hover:text-slate-600'
                }`
              }>
              <span className="w-5 h-5 flex justify-center items-center shrink-0">{icon}</span>
              <span className="text-[10px] tracking-wide truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
