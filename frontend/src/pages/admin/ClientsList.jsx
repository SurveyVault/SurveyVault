import { useState, useEffect } from 'react';
import { db } from '../../services/firebase';
import { collection, query, where, onSnapshot, doc, getDoc, updateDoc, limit, orderBy } from 'firebase/firestore';
import { Link, useNavigate } from 'react-router-dom';
import { adminCreateClient } from '../../services/authService';
import { Search, Plus, UserPlus, Phone, MessageSquare, X, Check, ArrowLeft } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { resolveTimestamp } from '../../utils/helpers';
import useAuth from '../../hooks/useAuth';
import { isMasterAdmin } from '../../utils/masterAccess';
const STATUS_COLORS = {
  active: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'in-progress': 'bg-blue-100 text-blue-700 border-blue-200',
  pending: 'bg-amber-100 text-amber-700 border-amber-200',
  new: 'bg-amber-100 text-amber-700 border-amber-200',
  inactive: 'bg-orange-100 text-orange-700 border-orange-200',
  blocked: 'bg-red-100 text-red-700 border-red-200',
  rejected: 'bg-red-100 text-red-700 border-red-200',
};

function fieldLooksLikeName(field) {
  const label = String(field && field.label ? field.label : '').toLowerCase();
  const id = String(field && field.id ? field.id : '').toLowerCase();
  return label.includes('name') || id.includes('name');
}

