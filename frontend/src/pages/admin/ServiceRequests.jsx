import React, { useState, useEffect } from 'react';
import { db, functions, storage } from '../../services/firebase';
import { collection, query, onSnapshot, updateDoc, doc, orderBy, addDoc, serverTimestamp, getDocs, deleteDoc, getDoc, where, limit } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import {
  Phone, X, FileText, CheckCircle2, Clock,
  MapPin, Loader2, GripVertical, ChevronRight, User,
  Download, Filter, ArrowUpDown, ArrowLeft, Search, Save, Eye
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDate, resolveTimestamp } from '../../utils/helpers';
import { exportToExcel } from '../../utils/exportExcel';
import { useNavigate } from 'react-router-dom';
import { createNotification } from '../../services/notificationService';
import { sendScheduleEmail } from '../../services/emailService';
import InternalTeamChat from '../../components/shared/InternalTeamChat';
import useAuth from '../../hooks/useAuth';
import { isMasterAdmin } from '../../utils/masterAccess';

export default function AdminServiceRequests({ isSubAdmin = false }) {
  const { user } = useAuth();
  const canEdit = isMasterAdmin(user);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [limitCount, setLimitCount] = useState(100);
  const [servicesMap, setServicesMap] = useState({});
  const [updating, setUpdating] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [requestStatuses, setRequestStatuses] = useState([]);
  const [activeTab, setActiveTab] = useState('pending');
  const [subadmins, setSubadmins] = useState([]);
  const [adminNotes, setAdminNotes] = useState('');
  const [subadminSearch, setSubadminSearch] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [expectedDate, setExpectedDate] = useState('');
  const navigate = useNavigate();

  // Filtering & Sorting
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterStatus, setFilterStatus] = useState('all');

  const handleUpdateStatus = async (requestId, newStatus) => {
    if (!canEdit) return;
    try {
      await updateDoc(doc(db, 'service_requests', requestId), { status: newStatus });
      setSelectedRequest(prev => ({ ...prev, status: newStatus }));
    } catch (err) {
      console.error("Error updating status:", err);
      alert("Failed to update status");
    }
  };

  const handleAssignSubadmin = async (requestId, subadminId) => {
    if (!canEdit) return;
    try {
      await updateDoc(doc(db, 'service_requests', requestId), { assigned_subadmin_id: subadminId });
      
      // Auto-assign subadmin to the client profile as well
      const requestDoc = requests.find(r => r.id === requestId);
      const clientId = selectedRequest?.client_id || requestDoc?.client_id;
      
      if (clientId && subadminId) {
        const clientRef = doc(db, 'users', clientId);
        const clientSnap = await (await import('firebase/firestore')).getDoc(clientRef);
        if (clientSnap.exists()) {
          const currentSubAdmins = clientSnap.data().assigned_subadmins || [];
          if (!currentSubAdmins.includes(subadminId)) {
            const updatedList = [...currentSubAdmins, subadminId];
            await updateDoc(clientRef, { assigned_subadmins: updatedList });
          }
        }
      }

      if (subadminId) {
        await createNotification({
          userId: subadminId,
          title: "New Task Assigned",
          message: `You have been assigned to service request #${requestId.slice(-6).toUpperCase()}`,
          type: "task_assigned"
        });
      }

      setSelectedRequest(prev => ({ ...prev, assigned_subadmin_id: subadminId }));
      setRequests(prev => prev.map(r => r.id === requestId ? { ...r, assigned_subadmin_id: subadminId } : r));
    } catch (err) {
      console.error("Error assigning subadmin:", err);
      alert("Failed to assign subadmin");
    }
  };

  const handleUpdateNotes = async () => {
    if (!canEdit) return;
    if (!selectedRequest) return;
    try {
      await updateDoc(doc(db, 'service_requests', selectedRequest.id), { admin_notes: adminNotes });
      setSelectedRequest(prev => ({ ...prev, admin_notes: adminNotes }));
      alert("Notes saved successfully");
    } catch (err) {
      console.error("Error saving notes:", err);
      alert("Failed to save notes");
    }
  };

  const handleUpdateExpectedDate = async (newDate) => {
    if (!canEdit) return;
    if (!selectedRequest) return;
    try {
      await updateDoc(doc(db, 'service_requests', selectedRequest.id), { expected_completion_date: newDate });
      setSelectedRequest(prev => ({ ...prev, expected_completion_date: newDate }));
      setExpectedDate(newDate);

      const userId = selectedRequest.client_id || selectedRequest.userId || selectedRequest.user_id;
      if (userId) {
        await createNotification({
          userId: userId,
          title: "Service Scheduled",
          message: `Your service request has been scheduled for ${new Date(newDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`,
          type: "status_changed"
        });
      }

      if (selectedRequest.email) {
        await sendScheduleEmail(
          selectedRequest.email, 
          selectedRequest.clientName || selectedRequest.client_name, 
          newDate, 
          servicesMap[selectedRequest.service_type || selectedRequest.serviceType] || 'Service'
        );
      }

    } catch (err) {
      console.error("Error updating expected date:", err);
      alert("Failed to update expected date");
    }
  };

  const handleDeleteRequest = async (requestId) => {
    if (!canEdit) return;
    if (!window.confirm("Are you sure you want to delete this request? This action cannot be undone.")) return;
    try {
      // 1. Delete associated files in the 'files' collection and their storage objects
      const filesQ = query(collection(db, 'files'), where('request_id', '==', requestId));
      const filesSnap = await getDocs(filesQ);
      
      const deletePromises = filesSnap.docs.map(async (fileDoc) => {
        const fileData = fileDoc.data();
        if (fileData.storage_path) {
          await deleteObject(ref(storage, fileData.storage_path)).catch(e => console.error('Storage deletion failed:', e));
        }
        await deleteDoc(doc(db, 'files', fileDoc.id));
      });
      await Promise.all(deletePromises);

      // 2. Also delete any attachments embedded in the request that have a storage_path
      if (selectedRequest && selectedRequest.id === requestId && selectedRequest.attachments) {
         for (const att of selectedRequest.attachments) {
            if (att.storage_path) {
               await deleteObject(ref(storage, att.storage_path)).catch(() => {});
            }
         }
      }

      // 3. Delete the request document itself
      await deleteDoc(doc(db, 'service_requests', requestId));
      setSelectedRequest(null);
    } catch (err) {
      console.error(err);
      alert("Failed to delete request");
    }
  };

  useEffect(() => {
    if (selectedRequest) {
      setAdminNotes(selectedRequest.admin_notes || '');
      setExpectedDate(selectedRequest.expected_completion_date || '');
      setIsAssigning(false);
      setSubadminSearch('');
    }
  }, [selectedRequest?.id]);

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

    let unsubSubadmins = () => {};
    if (canEdit) {
      unsubSubadmins = onSnapshot(
        query(collection(db, 'users'), where('role', '==', 'subadmin')),
        snap => {
          setSubadmins(snap.docs.map(d => ({ id: d.id, name: d.data().name })));
        }
      );
    }
    return () => unsubSubadmins();
  }, [canEdit]);

  useEffect(() => {
    let unsub;
    const timer = setTimeout(() => {
      let q = query(collection(db, 'service_requests'), orderBy('created_at', 'desc'), limit(limitCount));
      if (isSubAdmin && user?.uid) {
        q = query(collection(db, 'service_requests'), where('assigned_subadmin_id', '==', user.uid), limit(limitCount));
      }
      unsub = onSnapshot(q, (snap) => {
        let docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (isSubAdmin) {
          docs.sort((a, b) => resolveTimestamp(b) - resolveTimestamp(a));
        }
        setRequests(docs);
        setLoading(false);
      });
    }, 50);

    return () => {
      clearTimeout(timer);
      if (unsub) unsub();
    };
  }, [limitCount, isSubAdmin, user?.uid]);

  const processedRequests = React.useMemo(() => {
    let res = [...requests].filter(r => r.service_type !== 'call_experts' && r.serviceType !== 'call_experts');
    if (filterStatus !== 'all') res = res.filter(r => (r.status || 'pending') === filterStatus);
    
    if (fromDate) {
      const fd = new Date(fromDate).setHours(0,0,0,0);
      res = res.filter(r => resolveTimestamp(r) >= fd);
    }
    if (toDate) {
      const td = new Date(toDate).setHours(23,59,59,999);
      res = res.filter(r => resolveTimestamp(r) <= td);
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      res = res.filter(r => 
        (r.clientName || r.client_name || '').toLowerCase().includes(term) ||
        (r.phone || '').toLowerCase().includes(term) ||
        r.id.toLowerCase().includes(term)
      );
    }
    res.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        const nameA = (a.clientName || a.client_name || '').toLowerCase();
        const nameB = (b.clientName || b.client_name || '').toLowerCase();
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
    return res;
  }, [requests, filterStatus, sortBy, sortOrder, searchTerm, fromDate, toDate]);

  const getRequestsByStatus = (status) => processedRequests.filter(r => (r.status || 'pending') === status);

  const RequestCard = ({ req }) => (
    <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm hover:shadow-xl transition-all group flex flex-col justify-between" onClick={() => setSelectedRequest(req)}>
       <div>
          <div className="flex items-start justify-between mb-4">
             <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center font-black text-amber-600 text-xl uppercase">{!isSubAdmin ? (req.clientName?.[0] || 'R') : 'R'}</div>
             <span className="text-[9px] font-black uppercase px-2 py-1 rounded border bg-amber-50 text-amber-600 border-amber-100">{req.status || 'PENDING'}</span>
          </div>
          <h3 className="font-bold text-slate-900 text-lg line-clamp-1">{!isSubAdmin ? (req.clientName || req.client_name) : `Request ${req.id ? '#' + req.id.slice(-6) : ''}`}</h3>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
            {servicesMap[req.service_type || req.serviceType] || 'General Survey'}
            {req.subservice && ` - ${req.subservice}`}
          </p>
          <p className="text-[10px] font-bold text-slate-400 mt-2">{(req.created_at || req.createdAt) ? formatDate(resolveTimestamp(req)) : ''}</p>
       </div>
       <div className="mt-5 pt-4 border-t border-slate-50 flex items-center gap-2">
          <button className="flex-1 py-2.5 bg-slate-50 text-slate-700 font-black text-[10px] uppercase tracking-widest rounded-xl hover:bg-slate-100 transition-colors">Details</button>
          {!isSubAdmin && <a href={`tel:+91${req.phone}`} onClick={e => e.stopPropagation()} className="p-2.5 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors"><Phone size={16}/></a>}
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
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <div className="flex gap-2 w-full sm:w-auto">
            <input 
              type="date" 
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500 w-full sm:w-auto"
              title="From Date"
            />
            <input 
              type="date" 
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500 w-full sm:w-auto"
              title="To Date"
            />
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input 
              type="text" 
              placeholder="Search ID, Name, Phone..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all shadow-sm"
            />
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="px-3 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="date">Sort by Date</option>
              <option value="time">Sort by Time</option>
              <option value="name">Sort by Name</option>
              <option value="id">Sort by ID</option>
            </select>
            <button 
              onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')} 
              className="p-3 border border-slate-200 rounded-xl bg-white hover:bg-slate-50 text-slate-700 transition-colors shrink-0"
              title="Toggle Sort Order"
            >
              <ArrowUpDown size={18} />
            </button>
          </div>
          <button onClick={() => exportToExcel(processedRequests, 'service_requests')} className="bg-emerald-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-600/20 w-full sm:w-auto">
            <Download size={18} /> Export
          </button>
        </div>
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

      <div className="flex justify-center mt-8">
        <button onClick={() => setLimitCount(p => p + 100)} className="px-6 py-2.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl font-bold text-sm transition-colors border border-slate-200 shadow-sm">
          Load Older Requests
        </button>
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
                      <div className="flex justify-between items-center border-b border-slate-200 pb-3 gap-4">
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Request ID</span>
                         <span className="text-xs font-bold text-slate-900 font-mono truncate">{selectedRequest.id}</span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 pb-3 gap-4">
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Scheduled Date</span>
                         <span className="text-sm font-bold text-slate-900 truncate">{(selectedRequest.created_at || selectedRequest.createdAt) ? formatDate(resolveTimestamp(selectedRequest)) : 'N/A'}</span>
                      </div>
                      {!isSubAdmin && (
                        <>
                          <div className="flex justify-between items-center border-b border-slate-200 pb-3 gap-4">
                             <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Client Name</span>
                             <span className="text-sm font-bold text-slate-900 truncate">{selectedRequest.clientName || selectedRequest.client_name}</span>
                          </div>
                          <div className="flex justify-between items-center border-b border-slate-200 pb-3 gap-4">
                             <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Mobile Number</span>
                             <span className="text-sm font-bold text-slate-900">+91 {selectedRequest.phone}</span>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between items-center border-b border-slate-200 pb-3 gap-4">
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Service</span>
                         <span className="text-sm font-bold text-slate-900 text-right">
                           {servicesMap[selectedRequest.service_type || selectedRequest.serviceType] || 'General Survey'}
                           {selectedRequest.subservice && ` - ${selectedRequest.subservice}`}
                         </span>
                      </div>
                      <div className="flex justify-between items-center border-b border-slate-200 pb-3 gap-4">
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Status</span>
                         {!canEdit ? (
                           <span className="text-xs font-bold text-slate-900">
                             {requestStatuses.find(s => s.id === (selectedRequest.status || 'pending'))?.label || selectedRequest.status || 'Pending'}
                           </span>
                         ) : (
                           <select
                             value={selectedRequest.status || 'pending'}
                             onChange={e => handleUpdateStatus(selectedRequest.id, e.target.value)}
                             className="text-xs font-bold bg-white border border-slate-200 rounded-lg px-2 py-1.5 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                           >
                             {requestStatuses.map(s => (
                               <option key={s.id} value={s.id}>{s.label}</option>
                             ))}
                           </select>
                         )}
                      </div>
                      {canEdit && (
                        <div className="flex justify-between items-center border-b border-slate-200 pb-3 gap-4">
                           <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Slot Date & Time</span>
                           <input 
                             type="datetime-local"
                             value={expectedDate}
                             onChange={e => handleUpdateExpectedDate(e.target.value)}
                             className="text-xs font-bold bg-white border border-slate-200 rounded-lg px-2 py-1.5 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                           />
                        </div>
                      )}
                       
                       {canEdit && (
                         <div className="flex justify-between items-center gap-4 relative">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Assigned Sub-Admin</span>
                            <div className="relative">
                           <button 
                             onClick={() => setIsAssigning(!isAssigning)}
                             className="text-xs font-bold bg-white border border-slate-200 rounded-lg px-3 py-1.5 hover:border-amber-500 transition-colors flex items-center justify-between gap-2 min-w-[160px] max-w-[200px]"
                           >
                             <span className="truncate">
                               {selectedRequest.assigned_subadmin_id 
                                 ? (subadmins.find(s => s.id === selectedRequest.assigned_subadmin_id)?.name || 'Unknown') 
                                 : 'Unassigned'}
                             </span>
                             <ChevronRight size={14} className={`text-slate-400 transition-transform ${isAssigning ? 'rotate-90' : ''}`} />
                           </button>

                           {isAssigning && (
                             <div className="absolute right-0 top-full mt-1 w-[220px] bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
                               <div className="p-2 border-b border-slate-100">
                                 <div className="relative">
                                   <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                                   <input 
                                     type="text" 
                                     placeholder="Search sub-admin..." 
                                     value={subadminSearch}
                                     onChange={e => setSubadminSearch(e.target.value)}
                                     className="w-full pl-7 pr-2 py-1.5 text-xs font-bold bg-slate-50 border-none rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                                     autoFocus
                                   />
                                 </div>
                               </div>
                               <div className="max-h-48 overflow-y-auto p-1 custom-scrollbar">
                                 <button 
                                   onClick={() => { handleAssignSubadmin(selectedRequest.id, ''); setIsAssigning(false); }}
                                   className="w-full text-left px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors"
                                 >
                                   Unassigned
                                 </button>
                                 {subadmins
                                   .filter(s => s.name.toLowerCase().includes(subadminSearch.toLowerCase()))
                                   .map(s => (
                                     <button
                                       key={s.id}
                                       onClick={() => { handleAssignSubadmin(selectedRequest.id, s.id); setIsAssigning(false); }}
                                       className={`w-full text-left px-3 py-2 text-xs font-bold rounded-lg transition-colors truncate ${selectedRequest.assigned_subadmin_id === s.id ? 'bg-amber-50 text-amber-700' : 'text-slate-700 hover:bg-slate-50'}`}
                                     >
                                       {s.name}
                                     </button>
                                 ))}
                                 {subadmins.filter(s => s.name.toLowerCase().includes(subadminSearch.toLowerCase())).length === 0 && (
                                   <div className="px-3 py-4 text-center text-xs font-bold text-slate-400">No matching sub-admins</div>
                                 )}
                               </div>
                             </div>
                            )}
                          </div>
                       </div>
                       )}
                    </div>

                   {!isSubAdmin && selectedRequest.applicationDetails && (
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
                   {selectedRequest.attachments && selectedRequest.attachments.length > 0 && (
                      <div className="space-y-3">
                         <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Uploaded Files</h4>
                         <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {selectedRequest.attachments.map((file, idx) => (
                              <div key={idx} className="flex items-center justify-between p-3 bg-white border border-slate-100 rounded-xl shadow-sm">
                                <div className="flex items-center gap-2 overflow-hidden">
                                  <FileText size={16} className="text-slate-400 shrink-0" />
                                  <span className="text-xs font-bold text-slate-700 truncate">{file.name}</span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0 ml-2">
                                  <a href={file.url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Eye size={14}/></a>
                                  <a href={file.url} download className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"><Download size={14}/></a>
                                </div>
                              </div>
                            ))}
                         </div>
                      </div>
                    )}

                    <div className="space-y-3">
                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Admin Notes</h4>
                        <div className="relative">
                           <textarea 
                             value={adminNotes}
                             onChange={e => setAdminNotes(e.target.value)}
                             disabled={!canEdit}
                             className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all resize-none min-h-[80px] disabled:opacity-50 disabled:bg-slate-50"
                             placeholder={!canEdit ? "Notes from admin..." : "Add notes about this request..."}
                           ></textarea>
                           {canEdit && (
                             <button 
                               onClick={handleUpdateNotes}
                               disabled={adminNotes === (selectedRequest.admin_notes || '')}
                               className="absolute bottom-3 right-3 p-1.5 bg-amber-100 text-amber-700 hover:bg-amber-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                               title="Save Notes"
                             >
                               <Save size={16} />
                             </button>
                           )}
                        </div>
                     </div>
                     
                     <div className="mt-6">
                       <InternalTeamChat 
                         requestId={selectedRequest.id} 
                         requestStatus={selectedRequest.status}
                         isAdmin={!isSubAdmin} 
                       />
                     </div>
                </div>
                <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap sm:flex-nowrap gap-3">
                   <a href={`tel:+91${selectedRequest.phone}`} className="flex-1 bg-primary text-white font-black py-3 rounded-xl text-center uppercase text-[10px] tracking-widest shadow-lg">Call Client</a>
                   {canEdit && (
                     <button onClick={() => handleDeleteRequest(selectedRequest.id)} className="px-6 py-3 bg-red-50 text-red-600 hover:bg-red-100 font-bold rounded-xl text-[10px] uppercase tracking-widest transition-colors">Delete</button>
                   )}
                </div>
             </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
