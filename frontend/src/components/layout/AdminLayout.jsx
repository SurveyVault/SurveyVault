// import { useState, useEffect } from 'react';
// import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
// import { subscribeToNotifications, markNotificationRead, markAllNotificationsRead, deleteAllNotifications } from '../../services/notificationService';
// import { logoutUser } from '../../services/authService';
// import useAuth from '../../hooks/useAuth';
// import { isMasterAdmin } from '../../utils/masterAccess';
// import { useSidebar } from '../../contexts/SidebarContext';
// import {
//   LayoutDashboard, Users, ClipboardList, CreditCard, Tag,
//   Settings, Link as LinkIcon, CalculatorIcon, Menu, Bell,
//   Map as MapIcon, ChevronLeft, LogOut, CheckCheck, X, PhoneCall,
//   ArrowLeft, Contact, Gift, CalendarCheck, Folder, Calendar,
//   MessageSquare, Send, BarChart2, UserCheck, BookOpen, Cake, Star, Settings2
// } from 'lucide-react';
// import { motion, AnimatePresence } from 'framer-motion';
// import UpdateBanner from './UpdateBanner';
// import BrandLogo from '../common/BrandLogo';

// const NAV = [
//   { to: '/admin/dashboard', label: 'Dashboard', icon: <LayoutDashboard strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/clients', label: 'Clients', icon: <Users strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/team', label: 'Manage Roles', icon: <Users strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/contacts', label: 'Contacts', icon: <Contact strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/requests', label: 'Service Requests', icon: <ClipboardList strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/schedule', label: 'My Schedule', icon: <CalendarCheck strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/services', label: 'Manage Services', icon: <Settings strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/form-settings', label: 'Form Settings', icon: <Settings strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/subscriptions', label: 'Subscriptions', icon: <Calendar strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/gift-requests', label: 'Gift Requests', icon: <Gift strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/payments', label: 'Payments', icon: <CreditCard strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/backup', label: 'Backup & Export', icon: <Folder strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/govt-links', label: 'Govt Services', icon: <LinkIcon strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/call-experts', label: 'Call Experts', icon: <PhoneCall strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/offers', label: 'Offers', icon: <Tag strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/referrals', label: 'Referrals', icon: <Gift strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/calculator', label: 'Calculator', icon: <CalculatorIcon strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { type: 'section', label: 'WhatsApp' },
//   { to: '/admin/whatsapp/dashboard', label: 'WA Dashboard', icon: <BarChart2 strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/send', label: 'Send Message', icon: <Send strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/campaigns', label: 'Campaigns', icon: <MessageSquare strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/contacts', label: 'WA Contacts', icon: <UserCheck strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/templates', label: 'Templates', icon: <BookOpen strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/birthday', label: 'Birthday Auto', icon: <Cake strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/festival', label: 'Festival Auto', icon: <Star strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/logs', label: 'Message Logs', icon: <ClipboardList strokeWidth={2} className="w-4.5 h-4.5" /> },
//   { to: '/admin/whatsapp/settings', label: 'WA Settings', icon: <Settings2 strokeWidth={2} className="w-4.5 h-4.5" /> },
// ];

// export default function AdminLayout() {
//   const navigate = useNavigate();
//   const location = useLocation();
//   const { user, logout } = useAuth();
//   const canEdit = isMasterAdmin(user);
//   const MASTER_ONLY = new Set([
//     '/admin/team',
//     '/admin/services',
//     '/admin/form-settings',
//     '/admin/offers',
//     '/admin/payments',
//     '/admin/backup',
//     '/admin/subscriptions',
//     '/admin/gift-requests',
//   ]);
//   const visibleNav = NAV.filter((item) => item.type === 'section' || canEdit || !MASTER_ONLY.has(item.to));
//   const { isCollapsed, toggleCollapse, isMobileOpen, closeMobile, toggleMobile } = useSidebar();

//   const [notifications, setNotifications] = useState([]);
//   const [isNotifOpen, setIsNotifOpen] = useState(false);

//   useEffect(() => {
//     let unsubNotifs;
//     if (user?.uid) {
//       unsubNotifs = subscribeToNotifications(user.uid, setNotifications);
//     }
//     return () => {
//       if (unsubNotifs) unsubNotifs();
//     };
//   }, [user?.uid]);

//   const unreadCount = notifications.filter(n => !n.read).length;

