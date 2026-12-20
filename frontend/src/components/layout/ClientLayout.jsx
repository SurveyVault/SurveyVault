import { useState, useEffect } from 'react';
import { NavLink, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { collection, query, where, orderBy, limit, onSnapshot, updateDoc, doc, writeBatch } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { sortNotificationsDesc } from '../../services/notificationSort';
import { getStatusConfig } from '../../utils/helpers';
import { useSidebar } from '../../contexts/SidebarContext';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, Layers, Folder, FileText, ClipboardList, 
  User as UserIcon, Link as LinkIcon, CalculatorIcon, Menu, Bell, 
  Map as MapIcon, ChevronLeft, LogOut, CheckCheck, X, PhoneCall,
  ArrowLeft, Gift
} from 'lucide-react';
import UpdateBanner from './UpdateBanner';
import useAuth from '../../hooks/useAuth';
import BrandLogo from '../common/BrandLogo';

const NAV = [
  { to: '/client/dashboard',  label: 'Dashboard',  labelTe: 'డాష్‌బోర్డ్',  icon: <LayoutDashboard strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/services',   label: 'Services',   labelTe: 'సేవలు',         icon: <Layers strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/files',      label: 'Files',      labelTe: 'ఫైళ్లు',         icon: <Folder strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/invoice',    label: 'Invoice',    labelTe: 'ఇన్వాయిస్',      icon: <FileText strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/requests',   label: 'Requests',   labelTe: 'అభ్యర్థనలు',    icon: <ClipboardList strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/referrals',  label: 'Referrals',  labelTe: 'రిఫరల్స్',        icon: <Gift strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/vault',      label: 'Vault',      labelTe: 'వాల్ట్',         icon: <Folder strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/profile',    label: 'Profile',    labelTe: 'ప్రొఫైల్',        icon: <UserIcon strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/calculator', label: 'Calculator', labelTe: 'క్యాలిక్యులేటర్',   icon: <CalculatorIcon strokeWidth={2} className="w-5 h-5" /> },
  { to: '/client/govt-links', label: 'Govt Services', labelTe: 'ప్రభుత్వ సేవలు', icon: <LinkIcon strokeWidth={2} className="w-5 h-5" /> }
];

