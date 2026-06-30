import React, { useState, useEffect } from 'react';
import { db, functions } from '../../services/firebase';
import { collection, query, onSnapshot, updateDoc, doc, orderBy, addDoc, serverTimestamp, getDocs, deleteDoc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import {
  Phone, X, FileText, CheckCircle2, Clock,
  MapPin, Loader2, GripVertical, ChevronRight, User,
  Download, Filter, ArrowUpDown, ArrowLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDate, resolveTimestamp } from '../../utils/helpers';
import { exportToExcel } from '../../utils/exportExcel';
import { useNavigate } from 'react-router-dom';

export default function AdminServiceRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [servicesMap, setServicesMap] = useState({});
  const [updating, setUpdating] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [requestStatuses, setRequestStatuses] = useState([]);
  const [activeTab, setActiveTab] = useState('pending');
  const [subadmins, setSubadmins] = useState([]);
  const navigate = useNavigate();

  // Filtering & Sorting
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [filterStatus, setFilterStatus] = useState('all');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const snap = await getDocs(collection(db, 'services'));
        const map = {};
        snap.forEach(doc => { map[doc.id] = doc.data().label; });
        setServicesMap(map);

        const statusDoc = await getDoc(doc(db, 'settings', 'request_statuses'));
        if (statusDoc.exists() && statusDoc.data().statuses) {
          setRequestStatuses(statusDoc.data().statuses);
        } else {
          setRequestStatuses([
            { id: 'pending', label: 'Pending', color: 'amber', order: 1 },
            { id: 'contacted', label: 'Contacted', color: 'blue', order: 2 },
            { id: 'converted', label: 'Converted', color: 'emerald', order: 3 },
            { id: 'completed', label: 'Completed', color: 'blue', order: 4 },
          ]);
        }
      } catch (err) { console.error(err); }
    };
    fetchConfig();

    const q = query(collection(db, 'service_requests'), orderBy('created_at', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });

    import('firebase/firestore').then(({ where }) => {
      const sq = query(collection(db, 'users'), where('role', '==', 'subadmin'));
      onSnapshot(sq, snap => {
        setSubadmins(snap.docs.map(d => ({ id: d.id, name: d.data().name })));
      });
    });

    return () => unsub();
  }, []);

  const processedRequests = React.useMemo(() => {
    let res = [...requests];
    if (filterStatus !== 'all') res = res.filter(r => (r.status || 'pending') === filterStatus);
    res.sort((a, b) => {
      const timeA = resolveTimestamp(a);
      const timeB = resolveTimestamp(b);
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
    return res;
  }, [requests, filterStatus, sortOrder]);

  const getRequestsByStatus = (status) => processedRequests.filter(r => (r.status || 'pending') === status);

  const RequestCard = ({ req }) => (
    <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm hover:shadow-xl transition-all group flex flex-col justify-between" onClick={() => setSelectedRequest(req)}>
       <div>
          <div className="flex items-start justify-between mb-4">
             <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center font-black text-amber-600 text-xl uppercase">{req.clientName?.[0] || 'R'}</div>
             <span className="text-[9px] font-black uppercase px-2 py-1 rounded border bg-amber-50 text-amber-600 border-amber-100">{req.status || 'PENDING'}</span>
          </div>
          <h3 className="font-bold text-slate-900 text-lg line-clamp-1">{req.clientName || req.client_name}</h3>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">{servicesMap[req.service_type || req.serviceType] || 'General Survey'}</p>
       </div>
       <div className="mt-5 pt-4 border-t border-slate-50 flex items-center gap-2">
          <button className="flex-1 py-2.5 bg-slate-50 text-slate-700 font-black text-[10px] uppercase tracking-widest rounded-xl hover:bg-slate-100 transition-colors">Details</button>
          <a href={`tel:+91${req.phone}`} onClick={e => e.stopPropagation()} className="p-2.5 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors"><Phone size={16}/></a>
       </div>
    </div>
  );

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
           <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
           <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase">Requests</h1>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Service Pipeline</p>
           </div>
        </div>
        <button onClick={() => exportToExcel(processedRequests, 'service_requests')} className="bg-emerald-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-600/20">
          <Download size={18} /> Export
        </button>
      </div>

      {/* Tabs - Scroll Free */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-100 rounded-2xl w-fit max-w-full">
         <button onClick={() => setFilterStatus('all')} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${filterStatus === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>All</button>
         {requestStatuses.map(s => (
           <button key={s.id} onClick={() => setFilterStatus(s.id)} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${filterStatus === s.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{s.label}</button>
         ))}
      </div>

      {/* List - Scroll Free Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? [...Array(6)].map((_, i) => <div key={i} className="h-40 bg-slate-100 rounded-3xl animate-pulse" />) :
         processedRequests.map(req => <RequestCard key={req.id} req={req} />)
        }
      </div>

      {/* Modal - Centered */}
      <AnimatePresence>
        {selectedRequest && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl relative flex flex-col animate-fade-in-up max-h-[90vh]">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0 rounded-t-3xl">
                   <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">Request Details</h3>
                   <button onClick={() => setSelectedRequest(null)} className="text-slate-400"><X size={20}/></button>
                </div>
                <div className="p-6 space-y-6 overflow-y-auto overflow-x-hidden no-scrollbar">
                   <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                      <div className="flex justify-between border-b border-slate-200 pb-3">
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Client Name</span>
                         <span className="text-sm font-bold text-slate-900">{selectedRequest.clientName || selectedRequest.client_name}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-3">
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Service</span>
                         <span className="text-sm font-bold text-slate-900">{servicesMap[selectedRequest.service_type || selectedRequest.serviceType] || 'General Survey'}</span>
                      </div>
                      <div className="flex justify-between">
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</span>
                         <span className="text-sm font-black text-amber-600 uppercase tracking-wider">{selectedRequest.status || 'PENDING'}</span>
                      </div>
                   </div>

                   {selectedRequest.applicationDetails && (
                     <div className="space-y-3">
                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Application Information</h4>
                        <div className="grid grid-cols-2 gap-3">
                           {Object.entries(selectedRequest.applicationDetails).map(([k,v]) => (
                             <div key={k} className="p-3 bg-white border border-slate-100 rounded-xl">
                                <span className="text-[9px] font-bold text-slate-400 uppercase block mb-1">{k.replace(/_/g, ' ')}</span>
                                <span className="text-xs font-bold text-slate-700 truncate block">{v}</span>
                             </div>
                           ))}
                        </div>
                     </div>
                   )}
                </div>
                <div className="p-4 border-t border-slate-100 bg-slate-50 flex gap-3">
                   <a href={`tel:+91${selectedRequest.phone}`} className="flex-1 bg-primary text-white font-black py-3 rounded-xl text-center uppercase text-[10px] tracking-widest shadow-lg">Call Client</a>
                   <button onClick={() => setSelectedRequest(null)} className="px-6 py-3 bg-white border border-slate-200 text-slate-500 font-bold rounded-xl text-[10px] uppercase tracking-widest">Close</button>
                </div>
             </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
