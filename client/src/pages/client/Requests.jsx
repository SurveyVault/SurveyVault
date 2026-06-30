import { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { subscribeToClientRequests } from '../../services/requestService';
import { formatDate, resolveTimestamp } from '../../utils/helpers';
import { exportToExcel } from '../../utils/exportExcel';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import ServiceRequestModal from '../../components/client/ServiceRequestModal';
import { 
  ArrowLeft, Plus, FileText, ChevronDown, 
  CheckCircle2, Clock, MapPin, Search, AlertCircle, Download, ArrowUpDown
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
  
  // Date and sort filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const snap = await getDocs(collection(db, 'services'));
        const map = {};
        snap.forEach(doc => {
          map[doc.id] = doc.data().label;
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
    const unsub = subscribeToClientRequests(user.uid, (data) => {
      setRequests(data);
      setLoading(false);
    });
    return () => unsub();
  }, [user?.uid]);

  const FILTERS = ['all', ...requestStatuses.map(s => s.id)];
  const filtered = requests.filter((r) => {
    if (filter !== 'all' && r.status !== filter) return false;
    if (fromDate && resolveTimestamp(r) < new Date(fromDate).getTime()) return false;
    if (toDate && resolveTimestamp(r) > new Date(toDate).setHours(23,59,59,999)) return false;
    return true;
  }).sort((a, b) => {
    const timeA = resolveTimestamp(a);
    const timeB = resolveTimestamp(b);
    return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
  });

  const getServiceLabel = (id) => servicesMap[id] || id;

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

      {/* Filter tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border capitalize shadow-sm ${
                filter === f 
                  ? 'bg-foreground text-background border-foreground' 
                  : 'bg-surface border-border text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}>
              {f === 'all' ? 'All' : requestStatuses.find(s => s.id === f)?.label || f}
            </button>
          ))}
        </div>
        
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-surface border border-border rounded-xl px-2">
            <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="text-xs px-2 py-2 bg-transparent outline-none" />
            <span className="text-muted-foreground text-xs">to</span>
            <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="text-xs px-2 py-2 bg-transparent outline-none" />
          </div>
          <button onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')} className="p-2 border border-border rounded-xl bg-surface hover:bg-muted text-muted-foreground transition-colors">
            <ArrowUpDown size={16} />
          </button>
          <button onClick={handleExportExcel} className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold rounded-xl transition-colors">
            <Download size={14} /> Export
          </button>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => <div key={i} className="h-32 bg-muted/50 rounded-2xl animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-surface border border-border rounded-3xl shadow-subtle">
          <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
            <Search className="w-8 h-8 text-muted-foreground opacity-50" />
          </div>
          <p className="text-foreground font-bold text-lg mb-1 font-sora">{filter === 'all' ? 'No service requests yet' : `No ${filter} requests`}</p>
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
                    onClick={() => setExpandedReq(isExpanded ? null : req.id)}
                    className="p-5 cursor-pointer hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0 group-hover:scale-105 transition-transform">
                          <FileText strokeWidth={2} className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-foreground font-bold text-base font-sora mb-1">{getServiceLabel(req.service_type || req.serviceType)}</p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-medium">
                            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {new Date(resolveTimestamp(req)).toLocaleDateString('en-IN')}</span>
                            <span className="opacity-50">•</span>
                            <span className="font-mono bg-muted px-1.5 py-0.5 rounded">#{req.id.slice(-6).toUpperCase()}</span>
                            <span className="opacity-50">•</span>
                            <span className="font-bold text-emerald-600">₹{req.token_amount || 500} Paid</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`inline-flex items-center gap-1.5 text-[10px] px-3 py-1.5 rounded-md border font-bold uppercase tracking-wider flex-shrink-0 ${cfg.bg} ${cfg.border} ${cfg.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                          {cfg.label}
                        </span>
                        <ChevronDown className={`w-5 h-5 text-muted-foreground transition-transform duration-300 ${isExpanded ? 'rotate-180 text-foreground' : ''}`} />
                      </div>
                    </div>

                    {req.message && (
                      <div className="mt-4 pl-16 pr-4">
                        <p className="text-foreground text-sm bg-background/50 rounded-xl px-4 py-3 border border-border font-medium italic">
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
                                    <div key={key} className="flex flex-col">
                                      <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">{key.replace(/_/g, ' ')}</span>
                                      <span className="text-sm font-semibold text-foreground break-words mt-0.5">{val}</span>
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
                                    <div key={key} className="flex flex-col">
                                      <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">{key.replace(/_/g, ' ')}</span>
                                      <span className="text-sm font-semibold text-foreground break-words mt-0.5">{val}</span>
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
