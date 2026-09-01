import { useState, useEffect } from 'react';
import { useOutletContext, useLocation } from 'react-router-dom';
import { PhoneCall, CheckCircle2, ShieldCheck, IndianRupee, Edit3, Save, X } from 'lucide-react';
import { collection, query, where, getDocs, updateDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import ServiceRequestModal from '../../components/client/ServiceRequestModal';
import AdminCallExpertsManagement from '../admin/AdminCallExpertsManagement';

export default function CallExperts() {
  const context = useOutletContext();
  const user = context?.user;
  const location = useLocation();
  const isAdminView = location.pathname.startsWith('/admin');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Dynamic service object for the modal
  const [expertService, setExpertService] = useState({
    id: 'call_experts',
    label: 'Call Experts',
    label_te: 'నిపుణులను పిలవండి',
    tokenAmount: 500,
    pageTitle: 'Consult an Expert',
    pageSubtitle: 'Have doubts about your land records or need suggestions? Talk directly to our experts.',
    mainHeading: 'Book a 1-on-1 Consultation',
    mainDesc: 'Get professional advice and clear your doubts regarding land surveys, documentation, and property management from certified experts.',
  });

  const [editForm, setEditForm] = useState(expertService);

  useEffect(() => {
    const fetchService = async () => {
      try {
        const q = query(collection(db, 'services'), where('label', '==', 'Call Experts'));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const svcData = snap.docs[0].data();
          const loadedService = {
            id: snap.docs[0].id,
            ...svcData,
            tokenAmount: svcData.tokenAmount || 500,
            pageTitle: svcData.pageTitle || 'Consult an Expert',
            pageSubtitle: svcData.pageSubtitle || 'Have doubts about your land records or need suggestions? Talk directly to our experts.',
            mainHeading: svcData.mainHeading || 'Book a 1-on-1 Consultation',
            mainDesc: svcData.mainDesc || 'Get professional advice and clear your doubts regarding land surveys, documentation, and property management from certified experts.',
          };
          setExpertService(loadedService);
          setEditForm(loadedService);
        }
      } catch (err) {
        console.error("Failed to fetch Call Experts service:", err);
      }
    };
    fetchService();
  }, []);

  const [contacts, setContacts] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, 'call_experts'),
      where('status', '==', 'Active')
    );
    const unsub = onSnapshot(q, (snap) => {
      setContacts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoadingContacts(false);
    }, (err) => {
      console.error("Failed to fetch active team contacts:", err);
      setLoadingContacts(false);
    });
    return () => unsub();
  }, []);

  const [hasBooking, setHasBooking] = useState(false);
  const [loadingBooking, setLoadingBooking] = useState(true);

  useEffect(() => {
    if (!user?.uid) {
      setLoadingBooking(false);
      return;
    }
    const q = query(
      collection(db, 'service_requests'),
      where('client_id', '==', user.uid),
      where('service_type', '==', 'call_experts')
    );
    const unsub = onSnapshot(q, (snap) => {
      setHasBooking(!snap.empty);
      setLoadingBooking(false);
    }, (err) => {
      console.error("Failed to check booking status:", err);
      setLoadingBooking(false);
    });
    return () => unsub();
  }, [user]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const dataToSave = {
        label: editForm.label || 'Call Experts',
        tokenAmount: Number(editForm.tokenAmount),
        pageTitle: editForm.pageTitle,
        pageSubtitle: editForm.pageSubtitle,
        mainHeading: editForm.mainHeading,
        mainDesc: editForm.mainDesc,
      };

      if (editForm.id && editForm.id !== 'call_experts') {
        const ref = doc(db, 'services', editForm.id);
        await updateDoc(ref, dataToSave);
      } else {
        const ref = doc(db, 'services', 'call_experts');
        await setDoc(ref, dataToSave, { merge: true });
        setEditForm({ ...editForm, id: 'call_experts' });
      }

      setExpertService(editForm);
      setIsEditing(false);
    } catch (error) {
      console.error("Error saving call experts data:", error);
      alert("Failed to save changes.");
    }
    setIsSaving(false);
  };

  const assignedExpertIds = user?.assigned_experts || [];
  const displayContacts = isAdminView ? contacts : contacts.filter(c => assignedExpertIds.includes(c.id));

  return (
    <div className="max-w-4xl mx-auto pb-20 px-4 sm:px-0">
      
      {/* Admin Actions */}
      {isAdminView && (
        <div className="mb-6 flex justify-end">
          {isEditing ? (
            <div className="flex gap-2">
              <button onClick={() => { setIsEditing(false); setEditForm(expertService); }} className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl font-bold flex items-center gap-2 hover:bg-slate-200">
                <X className="w-4 h-4" /> Cancel
              </button>
              <button onClick={handleSave} disabled={isSaving} className="px-4 py-2 bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-2 hover:bg-emerald-600">
                {isSaving ? <span className="animate-spin text-xl">↻</span> : <Save className="w-4 h-4" />} Save Changes
              </button>
            </div>
          ) : (
            <button onClick={() => setIsEditing(true)} className="px-4 py-2 bg-primary text-primary-foreground rounded-xl font-bold flex items-center gap-2 shadow-sm hover:opacity-90">
              <Edit3 className="w-4 h-4" /> Edit Page Content
            </button>
          )}
        </div>
      )}

      {/* Header Section */}
      <div className="mb-8">
        {isEditing ? (
          <div className="space-y-3">
            <input type="text" value={editForm.pageTitle} onChange={e => setEditForm({...editForm, pageTitle: e.target.value})} className="w-full text-3xl font-bold text-slate-800 font-sora p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary outline-none" />
            <input type="text" value={editForm.pageSubtitle} onChange={e => setEditForm({...editForm, pageSubtitle: e.target.value})} className="w-full text-slate-500 text-sm mt-2 p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary outline-none" />
          </div>
        ) : (
          <>
            <h1 className="text-3xl font-bold text-slate-800 font-sora">{expertService.pageTitle}</h1>
            <p className="text-slate-500 text-sm mt-2">{expertService.pageSubtitle}</p>
          </>
        )}
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden relative">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-50 rounded-full blur-3xl -z-0 pointer-events-none"></div>
        
        <div className="p-8 md:p-10 relative z-10 grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
          
          {/* Left Column - Content */}
          <div>
            <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mb-6 shadow-inner">
              <PhoneCall strokeWidth={2} className="w-8 h-8" />
            </div>
            
            {isEditing ? (
              <div className="space-y-4 mb-8">
                <input type="text" value={editForm.mainHeading} onChange={e => setEditForm({...editForm, mainHeading: e.target.value})} className="w-full text-2xl font-bold text-slate-800 mb-2 p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary outline-none" />
                <textarea value={editForm.mainDesc} onChange={e => setEditForm({...editForm, mainDesc: e.target.value})} rows={4} className="w-full text-slate-600 leading-relaxed p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary outline-none" />
              </div>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-slate-800 mb-4">{expertService.mainHeading}</h2>
                <p className="text-slate-600 mb-8 leading-relaxed">
                  {expertService.mainDesc}
                </p>
              </>
            )}

            <ul className="space-y-4 mb-8">
              {[
                "Clear doubts about land records",
                "Get expert suggestions on surveying",
                "Understand complex property documents",
                "Direct phone call with our specialists"
              ].map((item, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <span className="text-slate-700 font-medium">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Column - Booking Card */}
          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 shadow-sm relative">
            <div className="absolute top-0 right-8 -translate-y-1/2 bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-md">
              Most Popular
            </div>

            <h3 className="font-bold text-slate-800 text-lg mb-2">Expert Session</h3>
            <p className="text-sm text-slate-500 mb-6">Secure your slot today and get all your questions answered.</p>

            <div className="flex items-center gap-3 mb-6 p-4 bg-white rounded-xl border border-slate-200">
              <IndianRupee className="w-5 h-5 text-slate-400" />
              <div className="flex-1">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Token Amount (₹)</p>
                {isEditing ? (
                  <input type="number" value={editForm.tokenAmount} onChange={e => setEditForm({...editForm, tokenAmount: e.target.value})} className="w-32 text-2xl font-black text-slate-800 font-sora p-1 border border-slate-300 rounded-md focus:ring-2 focus:ring-primary outline-none" />
                ) : (
                  <p className="text-2xl font-black text-slate-800 font-sora">₹{expertService.tokenAmount}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 mb-8">
              <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200">
                <ShieldCheck className="w-4 h-4 text-emerald-500" /> Verified Experts
              </div>
            </div>

            <button 
              onClick={() => setIsModalOpen(true)}
              disabled={isAdminView}
              className={`w-full py-4 ${isAdminView ? 'bg-slate-300 cursor-not-allowed' : 'bg-primary hover:bg-primary/90'} text-primary-foreground font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2`}
            >
              <PhoneCall className="w-4 h-4" /> {isAdminView ? "Admin Preview Mode" : "Book Consultation Now"}
            </button>
          </div>

        </div>
      </div>

      {/* Team contacts section (Only show for non-admins, since admins have their own management UI) */}
      {!isAdminView ? (
      <div className="mt-12 bg-white rounded-3xl p-8 border border-slate-200 shadow-sm relative overflow-hidden">
        <h2 className="text-xl font-bold text-slate-900 font-sora mb-1">Our On-Field Specialists</h2>
        <p className="text-slate-500 text-xs mb-6 font-medium">Direct contacts of our site engineers, graph experts, and surveyors available for support.</p>

        {loadingContacts || loadingBooking ? (
          <div className="text-center py-8 text-slate-500 flex items-center justify-center gap-2">
            <span className="animate-spin text-lg">↻</span> Loading team...
          </div>
        ) : !user?.expert_access_granted && !isAdminView ? (
          <div className="text-center py-10 bg-slate-50 border border-slate-200 border-dashed rounded-2xl">
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-slate-800 text-sm mb-1">Exclusive Content</h3>
            <p className="text-slate-500 text-xs font-medium max-w-sm mx-auto">
              Please complete your consultation booking and payment to unlock direct contact details of our on-field specialists.
            </p>
          </div>
        ) : displayContacts.length === 0 ? (
          <div className="text-center py-10 bg-slate-50 border border-slate-150 border-dashed rounded-2xl text-slate-500">
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-3">
              <PhoneCall className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-slate-800 text-sm mb-1">Expert Being Assigned</h3>
            <p className="text-slate-500 text-xs font-medium max-w-sm mx-auto">
              Your consultation request is confirmed. An admin will assign your specific experts to this page shortly.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {displayContacts.map(c => (
              <div key={c.id} className="bg-slate-50 border border-slate-200/60 rounded-2xl p-4.5 shadow-sm hover:shadow-md transition-all flex justify-between items-center group">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                      c.role === 'Site Engineer' ? 'bg-purple-100/50 text-purple-700 border-purple-200/50' :
                      c.role === 'Graph Engineer' ? 'bg-amber-100/50 text-amber-700 border-amber-200/50' :
                      c.role === 'Worker' ? 'bg-blue-100/50 text-blue-700 border-blue-200/50' :
                      c.role === 'Surveyor' ? 'bg-indigo-100/50 text-indigo-700 border-indigo-200/50' :
                      'bg-slate-100/50 text-slate-700 border-slate-200/50'
                    }`}>
                      {c.role}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm truncate">{c.name}</h3>
                  {c.email && <p className="text-slate-400 text-[10px] truncate">{c.email}</p>}
                  {c.notes && <p className="text-slate-500 text-[11px] font-medium mt-1 line-clamp-1 italic">"{c.notes}"</p>}
                </div>
                <a 
                  href={`tel:+91${c.phone}`} 
                  className="p-3 bg-white text-slate-700 hover:bg-primary hover:text-primary-foreground rounded-xl border border-slate-200 hover:border-primary shadow-sm transition-all duration-200 shrink-0"
                  title={`Call ${c.name}`}
                >
                  <PhoneCall className="w-4.5 h-4.5" />
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
      ) : (
        <div className="mt-12">
          <AdminCallExpertsManagement />
        </div>
      )}

      {isModalOpen && !isAdminView && (
        <ServiceRequestModal 
          user={user} 
          service={expertService} 
          onClose={() => setIsModalOpen(false)} 
        />
      )}
    </div>
  );
}
