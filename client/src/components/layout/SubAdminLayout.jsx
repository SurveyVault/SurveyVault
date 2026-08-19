import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { subscribeToNotifications, markNotificationRead, markAllNotificationsRead, deleteAllNotifications } from '../../services/notificationService';
import { logoutUser } from '../../services/authService';
import useAuth from '../../hooks/useAuth';
import { useSidebar } from '../../contexts/SidebarContext';
import { Bell, CheckCheck, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const NAV = [
  {
    to: '/subadmin/dashboard',
    label: 'Dashboard',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    ),
  },
  {
    to: '/subadmin/referrals',
    label: 'Referrals',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
      </svg>
    ),
  },
  {
    to: '/subadmin/requests',
    label: 'Requests',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} 
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  }
];

export default function SubAdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { isCollapsed, toggleCollapse, isMobileOpen, closeMobile, toggleMobile } = useSidebar();

  const [notifications, setNotifications] = useState([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  useEffect(() => {
    let unsubNotifs;
    if (user?.uid) {
      unsubNotifs = subscribeToNotifications(user.uid, setNotifications);
    }
    return () => {
      if (unsubNotifs) unsubNotifs();
    };
  }, [user?.uid]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAllRead = async () => {
    if (!notifications.length) return;
    const unreadIds = notifications.filter(n => !n.read).map(n => n.id);
    await markAllNotificationsRead(unreadIds);
  };

  const handleClearAll = async () => {
    if (!notifications.length) return;
    const allIds = notifications.map(n => n.id);
    await deleteAllNotifications(allIds);
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      console.error(error);
    }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      {/* BRANDING AREA */}
      <div className={`flex flex-col items-center justify-center py-6 border-b border-slate-200 transition-all duration-300 w-full flex-shrink-0 ${isCollapsed ? 'px-2' : 'px-4'}`}>
        <button onClick={() => { navigate('/subadmin/dashboard'); closeMobile(); }} className="flex flex-col items-center justify-center overflow-hidden">
          <div className={`w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-indigo-500/20 transition-all duration-300 ${!isCollapsed ? 'mb-3 w-12 h-12' : ''}`}>
            <svg className={`text-white transition-all duration-300 ${!isCollapsed ? 'w-6 h-6' : 'w-5 h-5'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <div className={`flex flex-col items-center text-center transition-all duration-200 overflow-hidden ${isCollapsed ? 'opacity-0 h-0 m-0 pointer-events-none' : 'opacity-100 h-auto'}`}>
            <span className="text-sm font-extrabold text-slate-900 tracking-wide leading-tight" style={{ fontFamily: "'Sora', sans-serif" }}>
              {user?.name || 'SUB-ADMIN'} {user?.client_id ? `(${user.client_id})` : ''}
            </span>
            <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest mt-0.5">PORTAL</span>
          </div>
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={closeMobile}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              } ${isCollapsed ? 'lg:justify-center' : ''}`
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
      <div className="px-3 py-4 border-t border-slate-200 space-y-2">
        <button 
          onClick={toggleCollapse}
          className="hidden lg:flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-100 transition-all"
          title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          <svg className={`w-5 h-5 transition-transform duration-300 shrink-0 ${isCollapsed ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
          </svg>
          <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'hidden' : 'block'}`}>
            Collapse
          </span>
        </button>

        <button
          onClick={handleLogout}
          className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-slate-500 hover:text-red-500 hover:bg-red-50 transition-all duration-200 ${isCollapsed ? 'lg:justify-center' : ''}`}
          title={isCollapsed ? "Sign Out" : undefined}
        >
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
            Sign Out
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          onClick={closeMobile}
        />
      )}

      <aside 
        className={`fixed inset-y-0 left-0 z-50 bg-white border-r border-slate-200 flex flex-col transition-all duration-300 ease-in-out
          ${isCollapsed ? 'lg:w-20' : 'lg:w-64'} 
          ${isMobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <SidebarContent />
      </aside>

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out pb-0 ${isCollapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
        
        {/* Sticky Header */}
        <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200 shadow-sm px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={toggleMobile} className="lg:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 rounded-xl">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsNotifOpen(true)}
              className="relative p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-all active:scale-95"
            >
              <Bell strokeWidth={2} className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
              )}
            </button>
            <div className="hidden sm:block px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-lg uppercase tracking-wider border border-indigo-100">
              Sub-Admin Mode
            </div>
          </div>
        </header>

        {/* Slide-over Notification Drawer */}
        <AnimatePresence>
          {isNotifOpen && (
            <div className="fixed inset-0 z-[60] overflow-hidden">
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" 
                onClick={() => setIsNotifOpen(false)} 
              />
              <motion.div 
                initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="absolute inset-y-0 right-0 w-full max-w-sm bg-white shadow-2xl flex flex-col border-l border-slate-200"
              >
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 font-sora">
                      <Bell strokeWidth={2} className="w-5 h-5 text-indigo-600" />
                      Notifications
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-medium">{unreadCount} unread messages</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button onClick={handleMarkAllRead} className="text-xs font-bold text-indigo-600 hover:text-indigo-500 transition-colors flex items-center gap-1">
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
                    <button onClick={() => setIsNotifOpen(false)} className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-md transition-colors ml-2 active:scale-95">
                      <X strokeWidth={2} className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                
                <div className="flex-1 overflow-y-auto p-2 bg-slate-50 space-y-1">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-40 text-slate-400">
                      <Bell strokeWidth={1.5} className="w-10 h-10 mb-3 opacity-20" />
                      <p className="text-sm font-medium">No notifications yet</p>
                    </div>
                  ) : (
                    notifications.map(notif => (
                      <div 
                        key={notif.id} 
                        onClick={() => !notif.read && markNotificationRead(notif.id)}
                        className={`p-4 rounded-xl cursor-pointer transition-colors border ${
                          notif.read 
                            ? 'bg-transparent border-transparent hover:bg-white' 
                            : 'bg-white border-slate-200 shadow-sm relative overflow-hidden'
                        }`}
                      >
                        {!notif.read && <div className="absolute top-0 left-0 bottom-0 w-1 bg-indigo-600" />}
                        <div className="flex justify-between items-start mb-1">
                          <h4 className={`text-sm ${notif.read ? 'font-medium text-slate-500' : 'font-semibold text-slate-900'}`}>{notif.title}</h4>
                          {notif.createdAt && (
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                              {typeof notif.createdAt.toDate === 'function' 
                                ? notif.createdAt.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                                : new Date(notif.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                            </span>
                          )}
                        </div>
                        <p className={`text-xs ${notif.read ? 'text-slate-500' : 'text-slate-600 font-medium'}`}>{notif.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <main className="flex-1 relative overflow-x-hidden p-0 min-w-0">
          <Outlet context={{ user }} />
        </main>
      </div>

      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
    </div>
  );
}