//   const handleMarkAllRead = async () => {
//     if (!notifications.length) return;
//     const unreadIds = notifications.filter(n => !n.read).map(n => n.id);
//     await markAllNotificationsRead(unreadIds);
//   };

//   const handleClearAll = async () => {
//     if (!notifications.length) return;
//     const allIds = notifications.map(n => n.id);
//     await deleteAllNotifications(allIds);
//   };

//   const handleLogout = async () => {
//     try {
//       await logout();
//       navigate('/login', { replace: true });
//     } catch (error) {
//       console.error(error);
//     }
//   };

//   return (
//     <div className="min-h-screen bg-background flex font-sans">
//       {/* ── Sidebar (Desktop + Mobile Drawer) ── */}
//       {isMobileOpen && (
//         <div 
//           className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 lg:hidden transition-opacity"
//           onClick={closeMobile}
//         />
//       )}

//       <aside 
//         className={`fixed inset-y-0 left-0 z-50 bg-surface border-r border-border flex flex-col transition-all duration-300 ease-in-out shadow-elevated lg:shadow-none
//           ${isCollapsed ? 'lg:w-20' : 'lg:w-64'} 
//           ${isMobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}
//         `}
//       >
//         <div className="flex flex-col h-full bg-surface">
//           {/* BRANDING AREA */}
//           <div className={`flex flex-col items-center justify-center py-6 border-b border-border transition-all duration-300 w-full flex-shrink-0 ${isCollapsed ? 'px-2' : 'px-4'} relative`}>
//             {/* Mobile Close Button */}
//             <button
//               onClick={closeMobile}
//               className="lg:hidden absolute top-4 right-4 p-1.5 text-muted-foreground hover:bg-muted rounded-md transition-colors"
//             >
//               <X strokeWidth={2.5} className="w-5 h-5" />
//             </button>

//             <button onClick={() => { navigate('/admin/dashboard'); closeMobile(); }} className="flex flex-col items-center justify-center overflow-hidden">
//               <BrandLogo collapsed={isCollapsed} hideSubtitle={true} />
//             </button>
//           </div>

//           {/* User info */}
//           {user && (
//             <div className={`px-3 py-3 border-b border-border transition-all ${isCollapsed ? 'lg:px-2' : ''}`}>
//               <button 
//                 onClick={() => { navigate('/admin/profile'); closeMobile(); }}
//                 className={`w-full flex items-center gap-3 p-2.5 bg-muted/50 hover:bg-muted rounded-xl transition-colors border border-transparent hover:border-border ${isCollapsed ? 'lg:justify-center' : 'text-left'}`}
//               >
//                 <div className="w-9 h-9 rounded-md bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm flex-shrink-0 shadow-sm overflow-hidden">
//                   {user.photo_url ? (
//                     <img src={user.photo_url} alt="Profile" className="w-full h-full object-cover" />
//                   ) : (
//                     user.name?.[0]?.toUpperCase() || 'A'
//                   )}
//                 </div>
//                 <div className={`min-w-0 transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
//                   <p className="text-foreground text-sm font-semibold truncate">
//                     {user.name || 'Admin'} {user.client_id ? `(${user.client_id})` : ''}
//                   </p>
//                   <span className="inline-flex items-center gap-1 text-xs text-muted-foreground capitalize">
//                     {user.role}
//                   </span>
//                 </div>
//               </button>
//             </div>
//           )}

//           {/* Nav */}
//           <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
//             {visibleNav.map((item) => {
//               if (item.type === 'section') {
//                 return (
//                   <div
//                     key={`section-${item.label}`}
//                     className={`pt-4 pb-1 ${isCollapsed ? 'lg:hidden' : 'block'}`}
//                   >
//                     <p className="px-3 text-[9px] font-black text-muted-foreground/50 uppercase tracking-widest">
//                       {item.label}
//                     </p>
//                   </div>
//                 );
//               }
//               const { to, label, icon } = item;
//               return (
//                 <NavLink
//                   key={to}
//                   to={to}
//                   onClick={closeMobile}
//                   className={({ isActive }) =>
//                     `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
//                       isActive
//                         ? 'bg-primary text-primary-foreground shadow-sm'
//                         : 'text-muted-foreground hover:text-foreground hover:bg-muted'
//                     } ${isCollapsed ? 'lg:justify-center' : ''}`
//                   }
//                   title={isCollapsed ? label : undefined}
//                 >
//                   <span className={`shrink-0 ${isCollapsed ? '' : 'ml-1'}`}>{icon}</span>
//                   <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
//                     {label}
//                   </span>
//                 </NavLink>
//               );
//             })}
//           </nav>

