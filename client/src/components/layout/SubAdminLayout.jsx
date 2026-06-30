import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { logoutUser } from '../../services/authService';
import { useSidebar } from '../../contexts/SidebarContext';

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
  }
];

export default function SubAdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isCollapsed, toggleCollapse, isMobileOpen, closeMobile, toggleMobile } = useSidebar();

  const handleLogout = async () => {
    await logoutUser();
    navigate('/login', { replace: true });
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
            <span className="text-sm font-extrabold text-slate-900 tracking-wide leading-tight" style={{ fontFamily: "'Sora', sans-serif" }}>SUB-ADMIN</span>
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
          <div className="flex items-center gap-4">
            <div className="px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-lg uppercase tracking-wider border border-indigo-100">
              Sub-Admin Mode
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 relative overflow-x-hidden p-0">
          <div className="animate-fade-in transition-opacity duration-300">
            <Outlet />
          </div>
        </main>
      </div>

      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
    </div>
  );
}
