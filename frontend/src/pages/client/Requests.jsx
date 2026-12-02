import { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { subscribeToClientRequests } from '../../services/requestService';
import { resolveTimestamp } from '../../utils/helpers';
import { exportToExcel } from '../../utils/exportExcel';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import ServiceRequestModal from '../../components/client/ServiceRequestModal';
import { 
  ArrowLeft, Plus, FileText, ChevronDown, 
  CheckCircle2, Clock, MapPin, Search, AlertCircle, Download, ArrowUpDown, Eye
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Requests() {
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [servicesMap, setServicesMap] = useState({});
  const [requestStatuses, setRequestStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [expandedReq, setExpandedReq] = useState(null);
  const [limitCount, setLimitCount] = useState(50);
  
  // Date and sort filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const snap = await getDocs(collection(db, 'services'));
        const map = {};
        snap.forEach(doc => {
          map[doc.id] = { ...doc.data(), id: doc.id };
        });
        setServicesMap(map);

        const statusDoc = await getDoc(doc(db, 'settings', 'request_statuses'));
        if (statusDoc.exists() && statusDoc.data().statuses) {
          setRequestStatuses(statusDoc.data().statuses);
        } else {
          setRequestStatuses([
            { id: 'pending', label: 'Pending', color: 'amber', order: 1 },
            { id: 'contacted', label: 'Contacted', color: 'blue', order: 2 },
            { id: 'converted', label: 'Converted', color: 'emerald', order: 3 },
            { id: 'rejected', label: 'Rejected', color: 'red', order: 4 },
          ]);
        }
      } catch (err) {
        console.error('Error fetching config', err);
      }
    };
    fetchConfig();
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    let unsub = () => {};
    const timer = setTimeout(() => {
      unsub = subscribeToClientRequests(user.uid, limitCount, (data) => {
        setRequests(data);
        setLoading(false);
      });
    }, 50);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [user?.uid, limitCount]);

  const FILTERS = ['all', ...requestStatuses.map(s => s.id)];
  const filtered = requests.filter((r) => {
    if (r.service_type === 'call_experts' || r.serviceType === 'call_experts') return false;
    if (filter !== 'all' && r.status !== filter) return false;
    if (fromDate && resolveTimestamp(r) < new Date(fromDate).getTime()) return false;
    if (toDate && resolveTimestamp(r) > new Date(toDate).setHours(23,59,59,999)) return false;
    return true;
  }).sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') {
      const nameA = (a.service_type || a.serviceType || '').toLowerCase();
      const nameB = (b.service_type || b.serviceType || '').toLowerCase();
      cmp = nameA.localeCompare(nameB);
    } else if (sortBy === 'id') {
      cmp = (a.id || '').localeCompare(b.id || '');
    } else if (sortBy === 'time') {
      const timeA = new Date(resolveTimestamp(a));
      const timeB = new Date(resolveTimestamp(b));
      cmp = (timeA.getHours() * 60 + timeA.getMinutes()) - (timeB.getHours() * 60 + timeB.getMinutes());
    } else {
      cmp = resolveTimestamp(a) - resolveTimestamp(b);
    }
    return sortOrder === 'desc' ? -cmp : cmp;
  });

  const getServiceLabel = (id) => servicesMap[id]?.label || id;

  const handleExportExcel = () => {
    if (filtered.length === 0) return alert("No requests to export");
    const rows = filtered.map(req => ({
      "Request ID": req.id,
      "Service": getServiceLabel(req.service_type || req.serviceType),
      "Date": new Date(resolveTimestamp(req)).toLocaleString('en-IN'),
      "Status": req.status || 'pending',
      "Token Amount": req.token_amount || 500,
      "Message": req.message || ''
    }));
    exportToExcel(rows, `my_requests_${new Date().toISOString().split('T')[0]}`);
  };

  const getStatusCfg = (statusId) => {
    const s = requestStatuses.find(x => x.id === statusId) || { id: statusId, label: statusId, color: 'slate' };
    return {
      label: s.label,
      bg: `bg-${s.color}-500/10`,
      border: `border-${s.color}-500/20`,
      color: `text-${s.color}-600`,
      dot: `bg-${s.color}-500`
    };
  };

  return (
    <div className="px-4 lg:px-8 py-6 max-w-4xl mx-auto pb-24">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-sm mb-6 transition-colors font-medium">
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground font-sora tracking-tight mb-1">My Requests</h1>
          <p className="text-muted-foreground text-sm font-medium">మీ అభ్యర్థనలు · {requests.length} total</p>
        </div>
        <button onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground font-bold rounded-xl text-sm hover:bg-primary/90 transition-all shadow-sm">
          <Plus strokeWidth={2.5} className="w-4 h-4" />
          New Request
        </button>
      </div>

      {/* Stats bar */}
      {requests.length > 0 && requestStatuses.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          {requestStatuses.map((st) => {
            const count = requests.filter((r) => r.status === st.id).length;
            const cfg = getStatusCfg(st.id);
            return (
              <div key={st.id} className={`p-4 rounded-2xl border ${cfg.bg} ${cfg.border} bg-opacity-30 backdrop-blur-sm flex flex-col justify-center`}>
                <p className={`text-2xl font-bold font-sora ${cfg.color}`}>{count}</p>
                <p className={`text-[10px] font-bold uppercase tracking-wider mt-1 ${cfg.color} opacity-80`}>{cfg.label}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Filters & toolbar */}
      <div className="mb-6 space-y-3">
        {/* Status filters — scrolls only on small screens, evenly spaced on desktop */}
        <div className="flex items-center gap-2 overflow-x-auto -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {FILTERS.map((f) => {
            const label = f === 'all'
              ? 'All'
              : requestStatuses.find(s => s.id === f)?.label || f;
            const isActive = filter === f;
            return (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={isActive}
                className={`inline-flex h-9 min-w-[88px] shrink-0 items-center justify-center truncate whitespace-nowrap rounded-xl border px-4 text-xs font-bold capitalize shadow-sm transition-all sm:min-w-0 sm:flex-1 ${
                  isActive
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-surface text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Date range, sort and export */}
        <div className="rounded-2xl border border-border bg-surface p-3 shadow-subtle">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-wider text-muted-foreground lg:inline">
                Date range
              </span>
              <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3">
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => setFromDate(e.target.value)}
                  aria-label="From date"
                  className="min-w-0 flex-1 bg-transparent text-xs font-medium text-foreground outline-none"
                />
                <span className="shrink-0 text-[10px] font-semibold uppercase text-muted-foreground">to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => setToDate(e.target.value)}
                  aria-label="To date"
                  className="min-w-0 flex-1 bg-transparent text-xs font-medium text-foreground outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 md:shrink-0">
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                aria-label="Sort requests by"
                className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground outline-none transition-colors hover:bg-muted focus:border-primary/30 md:flex-none"
              >
                <option value="date">Sort by Date</option>
                <option value="time">Sort by Time</option>
                <option value="name">Sort by Name</option>
                <option value="id">Sort by ID</option>
              </select>
              <button
                onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                title={sortOrder === 'desc' ? 'Sort descending' : 'Sort ascending'}
                aria-label={sortOrder === 'desc' ? 'Sort descending' : 'Sort ascending'}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowUpDown size={16} />
              </button>
              <button
                onClick={handleExportExcel}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100"
              >
                <Download size={14} /> Export
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => <div key={i} className="h-32 bg-muted/50 rounded-2xl animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-surface border border-border rounded-3xl shadow-subtle mx-2 sm:mx-0">
          <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
            <Search className="w-8 h-8 text-muted-foreground opacity-50" />
          </div>
          <p className="text-foreground font-bold text-lg mb-1 font-sora text-center px-4">{filter === 'all' ? 'No service requests yet' : `No ${filter} requests`}</p>
          <p className="text-muted-foreground text-sm max-w-[260px] text-center font-medium">
            {filter === 'all' ? 'Book a service to get started and track its progress here.' : 'Try selecting a different filter.'}
          </p>
          {filter === 'all' && (
            <button onClick={() => setShowModal(true)}
              className="mt-6 px-6 py-3 bg-primary text-primary-foreground font-bold rounded-xl text-sm hover:bg-primary/90 transition-all shadow-sm">
              Book a Service
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <AnimatePresence>
            {filtered.map((req) => {
              const cfg = getStatusCfg(req.status);
              const isExpanded = expandedReq === req.id;
              return (
                <motion.div 
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  key={req.id} 
                  className="bg-surface border border-border rounded-2xl overflow-hidden hover:border-primary/30 transition-all shadow-subtle group"
                >
                  {/* Header (Clickable) */}
                  <div 
                    role="button"
                    tabIndex={0}
                    aria-expanded={isExpanded}
                    aria-controls={`req-details-${req.id}`}
                    onClick={() => setExpandedReq(isExpanded ? null : req.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpandedReq(isExpanded ? null : req.id); } }}
                    className="p-4 sm:p-5 cursor-pointer hover:bg-muted/30 transition-colors focus:outline-none focus:bg-muted/50"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 mb-4">
                      <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0 group-hover:scale-105 transition-transform">
                          <FileText aria-hidden="true" strokeWidth={2} className="w-5 h-5 sm:w-6 sm:h-6" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-foreground font-bold text-sm sm:text-base font-sora mb-1 truncate">{getServiceLabel(req.service_type || req.serviceType)}</p>
                          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] sm:text-xs text-muted-foreground font-medium">
                            <span className="flex items-center gap-1 whitespace-nowrap"><Clock className="w-3 sm:w-3.5 h-3 sm:h-3.5" /> {new Date(resolveTimestamp(req)).toLocaleDateString('en-IN')}</span>
                            <span className="opacity-50 hidden sm:inline">•</span>
                            <span className="font-mono bg-muted px-1 sm:px-1.5 py-0.5 rounded whitespace-nowrap">#{req.id.slice(-6).toUpperCase()}</span>
                            {!((servicesMap[req.service_type || req.serviceType]?.category || '').replace(/[^a-z0-9]/gi, '').toLowerCase().includes('realestate')) && (
                              <>
                                <span className="opacity-50 hidden sm:inline">•</span>
                                <span className="font-bold text-emerald-600 whitespace-nowrap">₹{req.token_amount || 500} Paid</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pl-14 sm:pl-0">
                        <span className={`inline-flex items-center gap-1.5 text-[10px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-md border font-bold uppercase tracking-wider flex-shrink-0 ${cfg.bg} ${cfg.border} ${cfg.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                          {cfg.label}
                        </span>
                        <ChevronDown aria-hidden="true" className={`w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground transition-transform duration-300 shrink-0 ${isExpanded ? 'rotate-180 text-foreground' : ''}`} />
                      </div>
                    </div>

                    {req.expected_completion_date && (
                      <div className="mt-4 pl-16 pr-4">
                        <div className="flex items-center gap-2 bg-blue-50 text-blue-700 px-4 py-3 rounded-xl border border-blue-100/50 shadow-sm">
                          <Clock className="w-4 h-4 shrink-0 text-blue-500" />
                          <span className="text-sm font-semibold">
                            Slot Date & Time: <span className="font-bold">{new Date(req.expected_completion_date).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                          </span>
                        </div>
                      </div>
                    )}

                    {req.message && (
                      <div className="mt-4 pl-16 pr-4">
                        <p className="text-foreground text-sm bg-background/50 rounded-xl px-4 py-3 border border-border font-medium italic break-words">
                          "{req.message}"
                        </p>
                      </div>
                    )}
                    
                    {req.status === 'contacted' && (
                      <div className="mt-4 pl-16 pr-4 flex items-center gap-2 text-blue-600 text-xs font-semibold">
                        <AlertCircle className="w-4 h-4" />
                        Admin has contacted you · Admin సంప్రదించారు
                      </div>
                    )}
                    {req.status === 'converted' && (
                      <div className="mt-4 pl-16 pr-4 flex items-center gap-2 text-emerald-600 text-xs font-semibold">
                        <CheckCircle2 className="w-4 h-4" />
                        Invoice created · Check your invoice tab
                      </div>
                    )}
                  </div>

                  {/* Expanded Details */}
                  <AnimatePresence>
                    {isExpanded && (req.applicationDetails || req.locationDetails) && (
                      <motion.div 
                        id={`req-details-${req.id}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-t border-border bg-muted/20"
                      >
                        <div className="p-6">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            {req.applicationDetails && (
                              <div>
                                <h4 className="text-[10px] font-bold text-primary uppercase tracking-widest mb-4 flex items-center gap-2 border-b border-border/50 pb-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Applicant Details
                                </h4>
                                <div className="space-y-3">
                                  {Object.entries(req.applicationDetails).map(([key, val]) => val && (
                                    <div key={key} className="flex flex-col min-w-0">
                                      <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider truncate">{key.replace(/_/g, ' ')}</span>
                                      <span className="text-sm font-semibold text-foreground break-words mt-0.5 whitespace-pre-wrap">{val}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            {req.locationDetails && (
                              <div>
                                <h4 className="text-[10px] font-bold text-primary uppercase tracking-widest mb-4 flex items-center gap-2 border-b border-border/50 pb-2">
                                  <MapPin className="w-3 h-3 text-primary" /> Location Details
                                </h4>
                                <div className="space-y-3">
                                  {Object.entries(req.locationDetails).map(([key, val]) => val && !key.startsWith('boundary_') && (
                                    <div key={key} className="flex flex-col min-w-0">
                                      <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider truncate">{key.replace(/_/g, ' ')}</span>
                                      <span className="text-sm font-semibold text-foreground break-words mt-0.5 whitespace-pre-wrap">{val}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            {req.attachments && req.attachments.length > 0 && (
                              <div>
                                <h4 className="text-[10px] font-bold text-primary uppercase tracking-widest mb-4 flex items-center gap-2 border-b border-border/50 pb-2">
                                  <FileText className="w-3 h-3 text-primary" /> Uploaded Files
                                </h4>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  {req.attachments.map((file, idx) => (
                                    <div key={idx} className="flex items-center justify-between p-3 bg-muted/50 border border-border/50 rounded-xl shadow-sm">
                                      <div className="flex items-center gap-2 overflow-hidden">
                                        <FileText size={16} className="text-muted-foreground shrink-0" />
                                        <span className="text-xs font-bold text-slate-700 truncate">{file.name}</span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <a href={file.url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="View File">
                                          <Eye size={14} />
                                        </a>
                                        <a href={file.url} download target="_blank" rel="noopener noreferrer" className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" title="Download File">
                                          <Download size={14} />
                                        </a>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Load More */}
      <div className="flex justify-center mt-8">
        <button onClick={() => setLimitCount(p => p + 50)} className="px-6 py-2.5 bg-surface text-foreground hover:bg-muted border border-border rounded-xl font-bold text-sm transition-colors shadow-sm">
          Load Older Requests
        </button>
      </div>

      {showModal && (
        <ServiceRequestModal
          user={user}
          service={null}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
}
