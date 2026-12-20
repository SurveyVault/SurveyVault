// import { useState, useEffect } from 'react';
// import { Link } from 'react-router-dom';
// import { db } from '../../services/firebase';
// import { collection, query, where, onSnapshot, orderBy, limit, doc, updateDoc } from 'firebase/firestore';
// import { getGlobalUpdates, setGlobalUpdates } from '../../services/updateService';
// import { runInactiveUserCleanup } from '../../services/cleanupService';
// import { 
//   Users, UserCheck, Clock, UserPlus, 
//   Megaphone, Check, X, Phone, ChevronRight, Activity, Bell
// } from 'lucide-react';
// import { motion } from 'framer-motion';

// function StatCard({ label, value, icon, trend, to }) {
//   const content = (
//     <div className="bg-surface border border-border rounded-2xl p-5 shadow-subtle hover:shadow-elevated transition-all group relative overflow-hidden h-full flex flex-col justify-between">
//       <div className="flex items-start justify-between mb-4 relative z-10">
//         <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
//           {icon}
//         </div>
//         {trend && (
//           <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1 bg-muted px-2 py-1 rounded-md">
//             <Activity className="w-3 h-3" /> {trend}
//           </span>
//         )}
//       </div>
//       <div className="relative z-10">
//         <p className="text-3xl font-bold text-foreground font-sora mb-1 tracking-tight">{value}</p>
//         <p className="text-sm font-medium text-muted-foreground">{label}</p>
//       </div>
//       <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors" />
//     </div>
//   );
//   return to ? <Link to={to} className="block h-full">{content}</Link> : content;
// }

// export default function AdminDashboard() {
//   const [stats, setStats] = useState({ total: 0, active: 0, inProgress: 0, newClients: 0 });
//   const [pendingRequests, setPendingRequests] = useState([]);
//   const [recentClients, setRecentClients] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [updateText, setUpdateText] = useState('');
//   const [savingUpdate, setSavingUpdate] = useState(false);

//   useEffect(() => {
//     runInactiveUserCleanup();

//     const clientsQ = query(collection(db, 'users'), where('role', '==', 'client'));
//     const u1 = onSnapshot(clientsQ, (snap) => {
//       const clients = snap.docs.map(d => d.data()).filter(c => c.status !== 'deleted');
//       setStats({
//         total: clients.length,
//         active: clients.filter(c => c.status === 'active').length,
//         inProgress: clients.filter(c => c.status === 'in-progress').length,
//         newClients: clients.filter(c => c.status === 'new').length,
//       });
      
//       const sorted = [...snap.docs]
//         .map(d => ({ id: d.id, ...d.data() }))
//         .filter(c => c.status !== 'deleted')
//         .sort((a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0))
//         .slice(0, 5);
//       setRecentClients(sorted);
//       setLoading(false);
//     });

//     const reqQ = query(
//       collection(db, 'service_requests'),
//       where('status', '==', 'pending'),
//       orderBy('created_at', 'desc'),
//       limit(5)
//     );
//     const u2 = onSnapshot(reqQ, (snap) => {
//       setPendingRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })));
//     });

//     getGlobalUpdates().then(text => setUpdateText(text || ''));

//     return () => { u1(); u2(); };
//   }, []);

//   const handleSaveUpdate = async (textToSave = updateText) => {
//     setSavingUpdate(true);
//     try {
//       await setGlobalUpdates(textToSave);
//       setUpdateText(textToSave);
//     } catch (error) {
//       console.error('Failed to save banner');
//     } finally {
//       setSavingUpdate(false);
//     }
//   };

//   const STATUS_COLORS = {
//     active: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
//     'in-progress': 'bg-blue-500/10 text-blue-600 border-blue-500/20',
//     new: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
//     inactive: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
//     blocked: 'bg-red-500/10 text-red-600 border-red-500/20',
//   };

//   if (loading) {
//     return (
//       <div className="animate-pulse space-y-8">
//         <div className="h-8 w-48 bg-muted rounded-md mb-8" />
//         <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
//           {[...Array(4)].map((_, i) => <div key={i} className="h-36 bg-muted rounded-2xl" />)}
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div className="space-y-8">
//       {/* Header */}
//       <div>
//         <h1 className="text-3xl font-bold text-foreground font-sora tracking-tight">Overview</h1>
//         <p className="text-muted-foreground text-sm mt-1 font-medium">Real-time metrics and recent activity across Bharat Land Surveyors.</p>
//       </div>