export default function ClientLayout() {
  console.log('[TRACE] ClientLayout: Rendering');
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  console.log(`[TRACE] ClientLayout: user=${user?.uid || 'null'}`);

  const { isCollapsed, toggleCollapse, isMobileOpen, closeMobile, toggleMobile } = useSidebar();

  const [notifications, setNotifications] = useState([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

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

  const markAsRead = async (id) => {
    try { await updateDoc(doc(db, 'notifications', id), { read: true }); } catch (e) { console.error(e); }
  };

  const markAllAsRead = async () => {
    try {
      const batch = writeBatch(db);
      notifications.filter(n => !n.read).forEach(n => {
        batch.update(doc(db, 'notifications', n.id), { read: true });
      });
      await batch.commit();
    } catch (e) { console.error(e); }
  };

  const handleClearAll = async () => {
    try {
      const batch = writeBatch(db);
      notifications.forEach(n => {
        batch.delete(doc(db, 'notifications', n.id));
      });
      await batch.commit();
    } catch (e) { console.error(e); }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleLogout = async () => {
    console.log('[TRACE] ClientLayout: handleLogout clicked');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (e) {
      console.error('[ClientLayout] Logout failed:', e);
      // Force navigation anyway
      navigate('/login', { replace: true });
    }
  };


  const statusCfg = user ? getStatusConfig(user.status) : null;
  const isNewClient = user?.status === 'new';

  const allowedForNew = ['Dashboard', 'Services', 'Requests', 'Profile', 'Referrals'];
  
  const visibleNavItems = isNewClient 
    ? NAV.filter(item => allowedForNew.includes(item.label)) 
    : NAV;

  // Bottom Nav subset for mobile
  const bottomNavItems = [
    visibleNavItems.find(n => n.label === 'Dashboard'),
    visibleNavItems.find(n => n.label === 'Services'),
    !isNewClient ? visibleNavItems.find(n => n.label === 'Files') : null,
    !isNewClient ? visibleNavItems.find(n => n.label === 'Invoice') : null,
    visibleNavItems.find(n => n.label === 'Profile'),
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-background flex font-sans">
      {console.log('[TRACE] ClientLayout: Rendering UI structure')}
      {/* ── Sidebar (Desktop + Mobile Drawer) ── */}
      {/* Mobile Backdrop */}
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
          {/* BRANDING AREA */}
          <div className={`flex flex-col items-center justify-center py-6 border-b border-border transition-all duration-300 ${isCollapsed ? 'px-2' : 'px-5'} relative`}>
            {/* Mobile Close Button */}
            <button
              onClick={closeMobile}
              className="lg:hidden absolute top-4 right-4 p-1.5 text-muted-foreground hover:bg-muted rounded-md transition-colors"
            >
              <X strokeWidth={2.5} className="w-5 h-5" />
            </button>

            <BrandLogo collapsed={isCollapsed} hideSubtitle={true} />
          </div>

          {/* User info */}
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
                    <span className={`inline-flex items-center gap-1 text-xs text-muted-foreground`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
                      {statusCfg.label}
                    </span>
                  )}
                </div>
              </button>
            </div>
          )}

          <nav className="flex-1 px-3 py-6 space-y-1.5 overflow-y-auto">
            {visibleNavItems.map(({ to, label, icon }) => (
              <NavLink key={to} to={to} onClick={closeMobile}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group ${
                    isActive
                      ? 'text-primary-foreground bg-primary shadow-sm'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  } ${isCollapsed ? 'lg:justify-center px-0' : ''}`
                }
                title={isCollapsed ? label : undefined}
              >
                <span className="shrink-0">{icon}</span>
                <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                  {label}
                </span>
              </NavLink>
            ))}
          </nav>

          {/* Bottom Actions */}
          <div className="px-3 py-4 border-t border-border space-y-2">
            <button 
              onClick={() => {
                if (window.innerWidth < 1024) closeMobile();
                else toggleCollapse();
              }}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              <ChevronLeft strokeWidth={2} className={`w-4.5 h-4.5 transition-transform duration-300 shrink-0 ${isCollapsed ? 'rotate-180' : ''}`} />
              <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'hidden' : 'block'}`}>
                {window.innerWidth < 1024 ? 'Close Menu' : 'Collapse'}
              </span>
            </button>

            <button onClick={handleLogout}
              className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-red-500 hover:bg-red-50 transition-all duration-200 ${isCollapsed ? 'lg:justify-center' : ''}`}
              title={isCollapsed ? "Sign Out" : undefined}
            >
              <LogOut strokeWidth={2} className="w-4.5 h-4.5 shrink-0" />
              <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                Sign Out
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <div className={`flex-1 flex flex-col min-h-screen min-w-0 transition-all duration-400 ease-in-out pb-20 lg:pb-0 ${isCollapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
        
        {/* Sticky Header */}
        <header 
          className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md shadow-sm border-b border-border px-4 md:px-6 flex items-center justify-between transition-all"
          style={{ paddingTop: 'max(env(safe-area-inset-top), 3rem)', paddingBottom: '1rem', minHeight: '4.5rem' }}
        >
          <div className="flex items-center gap-3 md:gap-4">
            <button onClick={toggleMobile} className="lg:hidden p-2 -ml-2 text-muted-foreground hover:bg-muted hover:text-foreground rounded-full active:scale-95 transition-all flex items-center justify-center">
              <Menu strokeWidth={2.5} className="w-5 h-5" />
            </button>
            <button
              onClick={() => navigate(-1)}
              className="p-2 text-muted-foreground hover:bg-muted hover:text-foreground rounded-full active:scale-95 transition-all flex items-center justify-center"
              title="Back"
            >
              <ArrowLeft strokeWidth={2.5} className="w-5 h-5" />
            </button>
            <div className="hidden lg:block text-sm font-semibold text-foreground capitalize">
              {location.pathname.split('/').pop().replace('-', ' ')}
            </div>
          </div>
          <div className="flex items-center gap-4 relative">
            <button 
              onClick={() => setIsNotifOpen(true)}
              className="relative w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-all active:scale-95"
            >
              <Bell strokeWidth={2} className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 bg-red-500 rounded-full border-2 border-background text-[9px] font-bold text-white flex items-center justify-center px-0.5">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Slide-over Notification Drawer */}
        <AnimatePresence>
          {isNotifOpen && (
            <div className="fixed inset-0 z-[60] overflow-hidden">
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="absolute inset-0 bg-background/80 backdrop-blur-sm" 
                onClick={() => setIsNotifOpen(false)} 
              />
              <motion.div 
                initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="absolute inset-y-0 right-0 w-full max-w-sm bg-surface shadow-2xl flex flex-col border-l border-border"
              >
                <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-muted/30">
                  <div>
                    <h2 className="text-lg font-bold text-foreground flex items-center gap-2 font-sora">
                      <Bell strokeWidth={2} className="w-5 h-5 text-primary" />
                      Notifications
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5 font-medium">{unreadCount} unread messages</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button onClick={markAllAsRead} className="text-xs font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1">
                        <CheckCheck strokeWidth={2} className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                    {notifications.length > 0 && (
                      <button onClick={handleClearAll} className="text-xs font-bold text-red-500 hover:text-red-400 transition-colors flex items-center gap-1 ml-2">
                        <X strokeWidth={2} className="w-3.5 h-3.5" />
                        Clear All
                      </button>
                    )}
                    <button onClick={() => setIsNotifOpen(false)} className="p-1.5 text-muted-foreground hover:bg-muted rounded-md transition-colors ml-2 active:scale-95">
                      <X strokeWidth={2} className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                
                <div className="flex-1 overflow-y-auto p-2 bg-background space-y-1">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
                      <Bell strokeWidth={1.5} className="w-10 h-10 mb-3 opacity-20" />
                      <p className="text-sm font-medium">No notifications yet</p>
                    </div>
                  ) : (
                    notifications.map(notif => (
                      <div 
                        key={notif.id} 
                        onClick={() => !notif.read && markAsRead(notif.id)}
                        className={`p-4 rounded-xl cursor-pointer transition-colors border ${
                          notif.read 
                            ? 'bg-transparent border-transparent hover:bg-surface' 
                            : 'bg-surface border-border shadow-subtle relative overflow-hidden'
                        }`}
                      >
                        {!notif.read && <div className="absolute top-0 left-0 bottom-0 w-1 bg-primary" />}
                        <div className="flex justify-between items-start mb-1">
                          <h4 className={`text-sm ${notif.read ? 'font-medium text-muted-foreground' : 'font-semibold text-foreground'}`}>{notif.title}</h4>
                          {notif.createdAt && (
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                              {typeof notif.createdAt.toDate === 'function' 
                                ? notif.createdAt.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                                : new Date(notif.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                            </span>
                          )}
                        </div>
                        <p className={`text-xs ${notif.read ? 'text-muted-foreground' : 'text-slate-600 font-medium'}`}>{notif.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Main Content */}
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

      {/* Mobile bottom nav (iOS style) */}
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