export default function AdminClients() {
  const { user } = useAuth();
  const canEdit = isMasterAdmin(user);
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [limitCount, setLimitCount] = useState(100);
  const [selectedClients, setSelectedClients] = useState(new Set());
  const [bulkStatus, setBulkStatus] = useState('');
  const [updatingBulk, setUpdatingBulk] = useState(false);

  // Messaging State
  const [showMsgModal, setShowMsgModal] = useState(false);
  const [msgTargets, setMsgTargets] = useState([]); // [{name, phone}]
  const [msgText, setMsgText] = useState('');
  const [msgChannel, setMsgChannel] = useState('whatsapp'); // 'whatsapp' | 'sms'

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({ name: '', phone: '', email: '', referralCode: '' });
  const [appDetails, setAppDetails] = useState({});
  const [dynamicFields, setDynamicFields] = useState([]);
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState('');

  useEffect(() => {
    let unsub;
    const timer = setTimeout(() => {
      const q = query(collection(db, 'users'), where('role', '==', 'client'));
      unsub = onSnapshot(q, (snap) => {
        const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        data.sort((a, b) => resolveTimestamp(b) - resolveTimestamp(a));
        setClients(data);
        setLoading(false);
      });
    }, 50);

    const fetchFields = async () => {
      try {
        const formDoc = await getDoc(doc(db, 'settings', 'service_request_form'));
        if (formDoc.exists()) {
          const fields = formDoc.data().applicant_fields || [];
          setDynamicFields(fields.filter(f => f.enabled));
        }
      } catch (err) {
        console.error("Failed to fetch applicant fields", err);
      }
    };
    fetchFields();

    return () => {
      clearTimeout(timer);
      if (unsub) unsub();
    };
  }, []);

  const handleAddClient = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setAddError('');
    if (!/^\d{10}$/.test(addForm.phone)) {
      return setAddError('Please enter a valid 10-digit mobile number.');
    }
    
    // Name will come from appDetails if dynamic fields are present, but if not we fallback to addForm.name
    const nameField = dynamicFields.find(f => fieldLooksLikeName(f));
    const applicantName = nameField ? appDetails[nameField.id] : addForm.name;
    
    if (!applicantName || !applicantName.trim()) {
      return setAddError('Please enter a name.');
    }

    if (addForm.email && !/^\S+@\S+\.\S+$/.test(addForm.email)) {
      return setAddError('Please enter a valid email address.');
    }

    for (const field of dynamicFields) {
      if (field.required && !appDetails[field.id]) {
        return setAddError(`Please fill the required field: ${field.label}`);
      }
    }

    setAddLoading(true);
    try {
      await adminCreateClient(applicantName.trim(), addForm.phone, addForm.email, appDetails, addForm.referralCode);
      setShowAddModal(false);
      setAddForm({ name: '', phone: '', email: '', referralCode: '' });
      setAppDetails({});
    } catch (err) {
      console.error(err);
      setAddError(err.message || 'Failed to create client.');
    } finally {
      setAddLoading(false);
    }
  };

  const filtered = clients.filter(c => {
    const matchFilter = filter === 'all' || c.status === filter;
    const s = search.toLowerCase();
    const matchSearch = !search ||
      c.name?.toLowerCase().includes(s) ||
      c.phone?.includes(search) ||
      c.client_id?.toLowerCase().includes(s);
    return matchFilter && matchSearch;
  });

  const displayedClients = filtered.slice(0, limitCount);

  const openMsgModal = (targets) => {
    setMsgTargets(targets);
    setMsgText('');
    setMsgChannel('whatsapp');
    setShowMsgModal(true);
  };

  const handleSendMessages = () => {
    if (!msgText.trim()) return;
    const encoded = encodeURIComponent(msgText.trim());
    msgTargets.forEach(({ phone }, idx) => {
      setTimeout(() => {
        const url = msgChannel === 'whatsapp' ? `https://wa.me/91${phone}?text=${encoded}` : `sms:+91${phone}?body=${encoded}`;
        window.open(url, msgChannel === 'whatsapp' ? '_blank' : '_self');
      }, idx * 600);
    });
    setShowMsgModal(false);
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
           <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
           <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight uppercase">Clients</h1>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Directory & CRM</p>
           </div>
        </div>
        {canEdit && (
          <button onClick={() => setShowAddModal(true)} className="bg-primary text-white px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-primary/20">
            <UserPlus size={18} /> New Client
          </button>
        )}
      </div>

      {/* Filters & Search */}
      <div className="space-y-4">
        <div className="flex gap-1.5 p-1.5 bg-slate-100 rounded-2xl w-fit overflow-x-auto no-scrollbar max-w-full">
          {['all', 'pending', 'new', 'in-progress', 'active', 'inactive', 'blocked', 'rejected'].map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`shrink-0 whitespace-nowrap px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${filter === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{f}</button>
          ))}
        </div>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input type="text" placeholder="Search by name, ID or phone..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-white border border-slate-200 rounded-2xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 outline-none text-sm transition-all shadow-sm" />
        </div>
      </div>

      {/* Client List - Scroll Free Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? [...Array(6)].map((_, i) => <div key={i} className="h-40 bg-slate-100 rounded-3xl animate-pulse" />) :
         displayedClients.map(c => (
           <div key={c.id} className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm hover:shadow-xl transition-all group flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between mb-4">
                   <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center font-black text-primary text-xl uppercase">{c.name?.[0] || 'C'}</div>
                   <span className={`text-[9px] font-black uppercase px-2 py-1 rounded border ${STATUS_COLORS[c.status] || STATUS_COLORS.new}`}>{c.status || 'NEW'}</span>
                </div>
                <h3 className="font-bold text-slate-900 text-lg line-clamp-1">{c.name}</h3>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">ID: {c.client_id || 'PENDING'}</p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-50 flex items-center gap-2">
                 <button onClick={() => navigate(`/admin/client/${c.id}`)} className="flex-1 py-2.5 bg-slate-50 text-slate-700 font-black text-[10px] uppercase tracking-widest rounded-xl hover:bg-slate-100 transition-colors">Profile</button>
                 <a href={`tel:+91${c.phone}`} className="p-2.5 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors"><Phone size={16}/></a>
                 <button onClick={() => openMsgModal([{name: c.name, phone: c.phone}])} className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors"><MessageSquare size={16}/></button>
              </div>
           </div>
         ))
        }
      </div>

      {limitCount < filtered.length && (
        <div className="flex justify-center mt-8">
          <button onClick={() => setLimitCount(p => p + 100)} className="px-6 py-2.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl font-bold text-sm transition-colors border border-slate-200 shadow-sm">
            Load Older Clients
          </button>
        </div>
      )}

      {/* MODALS - Fixed Centering */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto relative overflow-hidden animate-slide-up">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                   <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">Create New Client</h3>
                   <button onClick={() => setShowAddModal(false)} className="text-slate-400"><X size={20}/></button>
                </div>
                <form onSubmit={handleAddClient} className="p-6 space-y-5">
                   {addError && (
                     <div className="p-3 bg-red-50 text-red-600 text-xs font-semibold rounded-xl border border-red-100">
                       {addError}
                     </div>
                   )}
                   <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 no-scrollbar">
                      {/* Name - only show if there's no dynamic name field */}
                      {!dynamicFields.some(f => fieldLooksLikeName(f)) && (
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Applicant Name</label>
                          <input required value={addForm.name} onChange={e => setAddForm({...addForm, name: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                        </div>
                      )}
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Phone Number</label>
                        <div className="flex">
                           <span className="p-3 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-slate-400 font-bold">+91</span>
                           <input required type="tel" value={addForm.phone} onChange={e => setAddForm({...addForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10)})} className="flex-1 p-3 border border-slate-200 rounded-r-xl bg-slate-50 focus:bg-white outline-none font-bold" placeholder="9876543210" />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Email Address</label>
                        <input type="email" value={addForm.email} onChange={e => setAddForm({...addForm, email: e.target.value.toLowerCase().trim()})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" placeholder="client@example.com" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Referral Code (Optional)</label>
                        <input type="text" value={addForm.referralCode} onChange={e => setAddForm({...addForm, referralCode: e.target.value.trim().toUpperCase()})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none text-amber-700 font-bold" placeholder="Enter referral code" />
                      </div>
                      
                      {/* Dynamic Fields */}
                      {dynamicFields.map(field => {
                        const val = appDetails[field.id] || '';
                        const onChange = (e) => setAppDetails(p => ({ ...p, [field.id]: e.target.value }));
                        return (
                          <div key={field.id}>
                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                              {field.label} {field.required && <span className="text-red-500">*</span>}
                            </label>
                            {field.type === 'select' || field.id === 'gender' || field.id === 'relationship' || field.label?.toLowerCase().includes('relationship') ? (
                              <select 
                                value={val} 
                                onChange={onChange} 
                                className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none"
                              >
                                <option value="">Select...</option>
                                {(field.options?.length > 0 ? field.options : (
                                  field.id === 'gender' ? ['Male', 'Female', 'Others'] :
                                  ['Son of', 'Care of', 'Daughter of', 'Wife of', 'Husband of']
                                )).map(opt => (
                                  <option key={opt} value={opt}>{opt}</option>
                                ))}
                              </select>
                            ) : field.type === 'textarea' ? (
                              <textarea
                                value={val}
                                onChange={onChange}
                                rows={2}
                                placeholder={field.label}
                                className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none"
                              />
                            ) : (
                              <input
                                type={field.type || 'text'}
                                value={val}
                                onChange={onChange}
                                placeholder={field.label}
                                className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none"
                              />
                            )}
                          </div>
                        );
                      })}
                   </div>
                   <button type="submit" disabled={addLoading} className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10 uppercase tracking-widest disabled:opacity-50">
                      {addLoading ? 'Initializing...' : 'Confirm Registration'}
                   </button>
                </form>
             </div>
          </div>
        )}

        {showMsgModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto relative overflow-hidden animate-slide-up">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                   <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">Send Announcement</h3>
                   <button onClick={() => setShowMsgModal(false)} className="text-slate-400"><X size={20}/></button>
                </div>
                <div className="p-6 space-y-6">
                   <div className="flex gap-2">
                      {['whatsapp', 'sms'].map(c => (
                        <button key={c} onClick={() => setMsgChannel(c)} className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all ${msgChannel === c ? 'bg-primary text-white border-primary shadow-md' : 'bg-white text-slate-400 border-slate-200'}`}>{c}</button>
                      ))}
                   </div>
                   <textarea rows={4} value={msgText} onChange={e => setMsgText(e.target.value)} placeholder="Type your message here..." className="w-full p-4 border border-slate-200 rounded-2xl bg-slate-50 focus:bg-white outline-none resize-none text-sm font-medium" />
                   <button onClick={handleSendMessages} disabled={!msgText.trim()} className="w-full bg-emerald-500 text-white font-black py-4 rounded-2xl shadow-lg shadow-emerald-500/10 uppercase tracking-widest disabled:opacity-50">Transmit Message</button>
                </div>
             </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