//       {/* Global Banner Update */}
//       <motion.div 
//         initial={{ opacity: 0, y: 10 }}
//         animate={{ opacity: 1, y: 0 }}
//         className="bg-accent/5 border border-accent/20 rounded-2xl p-6 relative overflow-hidden flex flex-col md:flex-row gap-6 items-start md:items-center justify-between"
//       >
//         <div className="absolute -right-12 -top-12 w-48 h-48 bg-accent/10 rounded-full blur-3xl pointer-events-none" />
        
//         <div className="flex-1 relative z-10">
//           <h2 className="text-sm font-bold text-accent flex items-center gap-2 mb-2 uppercase tracking-widest">
//             <Megaphone strokeWidth={2.5} className="w-4 h-4" />
//             Global Announcement
//           </h2>
//           <p className="text-sm text-foreground font-medium mb-4 md:mb-0">
//             Set a banner message that will scroll at the top of every page for all users.
//           </p>
//         </div>
        
//         <div className="flex gap-3 w-full md:w-auto relative z-10">
//           <input
//             type="text"
//             placeholder="e.g. System maintenance at 12 AM"
//             value={updateText}
//             onChange={(e) => setUpdateText(e.target.value)}
//             className="flex-1 md:w-80 rounded-lg border border-accent/20 px-4 py-2.5 text-sm bg-background/50 focus:bg-background focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-all placeholder:text-muted-foreground"
//           />
//           <button
//             onClick={() => handleSaveUpdate(updateText)}
//             disabled={savingUpdate}
//             className="bg-accent hover:bg-accent/90 text-accent-foreground px-5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-sm disabled:opacity-70 flex-shrink-0"
//           >
//             {savingUpdate ? 'Saving...' : 'Update'}
//           </button>
//           {updateText && (
//             <button
//               onClick={() => handleSaveUpdate('')}
//               disabled={savingUpdate}
//               className="bg-muted hover:bg-muted/80 text-foreground px-4 py-2.5 rounded-lg text-sm font-semibold transition-all flex-shrink-0"
//               title="Clear banner"
//             >
//               <X strokeWidth={2} className="w-4 h-4" />
//             </button>
//           )}
//         </div>
//       </motion.div>

//       {/* Stats Grid */}
//       <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
//         <StatCard
//           label="Total Clients"
//           value={stats.total}
//           to="/admin/clients"
//           icon={<Users strokeWidth={2} className="w-5 h-5" />}
//         />
//         <StatCard
//           label="Active Engagements"
//           value={stats.active}
//           to="/admin/clients"
//           trend="Live"
//           icon={<UserCheck strokeWidth={2} className="w-5 h-5" />}
//         />
//         <StatCard
//           label="In-Progress"
//           value={stats.inProgress}
//           to="/admin/clients"
//           trend="Working"
//           icon={<Clock strokeWidth={2} className="w-5 h-5" />}
//         />
//         <StatCard
//           label="New Leads"
//           value={stats.newClients}
//           to="/admin/clients"
//           trend="Pending"
//           icon={<UserPlus strokeWidth={2} className="w-5 h-5" />}
//         />
//       </div>

//       {/* Modular Panels */}
//       <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
//         {/* Pending Requests Panel */}
//         <div className="bg-surface border border-border rounded-2xl shadow-subtle flex flex-col overflow-hidden">
//           <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30">
//             <h2 className="text-sm font-bold text-foreground uppercase tracking-widest flex items-center gap-2">
//               <Bell strokeWidth={2.5} className="w-4 h-4 text-primary" />
//               Pending Requests
//             </h2>
//             <Link to="/admin/requests" className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group">
//               View All <ChevronRight strokeWidth={2} className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
//             </Link>
//           </div>
          
