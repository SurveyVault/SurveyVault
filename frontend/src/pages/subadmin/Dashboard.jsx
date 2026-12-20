import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Search, ChevronRight, MapPin, User, FileText, CheckCircle2, Clock, UserPlus, X } from 'lucide-react';
import { resolveTimestamp } from '../../utils/helpers';
import { AnimatePresence } from 'framer-motion';
import { adminCreateClient } from '../../services/authService';
import SubscriptionChat from '../../components/shared/SubscriptionChat';

function fieldLooksLikeName(field) {
  const label = String(field && field.label ? field.label : '').toLowerCase();
  const id = String(field && field.id ? field.id : '').toLowerCase();
  return label.includes('name') || id.includes('name');
}

export default function SubAdminDashboard() {
  const [requests, setRequests] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({ name: '', phone: '', email: '', referralCode: '' });
  const [appDetails, setAppDetails] = useState({});
  const [dynamicFields, setDynamicFields] = useState([]);
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState('');
  
  const [activeSubscription, setActiveSubscription] = useState(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    let unsubs = [];

    getDoc(doc(db, 'users', user.uid)).then(d => {
      if (d.exists()) {
        const profileData = d.data();
        setProfile(profileData);

        const possibleIdsSet = new Set([user.uid]);
        if (profileData.phone) possibleIdsSet.add(`phone_${profileData.phone}`);
        if (profileData.clientId) possibleIdsSet.add(profileData.clientId);
        if (profileData.client_id) possibleIdsSet.add(profileData.client_id);
        const possibleIds = Array.from(possibleIdsSet).filter(Boolean);

        // Fail-safe timeout to ensure loading spinner doesn't stay forever
        const fallbackTimer = setTimeout(() => {
          setLoading(false);
        }, 3000);

        // 1. Fetch directly assigned requests
        const qDirect = query(
          collection(db, 'service_requests'),
          where('assigned_subadmin_id', 'in', possibleIds)
        );

        unsubs.push(onSnapshot(qDirect, (snap) => {
          clearTimeout(fallbackTimer);
          const data = snap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data(), _source: 'direct' }));
          setRequests(prev => {
            const merged = [...prev.filter(r => r._source !== 'direct'), ...data];
            merged.sort((a, b) => resolveTimestamp(b) - resolveTimestamp(a));
            return merged;
          });
          setLoading(false);
        }, (err) => {
          console.error("Dashboard direct snap error:", err);
          clearTimeout(fallbackTimer);
          setLoading(false);
        }));

        const qSubs = query(
          collection(db, 'subscriptions'),
          where('assigned_subadmin_id', 'in', possibleIds)
        );
        unsubs.push(onSnapshot(qSubs, (snap) => {
          const data = snap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
          setSubscriptions(data);
        }));



      } else {
        setLoading(false);
      }
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });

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

    return () => unsubs.forEach(u => typeof u === 'function' && u());
  }, []);

  const filteredRequests = requests.filter(r => 
    (r.clientName || r.client_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (r.id || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const completedCount = requests.filter(r => r.status === 'completed' || r.status === 'converted').length;
  const pendingCount = requests.filter(r => r.status === 'pending' || !r.status).length;

  const handleAddClient = async (e) => {
    e.preventDefault();
    setAddError('');
    if (!/^\d{10}$/.test(addForm.phone)) {
      return setAddError('Please enter a valid 10-digit mobile number.');
    }
    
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

    if (!auth.currentUser) {
      return setAddError('Please sign in again, then add the client.');
    }

    setAddLoading(true);
    try {
      // 1. Gather all possible IDs for the current sub-admin to ensure they are assigned
      const possibleIdsSet = new Set([auth.currentUser.uid]);
      if (profile?.phone) possibleIdsSet.add(`phone_${profile.phone}`);
      if (profile?.clientId) possibleIdsSet.add(profile.clientId);
      if (profile?.client_id) possibleIdsSet.add(profile.client_id);
      const subAdminIds = Array.from(possibleIdsSet).filter(Boolean);

      // 2. Create client and auto-assign them to this sub-admin
      const newClientId = await adminCreateClient(
        applicantName.trim(), 
        addForm.phone, 
        addForm.email, 
        appDetails, 
        addForm.referralCode, 
        subAdminIds
      );
      
      setShowAddModal(false);
      setAddForm({ name: '', phone: '', email: '', referralCode: '' });
      setAppDetails({});
      
      // 3. Immediately redirect sub-admin to the newly created client's profile so they can add Service Requests
      navigate(`/subadmin/client/${newClientId}`);
      alert("Client created successfully! You can now add service requests for them.");
    } catch (err) {
      console.error(err);
      setAddError(err.message || 'Failed to create client.');
    } finally {
      setAddLoading(false);
    }
  };

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800" style={{ fontFamily: "'Sora', sans-serif" }}>
            Welcome, {profile?.name || 'Sub-Admin'}
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {profile?.phone ? `Phone: ${profile.phone}` : 'Manage and upload documents for your assigned service requests.'}
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name or request ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full md:w-64 pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
            />
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 md:px-4 md:py-2 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-indigo-500/20 whitespace-nowrap"
          >
            <UserPlus size={18} /> <span className="hidden md:inline">New Client</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
          <ClipboardList size={24} className="mb-4 text-indigo-100" />
          <p className="text-sm font-bold text-indigo-100 uppercase tracking-wider mb-1">Total Assigned</p>
          <p className="text-4xl font-black">{requests.length}</p>
        </div>
        <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
          <CheckCircle2 size={24} className="mb-4 text-emerald-100" />
          <p className="text-sm font-bold text-emerald-100 uppercase tracking-wider mb-1">Completed</p>
          <p className="text-4xl font-black">{completedCount}</p>
        </div>
        <div className="bg-gradient-to-br from-amber-500 to-amber-600 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
          <Clock size={24} className="mb-4 text-amber-100" />
          <p className="text-sm font-bold text-amber-100 uppercase tracking-wider mb-1">Pending</p>
          <p className="text-4xl font-black">{pendingCount}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 flex justify-center"><div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div></div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-12 text-center text-slate-500 bg-slate-50">
            {searchTerm ? 'No requests found matching your search.' : 'You have no requests assigned to you yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRequests.map(req => {
              return (
                <div 
                  key={req.id}
                  onClick={() => navigate(`/subadmin/client/${req.client_id || req.clientId}`)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-5 hover:bg-slate-50 cursor-pointer transition-colors gap-4 group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-500 font-bold flex items-center justify-center shrink-0 border border-indigo-100 shadow-sm group-hover:scale-105 transition-transform">
                      <FileText size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 group-hover:text-indigo-600 transition-colors flex items-center gap-2">
                        {req.clientName || req.client_name || 'Unnamed Client'}
                      </h3>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 font-medium">
                        <span className="flex items-center gap-1"><MapPin size={12} /> {req.locationDetails?.land_village || req.locationDetails?.land_district || 'Location not specified'}</span>
                        <span className="opacity-50">•</span>
                        <span className="uppercase tracking-wider font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                          {req.serviceType || req.service_type || 'Service'}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-0.5">Status</p>
                      <span className="px-2.5 py-1 rounded-md text-[10px] uppercase font-bold tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                        {req.status || 'Pending'}
                      </span>
                    </div>
                    <ChevronRight size={20} className="text-slate-300 group-hover:text-indigo-500 transition-colors shrink-0" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-8">
        <h2 className="text-xl font-bold text-slate-800 mb-4" style={{ fontFamily: "'Sora', sans-serif" }}>Assigned Subscriptions</h2>
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 flex justify-center"><div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div></div>
          ) : subscriptions.length === 0 ? (
            <div className="p-12 text-center text-slate-500 bg-slate-50">
              You have no subscriptions assigned to you.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {subscriptions.map(sub => (
                <div 
                  key={sub.id}
                  onClick={() => setActiveSubscription(sub)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-5 hover:bg-slate-50 cursor-pointer transition-colors gap-4 group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-500 font-bold flex items-center justify-center shrink-0 border border-emerald-100 shadow-sm group-hover:scale-105 transition-transform">
                      <FileText size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 group-hover:text-emerald-600 transition-colors flex items-center gap-2">
                        {sub.client_name || 'Unnamed Client'}
                      </h3>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 font-medium">
                        <span className="uppercase tracking-wider font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                          {sub.service_name || 'Service'}
                        </span>
                        <span className="opacity-50">•</span>
                        <span>Visit Day: {sub.visit_day}</span>
                      </div>
                      {sub.land_details && (
                        <p className="text-xs text-slate-500 mt-2 max-w-md line-clamp-2">{sub.land_details}</p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto">
                    {sub.location_coords && (
                      <a 
                        href={sub.location_coords.startsWith('http') ? sub.location_coords : `https://maps.google.com/?q=${sub.location_coords}`} 
                        target="_blank" rel="noopener noreferrer" 
                        className="px-4 py-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-bold text-xs rounded-lg transition-colors flex items-center gap-2 shadow-sm"
                      >
                        <MapPin size={14}/> View Map
                      </a>
                    )}
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-0.5">Status</p>
                      <span className={`px-2.5 py-1 rounded-md text-[10px] uppercase font-bold tracking-wider border ${sub.status === 'active' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-red-50 text-red-600 border-red-200'}`}>
                        {sub.status}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* MODALS */}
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
                        <input type="text" value={addForm.referralCode} onChange={e => setAddForm({...addForm, referralCode: e.target.value.trim().toUpperCase()})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none text-indigo-700 font-bold" placeholder="Enter referral code" />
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
                   <button type="submit" disabled={addLoading} className="w-full bg-indigo-600 hover:bg-indigo-700 transition-colors text-white font-black py-4 rounded-2xl shadow-lg shadow-indigo-600/10 uppercase tracking-widest disabled:opacity-50">
                      {addLoading ? 'Initializing...' : 'Confirm Registration'}
                   </button>
                </form>
             </div>
          </div>
        )}

        {/* SUBSCRIPTION CHAT MODAL */}
        {activeSubscription && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl my-auto relative overflow-hidden animate-slide-up flex flex-col">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                   <div>
                     <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">{activeSubscription.service_name}</h3>
                     <p className="text-xs text-slate-500 font-medium">{activeSubscription.client_name}</p>
                   </div>
                   <button onClick={() => setActiveSubscription(null)} className="text-slate-400 hover:text-slate-600 transition-colors p-1"><X size={20}/></button>
                </div>
                <div className="p-6">
                  <SubscriptionChat 
                    subscriptionId={activeSubscription.id} 
                    isAdmin={false} 
                    isSubAdmin={true}
                    user={auth.currentUser} 
                  />
                </div>
             </div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
