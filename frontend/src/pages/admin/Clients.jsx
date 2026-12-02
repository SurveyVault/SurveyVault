import { useState, useEffect } from 'react';
import { db } from '../../services/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { Search, User, Phone, MapPin, ChevronRight, Activity, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { resolveTimestamp } from '../../utils/helpers';

const Clients = () => {
  const [clients, setClients] = useState([]);
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const q = query(collection(db, "users"), where("role", "==", "client"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const clientData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter(c => c.status !== 'deleted');
      setClients(clientData);
    });
    return () => unsubscribe();
  }, []);

  const filteredClients = clients.filter(c => {
    const matchesFilter = filter === 'All' || c.status === filter.toLowerCase();
    const matchesSearch = c.name?.toLowerCase().includes(search.toLowerCase()) || c.phone?.includes(search);
    
    let matchesDate = true;
    if (fromDate || toDate) {
      const ts = resolveTimestamp(c);
      if (fromDate) matchesDate = matchesDate && ts >= new Date(fromDate).setHours(0,0,0,0);
      if (toDate) matchesDate = matchesDate && ts <= new Date(toDate).setHours(23,59,59,999);
    }

    return matchesFilter && matchesSearch && matchesDate;
  });

  const getStatusColor = (status) => {
    switch(status) {
      case 'active': return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
      case 'in-progress': return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
      case 'inactive': return 'bg-orange-500/10 text-orange-600 border-orange-500/20';
      case 'blocked': return 'bg-red-500/10 text-red-600 border-red-500/20';
      default: return 'bg-amber-500/10 text-amber-600 border-amber-500/20'; // New status
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground font-sora tracking-tight">Client Directory</h1>
        <p className="text-muted-foreground text-sm mt-1 font-medium">Manage and view all registered clients.</p>
      </div>

      {/* Filters and Search */}
      <div className="bg-surface border border-border rounded-2xl p-4 shadow-subtle flex flex-col lg:flex-row gap-4 items-center justify-between">
        
        <div className="flex bg-muted/50 p-1 rounded-xl w-full lg:w-auto overflow-x-auto no-scrollbar">
          {['All', 'Active', 'In-Progress', 'Inactive', 'Blocked'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`shrink-0 px-4 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
                filter === f 
                  ? 'bg-background text-foreground shadow-sm' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
          <div className="flex gap-2 w-full sm:w-auto">
            <input 
              type="date" 
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="px-3 py-2 bg-background border border-border rounded-xl text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary w-full sm:w-auto"
              title="From Date"
            />
            <input 
              type="date" 
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="px-3 py-2 bg-background border border-border rounded-xl text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary w-full sm:w-auto"
              title="To Date"
            />
          </div>
          <div className="relative w-full sm:w-80 flex-shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <input
              type="text"
              placeholder="Search by name or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 bg-background border border-border rounded-xl focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm transition-all text-foreground placeholder:text-muted-foreground shadow-sm"
            />
            {search && (
              <button 
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

      </div>

      {/* Client Grid */}
      {filteredClients.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-surface border border-border rounded-2xl shadow-subtle">
          <User className="w-16 h-16 text-muted-foreground opacity-20 mb-4" />
          <p className="text-foreground font-semibold">No clients found</p>
          <p className="text-sm text-muted-foreground mt-1">Try adjusting your filters or search query.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <AnimatePresence>
            {filteredClients.map(client => (
              <motion.div 
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                key={client.id} 
                onClick={() => navigate(`/admin/client/${client.id}`)}
                className="bg-surface p-6 rounded-2xl shadow-subtle border border-border cursor-pointer hover:shadow-elevated hover:border-primary/30 transition-all group flex flex-col justify-between h-full relative overflow-hidden"
              >
                <div className="absolute -top-10 -right-10 w-32 h-32 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors" />
                
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 bg-primary/10 rounded-xl text-primary flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <User strokeWidth={2} className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-foreground text-lg truncate font-sora">{client.name || 'Unnamed Client'}</h3>
                        <span className={`inline-flex items-center text-[10px] px-2 py-0.5 rounded-md font-bold uppercase tracking-wider border mt-1 ${getStatusColor(client.status)}`}>
                          {client.status === 'active' || client.status === 'in-progress' ? <Activity className="w-3 h-3 mr-1" /> : null}
                          {client.status || 'New'}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                      <div className="w-8 h-8 rounded-lg bg-background border border-border flex items-center justify-center flex-shrink-0">
                        <Phone strokeWidth={2} className="w-4 h-4" />
                      </div>
                      <p className="font-medium">+91 {client.phone}</p>
                    </div>
                    <div className="flex items-center gap-3 text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                      <div className="w-8 h-8 rounded-lg bg-background border border-border flex items-center justify-center flex-shrink-0">
                        <MapPin strokeWidth={2} className="w-4 h-4" />
                      </div>
                      <p className="font-medium truncate">{client.land_details ? 'Details Provided' : 'No Land Details'}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-border flex items-center justify-between relative z-10">
                  <span className="text-xs font-semibold text-muted-foreground">View Details</span>
                  <ChevronRight strokeWidth={2.5} className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

export default Clients;