//           <div className="flex-1 p-2">
//             {pendingRequests.length === 0 ? (
//               <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
//                 <Check strokeWidth={1.5} className="w-12 h-12 mb-3 opacity-20" />
//                 <p className="text-sm font-medium">No pending requests</p>
//               </div>
//             ) : (
//               <div className="space-y-1">
//                 {pendingRequests.map(req => (
//                   <div key={req.id} className="flex items-center justify-between p-4 rounded-xl hover:bg-muted transition-colors group">
//                     <div className="min-w-0 pr-4">
//                       <p className="text-sm font-semibold text-foreground truncate">{req.client_name}</p>
//                       <p className="text-xs font-medium text-muted-foreground mt-0.5 truncate">{req.service_type}</p>
//                     </div>
//                     <div className="flex items-center gap-2 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
//                       <a href={`tel:+91${req.phone}`} className="w-8 h-8 rounded-md bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm">
//                         <Phone strokeWidth={2} className="w-3.5 h-3.5" />
//                       </a>
//                       <button 
//                         onClick={async () => {
//                           try { await updateDoc(doc(db, 'service_requests', req.id), { status: 'completed' }); } catch(err) { /* ignore */ }
//                         }}
//                         className="w-8 h-8 rounded-md bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-emerald-600 hover:border-emerald-200 transition-all shadow-sm"
//                         title="Mark Completed"
//                       >
//                         <Check strokeWidth={2.5} className="w-4 h-4" />
//                       </button>
//                     </div>
//                   </div>
//                 ))}
//               </div>
//             )}
//           </div>
//         </div>

//         {/* Recent Clients Panel */}
//         <div className="bg-surface border border-border rounded-2xl shadow-subtle flex flex-col overflow-hidden">
//           <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30">
//             <h2 className="text-sm font-bold text-foreground uppercase tracking-widest flex items-center gap-2">
//               <Users strokeWidth={2.5} className="w-4 h-4 text-primary" />
//               Recent Signups
//             </h2>
//             <Link to="/admin/clients" className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group">
//               View Directory <ChevronRight strokeWidth={2} className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
//             </Link>
//           </div>

//           <div className="flex-1 p-2">
//             {recentClients.length === 0 ? (
//               <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
//                 <Users strokeWidth={1.5} className="w-12 h-12 mb-3 opacity-20" />
//                 <p className="text-sm font-medium">No clients yet</p>
//               </div>
//             ) : (
//               <div className="space-y-1">
//                 {recentClients.map(client => (
//                   <Link key={client.id} to={`/admin/client/${client.id}`} className="flex items-center justify-between p-4 rounded-xl hover:bg-muted transition-colors group">
//                     <div className="flex items-center gap-3 min-w-0">
//                       <div className="w-9 h-9 rounded-md bg-primary/10 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
//                         {client.name?.[0]?.toUpperCase() || 'C'}
//                       </div>
//                       <div className="min-w-0">
//                         <p className="text-sm font-semibold text-foreground truncate">{client.name}</p>
//                         <p className="text-xs font-medium text-muted-foreground mt-0.5 truncate">+91 {client.phone}</p>
//                       </div>
//                     </div>
//                     <span className={`text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md font-bold border ${STATUS_COLORS[client.status] || STATUS_COLORS.new}`}>
//                       {client.status || 'new'}
//                     </span>
//                   </Link>
//                 ))}
//               </div>
//             )}
//           </div>
//         </div>

//       </div>
//     </div>
//   );
// }