//           {/* Bottom Actions */}
//           <div className="px-3 py-4 border-t border-border space-y-2 bg-surface">
//             <button
//               onClick={() => {
//                 if (window.innerWidth < 1024) closeMobile();
//                 else toggleCollapse();
//               }}
//               className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
//               title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
//             >
//               <ChevronLeft strokeWidth={2} className={`w-4.5 h-4.5 transition-transform duration-300 shrink-0 ${isCollapsed ? 'rotate-180' : ''}`} />
//               <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'hidden' : 'block'}`}>
//                 {window.innerWidth < 1024 ? 'Close Menu' : 'Collapse'}
//               </span>
//             </button>

//             <button
//               onClick={handleLogout}
//               className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-red-500 hover:bg-red-50 transition-all duration-200 ${isCollapsed ? 'lg:justify-center' : ''}`}
//               title={isCollapsed ? "Sign Out" : undefined}
//             >
//               <LogOut strokeWidth={2} className="w-4.5 h-4.5 shrink-0" />
//               <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
//                 Sign Out
//               </span>
//             </button>
//           </div>
//         </div>
//       </aside>

//       {/* ── Main Content Area ── */}
//       <div className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out pb-0 min-w-0 overflow-x-hidden ${isCollapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
        
//         {/* Sticky Header */}
//         <header 
//           className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md shadow-sm border-b border-border px-4 md:px-6 flex items-center justify-between transition-all"
//           style={{ paddingTop: 'max(env(safe-area-inset-top), 3rem)', paddingBottom: '1rem', minHeight: '4.5rem' }}
//         >
//           <div className="flex items-center gap-3 md:gap-4">
//             <button onClick={toggleMobile} className="lg:hidden p-2 -ml-2 text-muted-foreground hover:bg-muted hover:text-foreground rounded-full active:scale-95 transition-all flex items-center justify-center">
//               <Menu strokeWidth={2.5} className="w-5 h-5" />
//             </button>
//             <button
//               onClick={() => navigate(-1)}
//               className="p-2 text-muted-foreground hover:bg-muted hover:text-foreground rounded-full active:scale-95 transition-all flex items-center justify-center"
//               title="Back"
//             >
//               <ArrowLeft strokeWidth={2.5} className="w-5 h-5" />
//             </button>
//             <div className="hidden lg:block text-sm font-semibold text-foreground capitalize">
//               {location.pathname.split('/').pop().replace('-', ' ')}
//             </div>
//           </div>
//           <div className="flex items-center gap-4">
//             <button 
//               onClick={() => setIsNotifOpen(true)}
//               className="relative w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-all active:scale-95"
//             >
//               <Bell strokeWidth={2} className="w-5 h-5" />
//               {unreadCount > 0 && (
//                 <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-background"></span>
//               )}
//             </button>
//           </div>
//         </header>

//         {/* Slide-over Notification Drawer */}
//         <AnimatePresence>
//           {isNotifOpen && (
//             <div className="fixed inset-0 z-[60] overflow-hidden">
//               <motion.div 
//                 initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
//                 className="absolute inset-0 bg-background/80 backdrop-blur-sm" 
//                 onClick={() => setIsNotifOpen(false)} 
//               />
//               <motion.div 
//                 initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }}
//                 className="absolute inset-y-0 right-0 w-full max-w-sm bg-surface shadow-2xl flex flex-col border-l border-border"
//               >
//                 <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-muted/30">
//                   <div>
//                     <h2 className="text-lg font-bold text-foreground flex items-center gap-2 font-sora">
//                       <Bell strokeWidth={2} className="w-5 h-5 text-primary" />
//                       Notifications
//                     </h2>
//                     <p className="text-xs text-muted-foreground mt-0.5 font-medium">{unreadCount} unread messages</p>
//                   </div>
//                   <div className="flex items-center gap-2">
//                     {unreadCount > 0 && (
//                       <button onClick={handleMarkAllRead} className="text-xs font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1">
//                         <CheckCheck strokeWidth={2} className="w-3.5 h-3.5" />
//                         Mark all read
//                       </button>
//                     )}
//                     {notifications.length > 0 && (
//                       <button onClick={handleClearAll} className="text-xs font-bold text-red-500 hover:text-red-400 transition-colors flex items-center gap-1 ml-2">
//                         <X strokeWidth={2} className="w-3.5 h-3.5" />
//                         Clear All
//                       </button>
//                     )}
//                     <button onClick={() => setIsNotifOpen(false)} className="p-1.5 text-muted-foreground hover:bg-muted rounded-md transition-colors ml-2 active:scale-95">
//                       <X strokeWidth={2} className="w-5 h-5" />
//                     </button>
//                   </div>
//                 </div>
                
//                 <div className="flex-1 overflow-y-auto p-2 bg-background space-y-1">
//                   {notifications.length === 0 ? (
//                     <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
//                       <Bell strokeWidth={1.5} className="w-10 h-10 mb-3 opacity-20" />
//                       <p className="text-sm font-medium">No notifications yet</p>
//                     </div>
//                   ) : (
//                     notifications.map(notif => (
//                       <div 
//                         key={notif.id} 
//                         onClick={() => !notif.read && markNotificationRead(notif.id)}
//                         className={`p-4 rounded-xl cursor-pointer transition-colors border ${
//                           notif.read 
//                             ? 'bg-transparent border-transparent hover:bg-surface' 
//                             : 'bg-surface border-border shadow-subtle relative overflow-hidden'
//                         }`}
//                       >
//                         {!notif.read && <div className="absolute top-0 left-0 bottom-0 w-1 bg-primary" />}
//                         <div className="flex justify-between items-start mb-1">
//                           <h4 className={`text-sm ${notif.read ? 'font-medium text-muted-foreground' : 'font-semibold text-foreground'}`}>{notif.title}</h4>
//                           {notif.createdAt && (
//                             <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
//                               {typeof notif.createdAt.toDate === 'function' 
//                                 ? notif.createdAt.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
//                                 : new Date(notif.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
//                             </span>
//                           )}
//                         </div>
//                         <p className={`text-xs ${notif.read ? 'text-muted-foreground' : 'text-slate-600 font-medium'}`}>{notif.message}</p>
//                       </div>
//                     ))
//                   )}
//                 </div>
//               </motion.div>
//             </div>
//           )}
//         </AnimatePresence>

//         {/* Main Content */}
//         <UpdateBanner />
//         <main className="flex-1 relative overflow-x-hidden p-4 md:p-6 lg:p-8 pb-24 lg:pb-8 min-w-0">
//           <div className="max-w-7xl mx-auto min-w-0 overflow-x-hidden">
//             <Outlet context={{ user, canEdit }} />
//           </div>
//         </main>
//       </div>

//       {/* Mobile bottom nav (Admin subset) */}
//       <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md shadow-[0_-8px_30px_-15px_rgba(0,0,0,0.1)] px-2 py-2 pb-[env(safe-area-inset-bottom)] border-t border-slate-100">
//         <div className="flex justify-around items-center">
//           {[
//             { to: '/admin/dashboard', label: 'Home', icon: <LayoutDashboard strokeWidth={2} className="w-5 h-5" /> },
//             { to: '/admin/clients', label: 'Clients', icon: <Users strokeWidth={2} className="w-5 h-5" /> },
//             { to: '/admin/requests', label: 'Requests', icon: <ClipboardList strokeWidth={2} className="w-5 h-5" /> },
//             { to: '/admin/services', label: 'Services', icon: <Settings strokeWidth={2} className="w-5 h-5" /> },
//           ].map(({ to, label, icon }) => (
//             <NavLink key={to} to={to}
//               className={({ isActive }) =>
//                 `flex flex-col items-center justify-center gap-1.5 px-3 py-2 rounded-[20px] min-w-[4.5rem] transition-all duration-300 ${
//                   isActive ? 'bg-gradient-to-br from-amber-50 to-amber-100/50 text-amber-600 font-bold shadow-[0_2px_12px_rgba(245,158,11,0.15)] border border-amber-200/50 scale-[1.02]' : 'text-slate-400 font-semibold hover:text-slate-600'
//                 }`
//               }>
//               <span className="w-5 h-5 flex justify-center items-center shrink-0">{icon}</span>
//               <span className="text-[10px] tracking-wide truncate max-w-full">{label}</span>
//             </NavLink>
//           ))}
//         </div>
//       </nav>
//     </div>
//   );
// }