import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../services/firebase';
import { collection, query, where, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { getGlobalUpdates, setGlobalUpdates } from '../../services/updateService';
import { runInactiveUserCleanup } from '../../services/cleanupService';
import {
  Users, UserCheck, Clock, UserPlus,
  Megaphone, Check, X, Phone, ChevronRight, Activity, Bell
} from 'lucide-react';
import { motion } from 'framer-motion';

const FALLBACK_STATUSES = [
  { id: 'pending', label: 'Pending', color: '#f59e0b', order: 1 },
  { id: 'contacted', label: 'Contacted', color: '#3b82f6', order: 2 },
  { id: 'converted', label: 'Converted', color: '#10b981', order: 3 },
  { id: 'completed', label: 'Completed', color: '#2563eb', order: 4 },
];

const NAMED_COLORS = {
  amber: '#f59e0b',
  blue: '#3b82f6',
  emerald: '#10b981',
  green: '#22c55e',
  red: '#ef4444',
  orange: '#f97316',
  slate: '#64748b',
};

function statusColor(color) {
  if (!color) return '#64748b';
  const value = String(color);
  if (value.startsWith('#')) return value;
  return NAMED_COLORS[value] || '#64748b';
}

function StatCard({ label, value, icon, trend, to }) {
  const content = (
    <div className="bg-surface border border-border rounded-2xl p-5 shadow-subtle hover:shadow-elevated transition-all group relative overflow-hidden h-full flex flex-col justify-between">
      <div className="flex items-start justify-between mb-4 relative z-10">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
          {icon}
        </div>
        {trend && (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1 bg-muted px-2 py-1 rounded-md">
            <Activity className="w-3 h-3" /> {trend}
          </span>
        )}
      </div>
      <div className="relative z-10">
        <p className="text-3xl font-bold text-foreground font-sora mb-1 tracking-tight">{value}</p>
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      </div>
      <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors" />
    </div>
  );
  return to ? <Link to={to} className="block h-full">{content}</Link> : content;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState({ total: 0, active: 0, inProgress: 0, newClients: 0 });
  const [allRequests, setAllRequests] = useState([]);
  const [statuses, setStatuses] = useState(FALLBACK_STATUSES);
  const [selectedStatus, setSelectedStatus] = useState('pending');
  const [recentClients, setRecentClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updateText, setUpdateText] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  useEffect(() => {
    runInactiveUserCleanup();
    const clientsQ = query(collection(db, 'users'), where('role', '==', 'client'));
    const u1 = onSnapshot(clientsQ, (snap) => {
      const clients = snap.docs.map(d => d.data()).filter(c => c.status !== 'deleted');
      setStats({
        total: clients.length,
        active: clients.filter(c => c.status === 'active').length,
        inProgress: clients.filter(c => c.status === 'in-progress').length,
        newClients: clients.filter(c => c.status === 'new').length,
      });
      const sorted = [...snap.docs]
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(c => c.status !== 'deleted')
        .sort((a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0))
        .slice(0, 5);
      setRecentClients(sorted);
      setLoading(false);
    });
    const u2 = onSnapshot(collection(db, 'service_requests'), (snap) => {
      setAllRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    const u3 = onSnapshot(doc(db, 'settings', 'request_statuses'), (snap) => {
      const list = snap.exists() ? snap.data().statuses : null;
      if (Array.isArray(list) && list.length > 0) {
        setStatuses([...list].sort((a, b) => (a.order || 0) - (b.order || 0)));
      }
    });
    getGlobalUpdates().then(text => setUpdateText(text || ''));
    return () => { u1(); u2(); u3(); };
  }, []);

  const counts = useMemo(() => {
    const map = {};
    statuses.forEach((status) => { map[status.id] = 0; });
    allRequests.forEach((req) => {
      const id = req.status || 'pending';
      map[id] = (map[id] || 0) + 1;
    });
    return map;
  }, [allRequests, statuses]);

  const maxCount = Math.max(1, ...Object.values(counts), 1);
  const selected = statuses.find((status) => status.id === selectedStatus) || statuses[0];
  const namesForStatus = allRequests
    .filter((req) => (req.status || 'pending') === (selected?.id || selectedStatus))
    .sort((a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0));
  const pendingRequests = allRequests
    .filter((req) => (req.status || 'pending') === 'pending')
    .sort((a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0))
    .slice(0, 5);
  const clientChart = [
    { label: 'Active', value: stats.active, color: '#10b981' },
    { label: 'In progress', value: stats.inProgress, color: '#3b82f6' },
    { label: 'New', value: stats.newClients, color: '#f59e0b' },
  ];
  const clientMax = Math.max(1, ...clientChart.map((row) => row.value));

  const handleSaveUpdate = async (textToSave = updateText) => {
    setSavingUpdate(true);
    try {
      await setGlobalUpdates(textToSave);
      setUpdateText(textToSave);
    } catch (error) {
      console.error('Failed to save banner');
    } finally {
      setSavingUpdate(false);
    }
  };

  const STATUS_COLORS = {
    active: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
    'in-progress': 'bg-blue-500/10 text-blue-600 border-blue-500/20',
    new: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
    inactive: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
    blocked: 'bg-red-500/10 text-red-600 border-red-500/20',
  };

  if (loading) {
    return (
      <div className="animate-pulse space-y-8">
        <div className="h-8 w-48 bg-muted rounded-md mb-8" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[...Array(4)].map((_, i) => <div key={i} className="h-36 bg-muted rounded-2xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground font-sora tracking-tight">Overview</h1>
        <p className="text-muted-foreground text-sm mt-1 font-medium">Real-time metrics and recent activity across Bharat Land Surveyors.</p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-accent/5 border border-accent/20 rounded-2xl p-6 relative overflow-hidden flex flex-col md:flex-row gap-6 items-start md:items-center justify-between"
      >
        <div className="absolute -right-12 -top-12 w-48 h-48 bg-accent/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex-1 relative z-10">
          <h2 className="text-sm font-bold text-accent flex items-center gap-2 mb-2 uppercase tracking-widest">
            <Megaphone strokeWidth={2.5} className="w-4 h-4" />
            Global Announcement
          </h2>
          <p className="text-sm text-foreground font-medium mb-4 md:mb-0">
            Set a banner message that will scroll at the top of every page for all users.
          </p>
        </div>
        <div className="flex gap-3 w-full md:w-auto relative z-10">
          <input
            type="text"
            placeholder="e.g. System maintenance at 12 AM"
            value={updateText}
            onChange={(e) => setUpdateText(e.target.value)}
            className="flex-1 md:w-80 rounded-lg border border-accent/20 px-4 py-2.5 text-sm bg-background/50 focus:bg-background focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-all placeholder:text-muted-foreground"
          />
          <button
            onClick={() => handleSaveUpdate(updateText)}
            disabled={savingUpdate}
            className="bg-accent hover:bg-accent/90 text-accent-foreground px-5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-sm disabled:opacity-70 flex-shrink-0"
          >
            {savingUpdate ? 'Saving...' : 'Update'}
          </button>
          {updateText && (
            <button
              onClick={() => handleSaveUpdate('')}
              disabled={savingUpdate}
              className="bg-muted hover:bg-muted/80 text-foreground px-4 py-2.5 rounded-lg text-sm font-semibold transition-all flex-shrink-0"
              title="Clear banner"
            >
              <X strokeWidth={2} className="w-4 h-4" />
            </button>
          )}
        </div>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard label="Total Clients" value={stats.total} to="/admin/clients" icon={<Users strokeWidth={2} className="w-5 h-5" />} />
        <StatCard label="Active Engagements" value={stats.active} to="/admin/clients" trend="Live" icon={<UserCheck strokeWidth={2} className="w-5 h-5" />} />
        <StatCard label="In-Progress" value={stats.inProgress} to="/admin/clients" trend="Working" icon={<Clock strokeWidth={2} className="w-5 h-5" />} />
        <StatCard label="New Leads" value={stats.newClients} to="/admin/clients" trend="Pending" icon={<UserPlus strokeWidth={2} className="w-5 h-5" />} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-surface border border-border rounded-2xl p-6 shadow-subtle">
          <h2 className="text-sm font-bold text-foreground uppercase tracking-widest mb-4">Request status chart</h2>
          <div className="space-y-3">
            {statuses.map((status) => {
              const count = counts[status.id] || 0;
              const width = Math.round((count / maxCount) * 100);
              return (
                <button
                  key={status.id}
                  type="button"
                  onClick={() => setSelectedStatus(status.id)}
                  className={`w-full text-left rounded-xl px-2 py-1 ${selected?.id === status.id ? 'bg-muted' : ''}`}
                >
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span>{status.label}</span>
                    <span>{count}</span>
                  </div>
                  <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: statusColor(status.color) }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        <div className="bg-surface border border-border rounded-2xl p-6 shadow-subtle">
          <h2 className="text-sm font-bold text-foreground uppercase tracking-widest mb-4">Client status chart</h2>
          <div className="space-y-3">
            {clientChart.map((row) => (
              <div key={row.label}>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span>{row.label}</span>
                  <span>{row.value}</span>
                </div>
                <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.round((row.value / clientMax) * 100)}%`, backgroundColor: row.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-2xl shadow-subtle overflow-hidden">
        <div className="px-6 py-5 border-b border-border bg-muted/30">
          <h2 className="text-sm font-bold text-foreground uppercase tracking-widest">Form setting statuses</h2>
          <p className="text-xs text-muted-foreground mt-1">Click a status to see the client names.</p>
          <div className="flex flex-wrap gap-2 mt-4">
            {statuses.map((status) => (
              <button
                key={status.id}
                type="button"
                onClick={() => setSelectedStatus(status.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border ${selected?.id === status.id ? 'text-white border-transparent' : 'bg-white text-slate-600 border-slate-200'}`}
                style={selected?.id === status.id ? { backgroundColor: statusColor(status.color) } : undefined}
              >
                {status.label} ({counts[status.id] || 0})
              </button>
            ))}
          </div>
        </div>
        <div className="p-4 space-y-2">
          {namesForStatus.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No clients in {selected?.label || 'this status'}.</p>
          ) : namesForStatus.map((req) => (
            <Link key={req.id} to={req.client_id ? `/admin/client/${req.client_id}` : '/admin/requests'} className="flex items-center justify-between p-3 rounded-xl hover:bg-muted">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{req.client_name || req.clientName || 'Client'}</p>
                <p className="text-xs text-muted-foreground truncate">{req.service_type || req.serviceType || 'Service'} · #{String(req.request_id || req.id).slice(-6)}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface border border-border rounded-2xl shadow-subtle flex flex-col overflow-hidden">
          <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30">
            <h2 className="text-sm font-bold text-foreground uppercase tracking-widest flex items-center gap-2">
              <Bell strokeWidth={2.5} className="w-4 h-4 text-primary" />
              Pending Requests
            </h2>
            <Link to="/admin/requests" className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group">
              View All <ChevronRight strokeWidth={2} className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
          <div className="flex-1 p-2">
            {pendingRequests.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
                <Check strokeWidth={1.5} className="w-12 h-12 mb-3 opacity-20" />
                <p className="text-sm font-medium">No pending requests</p>
              </div>
            ) : (
              <div className="space-y-1">
                {pendingRequests.map(req => (
                  <div key={req.id} className="flex items-center justify-between p-4 rounded-xl hover:bg-muted transition-colors group">
                    <div className="min-w-0 pr-4">
                      <p className="text-sm font-semibold text-foreground truncate">{req.client_name}</p>
                      <p className="text-xs font-medium text-muted-foreground mt-0.5 truncate">{req.service_type}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <a href={`tel:+91${req.phone}`} className="w-8 h-8 rounded-md bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm">
                        <Phone strokeWidth={2} className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={async () => {
                          try { await updateDoc(doc(db, 'service_requests', req.id), { status: 'completed' }); } catch (err) { console.error(err); }
                        }}
                        className="w-8 h-8 rounded-md bg-background border border-border flex items-center justify-center text-muted-foreground hover:text-emerald-600 hover:border-emerald-200 transition-all shadow-sm"
                        title="Mark Completed"
                      >
                        <Check strokeWidth={2.5} className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="bg-surface border border-border rounded-2xl shadow-subtle flex flex-col overflow-hidden">
          <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30">
            <h2 className="text-sm font-bold text-foreground uppercase tracking-widest flex items-center gap-2">
              <Users strokeWidth={2.5} className="w-4 h-4 text-primary" />
              Recent Signups
            </h2>
            <Link to="/admin/clients" className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group">
              View Directory <ChevronRight strokeWidth={2} className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
          <div className="flex-1 p-2">
            {recentClients.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
                <Users strokeWidth={1.5} className="w-12 h-12 mb-3 opacity-20" />
                <p className="text-sm font-medium">No clients yet</p>
              </div>
            ) : (
              <div className="space-y-1">
                {recentClients.map(client => (
                  <Link key={client.id} to={`/admin/client/${client.id}`} className="flex items-center justify-between p-4 rounded-xl hover:bg-muted transition-colors group">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-md bg-primary/10 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
                        {client.name?.[0]?.toUpperCase() || 'C'}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{client.name}</p>
                        <p className="text-xs font-medium text-muted-foreground mt-0.5 truncate">+91 {client.phone}</p>
                      </div>
                    </div>
                    <span className={`text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md font-bold border ${STATUS_COLORS[client.status] || STATUS_COLORS.new}`}>
                      {client.status || 'new'}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}