import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { subscribeToNotifications, markNotificationRead, markAllNotificationsRead, deleteAllNotifications } from '../../services/notificationService';
import useAuth from '../../hooks/useAuth';
import { useSidebar } from '../../contexts/SidebarContext';
import { isMasterAdmin } from '../../utils/masterAccess';
import {
  LayoutDashboard, Users, ClipboardList, CreditCard, Tag,
  Settings, Link as LinkIcon, CalculatorIcon, Menu, Bell,
  ChevronLeft, LogOut, CheckCheck, X, PhoneCall,
  ArrowLeft, Contact, Gift, CalendarCheck, Folder, Calendar,
  MessageSquare, Send, BarChart2, UserCheck, BookOpen, Cake, Star, Settings2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import UpdateBanner from './UpdateBanner';
import BrandLogo from '../common/BrandLogo';

const NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: <LayoutDashboard strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/clients', label: 'Clients', icon: <Users strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/team', label: 'Manage Roles', icon: <Users strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/contacts', label: 'Contacts', icon: <Contact strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/requests', label: 'Service Requests', icon: <ClipboardList strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/schedule', label: 'My Schedule', icon: <CalendarCheck strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/services', label: 'Manage Services', icon: <Settings strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/form-settings', label: 'Form Settings', icon: <Settings strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: <Calendar strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/gift-requests', label: 'Gift Requests', icon: <Gift strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/payments', label: 'Payments', icon: <CreditCard strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/backup', label: 'Backup & Export', icon: <Folder strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/govt-links', label: 'Govt Services', icon: <LinkIcon strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/call-experts', label: 'Call Experts', icon: <PhoneCall strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/offers', label: 'Offers', icon: <Tag strokeWidth={2} className="w-4.5 h-4.5" />, masterOnly: true },
  { to: '/admin/referrals', label: 'Referrals', icon: <Gift strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/calculator', label: 'Calculator', icon: <CalculatorIcon strokeWidth={2} className="w-4.5 h-4.5" /> },
  { type: 'section', label: 'WhatsApp' },
  { to: '/admin/whatsapp/dashboard', label: 'WA Dashboard', icon: <BarChart2 strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/send', label: 'Send Message', icon: <Send strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/campaigns', label: 'Campaigns', icon: <MessageSquare strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/contacts', label: 'WA Contacts', icon: <UserCheck strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/templates', label: 'Templates', icon: <BookOpen strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/birthday', label: 'Birthday Auto', icon: <Cake strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/festival', label: 'Festival Auto', icon: <Star strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/logs', label: 'Message Logs', icon: <ClipboardList strokeWidth={2} className="w-4.5 h-4.5" /> },
  { to: '/admin/whatsapp/settings', label: 'WA Settings', icon: <Settings2 strokeWidth={2} className="w-4.5 h-4.5" /> },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { isCollapsed, toggleCollapse, isMobileOpen, closeMobile, toggleMobile } = useSidebar();
  const [notifications, setNotifications] = useState([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const canEdit = isMasterAdmin(user);
  const visibleNav = NAV.filter((item) => item.type === 'section' || canEdit || !item.masterOnly);
  const bottomNav = [
    { to: '/admin/dashboard', label: 'Home', icon: <LayoutDashboard strokeWidth={2} className="w-5 h-5" /> },
    { to: '/admin/clients', label: 'Clients', icon: <Users strokeWidth={2} className="w-5 h-5" /> },
    { to: '/admin/requests', label: 'Requests', icon: <ClipboardList strokeWidth={2} className="w-5 h-5" /> },
    ...(canEdit ? [{ to: '/admin/services', label: 'Services', icon: <Settings strokeWidth={2} className="w-5 h-5" /> }] : []),
  ];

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

  return (
    <div className="min-h-screen bg-background flex font-sans">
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
        <div className="flex flex-col h-full bg-surface">
          <div className={`flex flex-col items-center justify-center py-6 border-b border-border transition-all duration-300 w-full flex-shrink-0 ${isCollapsed ? 'px-2' : 'px-4'} relative`}>
            <button
              onClick={closeMobile}
              className="lg:hidden absolute top-4 right-4 p-1.5 text-muted-foreground hover:bg-muted rounded-md transition-colors"
            >
              <X strokeWidth={2.5} className="w-5 h-5" />
            </button>
            <button onClick={() => { navigate('/admin/dashboard'); closeMobile(); }} className="flex flex-col items-center justify-center overflow-hidden">
              <BrandLogo collapsed={isCollapsed} hideSubtitle={true} />
            </button>
          </div>
          {user && (
            <div className={`px-3 py-3 border-b border-border transition-all ${isCollapsed ? 'lg:px-2' : ''}`}>
              <button
                onClick={() => { navigate('/admin/profile'); closeMobile(); }}
                className={`w-full flex items-center gap-3 p-2.5 bg-muted/50 hover:bg-muted rounded-xl transition-colors border border-transparent hover:border-border ${isCollapsed ? 'lg:justify-center' : 'text-left'}`}
              >
                <div className="w-9 h-9 rounded-md bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm flex-shrink-0 shadow-sm overflow-hidden">
                  {user.photo_url ? (
                    <img src={user.photo_url} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    user.name?.[0]?.toUpperCase() || 'A'
                  )}
                </div>
                <div className={`min-w-0 transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                  <p className="text-foreground text-sm font-semibold truncate">
                    {user.name || 'Admin'} {user.client_id ? `(${user.client_id})` : ''}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground capitalize">
                    {canEdit ? 'Master Admin' : user.role}
                  </span>
                </div>
              </button>
            </div>
          )}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {visibleNav.map((item) => {
              if (item.type === 'section') {
                return (
                  <div key={`section-${item.label}`} className={`pt-4 pb-1 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                    <p className="px-3 text-[9px] font-black text-muted-foreground/50 uppercase tracking-widest">
                      {item.label}
                    </p>
                  </div>
                );
              }
              const { to, label, icon } = item;
              return (
                <NavLink
                  key={to}
                  to={to}
                  onClick={closeMobile}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    } ${isCollapsed ? 'lg:justify-center' : ''}`
                  }
                  title={isCollapsed ? label : undefined}
                >
                  <span className={`shrink-0 ${isCollapsed ? '' : 'ml-1'}`}>{icon}</span>
                  <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'lg:hidden' : 'block'}`}>
                    {label}
                  </span>
                </NavLink>
              );
            })}
          </nav>
          <div className="px-3 py-4 border-t border-border space-y-2 bg-surface">
            <button
              onClick={() => {
                if (window.innerWidth < 1024) closeMobile();
                else toggleCollapse();
              }}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              <ChevronLeft strokeWidth={2} className={`w-4.5 h-4.5 transition-transform duration-300 shrink-0 ${isCollapsed ? 'rotate-180' : ''}`} />
              <span className={`whitespace-nowrap transition-all duration-200 ${isCollapsed ? 'hidden' : 'block'}`}>
                {window.innerWidth < 1024 ? 'Close Menu' : 'Collapse'}
              </span>
            </button>
            <button
              onClick={handleLogout}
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
      <div className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out pb-0 min-w-0 overflow-x-hidden ${isCollapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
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
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsNotifOpen(true)}
              className="relative w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-all active:scale-95"
            >
              <Bell strokeWidth={2} className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-background"></span>
              )}
            </button>
          </div>
        </header>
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
                      <button onClick={handleMarkAllRead} className="text-xs font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1">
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
                        onClick={() => !notif.read && markNotificationRead(notif.id)}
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
        <UpdateBanner />
        <main className="flex-1 relative overflow-x-hidden p-4 md:p-6 lg:p-8 pb-24 lg:pb-8 min-w-0">
          <div className="max-w-7xl mx-auto min-w-0 overflow-x-hidden">
            <Outlet context={{ user, canEdit }} />
          </div>
        </main>
      </div>
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md shadow-[0_-8px_30px_-15px_rgba(0,0,0,0.1)] px-2 py-2 pb-[env(safe-area-inset-bottom)] border-t border-slate-100">
        <div className="flex justify-around items-center">
          {bottomNav.map(({ to, label, icon }) => (
            <NavLink key={to} to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1.5 px-3 py-2 rounded-[20px] min-w-[4.5rem] transition-all duration-300 ${
                  isActive ? 'bg-gradient-to-br from-amber-50 to-amber-100/50 text-amber-600 font-bold shadow-[0_2px_12px_rgba(245,158,11,0.15)] border border-amber-200/50 scale-[1.02]' : 'text-slate-400 font-semibold hover:text-slate-600'
                }`
              }>
              <span className="w-5 h-5 flex justify-center items-center shrink-0">{icon}</span>
              <span className="text-[10px] tracking-wide truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}