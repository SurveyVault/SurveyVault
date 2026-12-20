import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { db, storage, functions } from '../../services/firebase';
import { doc, getDoc, updateDoc, collection, query, where, onSnapshot, deleteDoc, serverTimestamp, addDoc, getDocs, setDoc, orderBy, limit } from 'firebase/firestore';
import { ref, deleteObject, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { getAuth } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { 
  ArrowLeft, Save, FileText, Download, Eye, Trash2, 
  ChevronDown, ChevronRight, CheckCircle, Clock, 
  UploadCloud, CreditCard, ClipboardList, Phone, Plus, Check, Lock, ShieldAlert, Megaphone, Send,
  Mail
} from 'lucide-react';
import Button from '../../components/common/Button';
import ClientDataTabs from '../../components/shared/ClientDataTabs';
import InvoiceGenerator from '../../components/admin/InvoiceGenerator';
import ServiceRequestModal from '../../components/client/ServiceRequestModal';
import RequestDocumentManager from '../../components/shared/RequestDocumentManager';
import { DOCUMENT_CATEGORIES } from '../../components/shared/DocumentManager';
import { processVaultTransaction, getClientVaultHistory } from '../../services/vaultService';
import { createNotification } from '../../services/notificationService';
import { fileMetadata } from '../../services/storageMetadata';
import useAuth from '../../hooks/useAuth';
import { isMasterAdmin } from '../../utils/masterAccess';

const extractAddress = (user) => {
  if (!user) return "";
  
  if (user.applicationDetails) {
    const ad = user.applicationDetails;
    const getVal = (keywords) => {
      for (const [k, v] of Object.entries(ad)) {
        if (keywords.some(kw => k.toLowerCase().includes(kw)) && v) return v;
      }
      return null;
    };
    const houseNo = getVal(['house', 'bldg', 'apt', 'door']);
    const street = getVal(['street', 'road', 'lane']);
    const area = getVal(['area', 'locality', 'sector']);
    const landmark = getVal(['landmark']);
    const village = getVal(['village', 'town', 'city']);
    const mandal = getVal(['mandal']);
    const district = getVal(['district']);
    const state = getVal(['state']);
    const pincode = getVal(['pin', 'zip']);
    
    const parts = [
      houseNo ? `Door No: ${houseNo}` : null,
      street, 
      area, 
      landmark ? `landmark: ${landmark}` : null, 
      village, 
      mandal, 
      district, 
      state, 
      pincode
    ].filter(Boolean);
    
    if (parts.length > 0) return parts.join(', ');
  }

  // Fallback to location details if application details is not available
  if (user.locationDetails) {
    const ld = user.locationDetails;
    const parts = [ld.land_village || ld.village, ld.land_mandal || ld.mandal, ld.land_district || ld.district, ld.land_state || ld.state].filter(Boolean);
    if (parts.length > 0) return parts.join(', ');
  }
  
  return "";
};

const ALL_TABS = [
  { id: 'overview', label: 'Overview', icon: <CheckCircle size={16} /> },
  { id: 'documents', label: 'Documents', icon: <FileText size={16} /> },
  { id: 'payments', label: 'Payments', icon: <CreditCard size={16} /> },
  { id: 'vault', label: 'Vault', icon: <CreditCard size={16} /> },
  { id: 'requests', label: 'Requests', icon: <ClipboardList size={16} /> },
  { id: 'communications', label: 'Comms', icon: <Megaphone size={16} /> },
];

export default function ClientProfile({ isSubAdmin = false }) {
  const TABS = isSubAdmin 
    ? ALL_TABS.filter(t => ['documents', 'requests'].includes(t.id))
    : ALL_TABS;
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const adminUser = getAuth().currentUser;
  const { user: authUser } = useAuth();
  const isMaster = isMasterAdmin(authUser || adminUser);

  const [activeTab, setActiveTab] = useState(location.state?.openInvoice ? 'payments' : (isSubAdmin ? 'requests' : 'overview'));

  useEffect(() => {
    if (location.state?.openInvoice) {
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const [client, setClient] = useState(null);
  const [requests, setRequests] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [files, setFiles] = useState([]);
  const [vaultHistory, setVaultHistory] = useState([]);
  
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [limitCount, setLimitCount] = useState(50);

  // Vault form state
  const [vaultAmount, setVaultAmount] = useState('');
  const [vaultRef, setVaultRef] = useState('');
  const [vaultDesc, setVaultDesc] = useState('');
  const [vaultLoading, setVaultLoading] = useState(false);

  // Sub-admin assignment state
  const [availableSubAdmins, setAvailableSubAdmins] = useState([]);
  const [assignedSubAdmins, setAssignedSubAdmins] = useState([]);
  const [selectedSubAdmin, setSelectedSubAdmin] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Call experts assignment state
  const [activeExperts, setActiveExperts] = useState([]);

  useEffect(() => {
    if (isSubAdmin) return;
    const fetchExperts = async () => {
      try {
        const q = query(collection(db, 'call_experts'), where('status', '==', 'Active'));
        const snap = await getDocs(q);
        setActiveExperts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error("Failed to fetch experts:", err);
      }
    };
    fetchExperts();
  }, [isSubAdmin]);

  const [deleting, setDeleting] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState(false);

  // Date-of-birth editing (used by birthday automation)
  const [dobInput, setDobInput] = useState('');
  const [savingDob, setSavingDob] = useState(false);

  useEffect(() => {
    if (client) setDobInput(client.dob || '');
  }, [client]);

  const handleSaveDob = async () => {
    if (!dobInput) return;
    setSavingDob(true);
    try {
      const mmdd = dobInput.slice(5); // "YYYY-MM-DD" → "MM-DD"
      await updateDoc(doc(db, 'users', id), { dob: dobInput, dob_mmdd: mmdd });
      setClient(prev => ({ ...prev, dob: dobInput, dob_mmdd: mmdd }));
    } catch (err) {
      console.error(err);
      alert('Failed to save date of birth.');
    } finally {
      setSavingDob(false);
    }
  };

  const handleDeleteUser = async (deleteProfile) => {
    const action = deleteProfile ? "delete this entire profile and all associated data" : "wipe all data for this user but keep the profile";
    if (!window.confirm(`WARNING: Are you sure you want to ${action}? This action cannot be undone.`)) return;

    if (deleteProfile) setDeletingProfile(true);
    else setDeleting(true);

    try {
      const deleteUserFn = httpsCallable(functions, 'deleteUserData');
      await deleteUserFn({ uid: id, deleteProfile });
      
      alert(deleteProfile ? 'Profile completely deleted.' : 'User data wiped successfully.');
      if (deleteProfile) {
        navigate('/admin/clients');
      } else {
        window.location.reload();
      }
    } catch (err) {
      console.error(err);
      alert('Failed to delete: ' + err.message);
    } finally {
      if (deleteProfile) setDeletingProfile(false);
      else setDeleting(false);
    }
  };

  useEffect(() => {
    const fetchClient = async () => {
      try {
        console.log(`[ClientProfile] getDoc users/${id}, isSubAdmin=${isSubAdmin}`);
        let dSnap = await getDoc(doc(db, 'users', id));
        
        if (!dSnap.exists()) {
          let phoneNum = id;
          if (id.startsWith('phone_')) phoneNum = id.replace('phone_', '');
          phoneNum = phoneNum.replace('+91', '');
          
          let q = query(collection(db, 'users'), where('phone', '==', phoneNum), limit(1));
          let snap = await getDocs(q);
          
          if (snap.empty) {
            q = query(collection(db, 'users'), where('phone', '==', `+91${phoneNum}`), limit(1));
            snap = await getDocs(q);
          }
          
          if (!snap.empty) {
            dSnap = snap.docs[0];
          }
        }

        if (dSnap.exists()) {
          const data = dSnap.data();
          setClient({ id: dSnap.id, ...data });
          setStatus(data.status || 'new');
          setAssignedSubAdmins(data.assigned_subadmins || []);
        }
      } catch (err) {
        console.error('[ClientProfile] Failed to fetch client user doc:', err.code, err.message);
      }
      setLoading(false);
    };
    fetchClient();

    let unsubReqs = () => {};
    let unsubInvs = () => {};
    let unsubFiles = () => {};

    const timer = setTimeout(() => {
      const phoneNum = client?.phone ? String(client.phone).replace('+91', '').trim() : null;
      
      const fetchMergedRequests = async () => {
        try {
          const queries = [];
          
          // Gather all possible IDs this client might have used in the past
          const possibleIds = new Set([id]);
          if (phoneNum) {
            possibleIds.add(`phone_${phoneNum}`);
            possibleIds.add(phoneNum);
            possibleIds.add(`+91${phoneNum}`);
          }
          
          const uniqueIds = Array.from(possibleIds).filter(Boolean);
          
          uniqueIds.forEach(targetId => {
            if (isSubAdmin && adminUser?.uid) {
              queries.push(getDocs(query(collection(db, 'service_requests'), where('client_id', '==', targetId), where('assigned_subadmin_id', '==', adminUser.uid), orderBy('created_at', 'desc'), limit(limitCount))));
            } else {
              queries.push(getDocs(query(collection(db, 'service_requests'), where('client_id', '==', targetId), orderBy('created_at', 'desc'), limit(limitCount))));
            }
          });
          
          const snaps = await Promise.all(queries);
          const reqs = [];
          snaps.forEach(snap => snap.docs.forEach(d => reqs.push({ id: d.id, ...d.data() })));
          
          // Deduplicate and sort locally
          const uniqueReqs = Array.from(new Map(reqs.map(r => [r.id, r])).values());
          uniqueReqs.sort((a, b) => (b.created_at?.toMillis?.() || 0) - (a.created_at?.toMillis?.() || 0));
          setRequests(uniqueReqs);
        } catch (err) {
          console.error('[ClientProfile] service_requests fetch error:', err);
        }
      };
      
      fetchMergedRequests();

      if (!isSubAdmin) {
        unsubInvs = onSnapshot(
          query(collection(db, 'invoices'), where('client_id', '==', id), orderBy('created_at', 'desc'), limit(limitCount)),
          (snap) => {
            const invs = snap.docs.map(d => ({ invoice_id: d.id, ...d.data() }));
            invs.sort((a, b) => (b.created_at?.toMillis?.() || 0) - (a.created_at?.toMillis?.() || 0));
            setInvoices(invs);
          },
          (err) => console.error('[ClientProfile] invoices listener error:', err.code, err.message)
        );
      }

      unsubFiles = onSnapshot(
        query(collection(db, 'files'), where('client_id', '==', id), orderBy('timestamp', 'desc'), limit(limitCount)),
        (snap) => {
          const fs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          fs.sort((a, b) => (b.timestamp?.toMillis?.() || 0) - (a.timestamp?.toMillis?.() || 0));
          setFiles(fs);
        },
        (err) => console.error('[ClientProfile] files listener error:', err.code, err.message)
      );
    }, 50);

    const loadVault = async () => {
      if (isSubAdmin) return;
      try {
        const history = await getClientVaultHistory(id);
        setVaultHistory(history);
      } catch (err) {
        console.error('[ClientProfile] vault history error:', err);
      }
    };
    loadVault();

    return () => { clearTimeout(timer); unsubReqs(); unsubInvs(); unsubFiles(); };
  }, [id, isSubAdmin, limitCount]);

  const handleUpdateProfile = async (newStatus) => {
    const s = newStatus || status;
    
    if (s === 'rejected') {
      // Rejection completely deletes the profile and all associated data
      handleDeleteUser(true);
      return;
    }
    
    setSaving(true);
    try {
      const updateData = { status: s };
      if (s === 'blocked') updateData.blocked_at = new Date().toISOString();
      if (s === 'deleted') updateData.deleted_at = new Date().toISOString();
      await updateDoc(doc(db, 'users', id), updateData);
      
      // Also sync to auth_users for immediate login unblocking
      if (client.phone) {
        const cleanedPhone = String(client.phone).replace(/\D/g, '').slice(-10);
        await setDoc(doc(db, 'auth_users', cleanedPhone), { status: s }, { merge: true }).catch(e => console.warn('Failed to sync auth_users', e));
      }
      
      setClient(prev => ({ ...prev, ...updateData }));
      setStatus(s);
    } catch (error) {
      console.error(error);
      alert('Failed to update status.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTabs = async (data) => {
    setSaving(true);
    try {
      const { applicationDetails, locationDetails, dynamicAppFields } = data;
      const updates = { applicationDetails, locationDetails };
      
      if (dynamicAppFields && applicationDetails) {
        const nameField = dynamicAppFields.find(f => f.label.toLowerCase().includes('name') || f.key.toLowerCase().includes('name'));
        if (nameField && applicationDetails[nameField.key]) {
          updates.name = applicationDetails[nameField.key].trim();
        }
      }

      await updateDoc(doc(db, 'users', id), updates);
      setClient(prev => ({ ...prev, ...updates }));
      alert('Details saved successfully!');
    } catch (error) {
      console.error(error);
      alert('Failed to save details.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddFunds = async (e) => {
    e.preventDefault();
    if (isSubAdmin) return alert('Sub-admins cannot modify vault balances.');
    if (!vaultAmount || isNaN(vaultAmount) || Number(vaultAmount) <= 0) return alert('Enter valid amount');
    setVaultLoading(true);
    try {
      await processVaultTransaction(id, adminUser?.uid || authUser?.uid || '', Number(vaultAmount), 'credit', vaultDesc || 'Added via Admin', vaultRef);
      setVaultAmount('');
      setVaultRef('');
      setVaultDesc('');
      alert('Funds added successfully!');
      // Refresh vault history & client balance
      const [history, dSnap] = await Promise.all([
        getClientVaultHistory(id),
        getDoc(doc(db, 'users', id))
      ]);
      setVaultHistory(history);
      setClient(prev => ({ ...prev, vault_balance: dSnap.data().vault_balance }));
    } catch (err) {
      console.error(err);
      alert('Failed to add funds: ' + err.message);
    } finally {
      setVaultLoading(false);
    }
  };

  useEffect(() => {
    if (isSubAdmin) return;
    const fetchSubAdmins = async () => {
      const q = query(collection(db, 'users'), where('role', '==', 'subadmin'));
      const snap = await getDocs(q);
      const subs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setAvailableSubAdmins(subs);
    };
    fetchSubAdmins();
  }, [isSubAdmin]);

  const handleAssignSubAdmin = async () => {
    if (!selectedSubAdmin) return;
    setAssigning(true);
    try {
      const updatedList = [...new Set([...assignedSubAdmins, selectedSubAdmin])];
      await updateDoc(doc(db, 'users', id), { assigned_subadmins: updatedList });
      setAssignedSubAdmins(updatedList);
      setSelectedSubAdmin('');
    } catch (err) {
      console.error(err);
      alert('Failed to assign sub-admin.');
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveSubAdmin = async (subId) => {
    if (!window.confirm("Remove this sub-admin?")) return;
    setAssigning(true);
    try {
      const updatedList = assignedSubAdmins.filter(sid => sid !== subId);
      await updateDoc(doc(db, 'users', id), { assigned_subadmins: updatedList });
      setAssignedSubAdmins(updatedList);
    } catch (err) {
      console.error(err);
      alert('Failed to remove sub-admin.');
    } finally {
      setAssigning(false);
    }
  };

  if (loading) {
    return <div className="p-10 text-center animate-pulse font-medium text-slate-500">Loading Client Profile...</div>;
  }

  if (!client) {
    return <div className="p-10 text-center font-medium text-slate-500">Client not found.</div>;
  }

  // Derived metrics
  const totalInvoiced = invoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + (inv.advance_paid || inv.paid_amount || 0), 0);
  const paymentProgress = totalInvoiced > 0 ? Math.round((totalPaid / totalInvoiced) * 100) : 0;
  const balanceDue = totalInvoiced - totalPaid;

  const statusColors = {
    'new': 'bg-blue-100 text-blue-700',
    'in-progress': 'bg-amber-100 text-amber-700',
    'active': 'bg-green-100 text-green-700',
    'inactive': 'bg-slate-100 text-slate-700',
    'blocked': 'bg-red-100 text-red-700',
  };

  return (
    <div className="bg-background min-h-screen pb-20">
      
      {/* Sticky Header */}
      <div className="sticky top-0 z-20 bg-surface/90 backdrop-blur-md border-b border-border px-4 lg:px-8 py-3 flex items-center justify-between shadow-subtle">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full transition-colors lg:hidden">
            <ArrowLeft size={20} />
          </button>
          <button onClick={() => navigate(-1)} className="hidden lg:flex items-center gap-2 text-sm font-bold text-muted-foreground hover:text-foreground transition-colors mr-2">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-base lg:text-lg font-bold text-foreground leading-tight font-sora">
              {!isSubAdmin ? client.name : `Client Profile`}
            </h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${statusColors[status] || statusColors['new']}`}>
                {status}
              </span>
              {client.client_id && !isSubAdmin && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-muted border border-border text-muted-foreground hidden sm:inline-block">
                  {client.client_id}
                </span>
              )}
              {!isSubAdmin && (
                <div className="hidden sm:flex items-center gap-2">
                  {client.phone && <span className="text-xs font-medium text-muted-foreground">+91 {client.phone}</span>}
                  {client.phone && client.email && <span className="text-xs font-medium text-muted-foreground/50">•</span>}
                  {client.email && <span className="text-xs font-medium text-muted-foreground">{client.email}</span>}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => setActiveTab('documents')} className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-lg text-xs font-bold transition-colors border border-primary/20">
            <UploadCloud size={14} /> Upload Doc
          </button>
          {!isSubAdmin && (
            <button onClick={() => setActiveTab('payments')} className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 text-white hover:bg-slate-800 rounded-lg text-xs font-bold transition-colors shadow-sm">
              <CreditCard size={14} /> Invoice
            </button>
          )}
        </div>
      </div>

      <div className="px-4 lg:px-8 max-w-7xl mx-auto mt-6">
        
        {/* Pending Approval Banner */}
        {status === 'pending' && !isSubAdmin && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between animate-fade-in">
            <div className="flex items-start sm:items-center gap-3 text-amber-900">
              <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0 border border-amber-200">
                <svg className="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h3 className="font-bold">Registration Pending Approval</h3>
                <p className="text-sm text-amber-700/80 mt-0.5">This user just registered and needs admin approval to access their dashboard.</p>
              </div>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button 
                onClick={() => {
                  if (window.confirm("Are you sure you want to completely reject and delete this user?")) {
                    handleUpdateProfile('rejected');
                  }
                }}
                disabled={saving}
                className="flex-1 sm:flex-none px-4 py-2 bg-white text-red-600 border border-red-200 hover:bg-red-50 hover:border-red-300 rounded-xl text-sm font-bold transition-colors disabled:opacity-50"
              >
                Reject & Delete
              </button>
              <button 
                onClick={() => handleUpdateProfile('new')}
                disabled={saving}
                className="flex-1 sm:flex-none px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-bold shadow-sm transition-colors disabled:opacity-50 flex justify-center items-center gap-2"
              >
                {saving ? (
                   <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                     <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                     <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                   </svg>
                ) : (
                  'Approve Account'
                )}
              </button>
            </div>
          </div>
        )}

        {/* Top Summary Card */}
        <div className="bg-surface rounded-2xl border border-border shadow-subtle p-5 lg:p-6 mb-6 flex flex-col lg:flex-row gap-6 lg:items-center justify-between">
          
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xl shrink-0">
              {client.name?.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground font-sora">{client.name}</h2>
              <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                {client.client_id && (
                  <span className="px-2 py-0.5 bg-accent/10 text-accent text-[10px] font-bold rounded-lg border border-accent/20 uppercase tracking-wider">
                    {client.client_id}
                  </span>
                )}
                {!isSubAdmin && client.phone && (
                  <a href={`tel:+91${client.phone}`} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary font-medium transition-colors">
                    <Phone size={14} /> +91 {client.phone}
                  </a>
                )}
                {!isSubAdmin && client.email && (
                  <a href={`mailto:${client.email}`} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary font-medium transition-colors">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    {client.email}
                  </a>
                )}
              </div>
            </div>
          </div>

          {!isSubAdmin && (
            <div className="flex-1 max-w-md w-full flex flex-col gap-3">
              {/* Vault Balance Card */}
              <div className="bg-slate-900 rounded-xl p-4 shadow-sm border border-slate-800 relative overflow-hidden flex items-center justify-between group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 transition-colors"></div>
                <div className="relative z-10">
                  <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                    Vault Balance
                  </p>
                  <p className="text-xl font-bold text-white font-sora">
                    ₹{(client.vault_balance || 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <button 
                  onClick={() => setActiveTab('vault')}
                  className="relative z-10 bg-background hover:bg-background/90 text-foreground px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm"
                >
                  Manage
                </button>
              </div>

              {/* Invoiced Progress */}
              <div className="bg-muted/30 rounded-xl p-4 border border-border">
                <div className="flex justify-between items-end mb-2">
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Total Invoiced (Billed)</p>
                    <p className="text-sm font-bold text-foreground">
                      ₹{totalPaid.toLocaleString('en-IN')} <span className="text-muted-foreground font-medium text-xs">/ ₹{totalInvoiced.toLocaleString('en-IN')}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${balanceDue > 0 ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'}`}>
                      {balanceDue > 0 ? `₹${balanceDue.toLocaleString('en-IN')} Due` : 'Paid'}
                    </span>
                  </div>
                </div>
                <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden border border-border">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${paymentProgress === 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                    style={{ width: `${Math.min(paymentProgress, 100)}%` }}
                  ></div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Custom Tab Navigation */}
        <div className="flex flex-wrap border-b border-border mb-6 sticky top-[60px] lg:top-[68px] z-10 bg-background pt-2 px-4 lg:mx-0 lg:px-0">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 py-3 px-4 lg:px-6 text-sm font-bold whitespace-nowrap transition-colors relative ${
                activeTab === tab.id ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.icon}
              {tab.label}
              {activeTab === tab.id && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t-full"></div>
              )}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        <div className="animate-fade-in">
          
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {!isSubAdmin && (
                <div className="bg-surface rounded-2xl shadow-subtle border border-border overflow-hidden">
                  <div className="p-5 border-b border-border bg-muted/30 flex justify-between items-center">
                    <h3 className="font-bold text-foreground">Account Management</h3>
                  </div>
                  <div className="p-5 flex flex-col sm:flex-row gap-4 items-end">
                    <div className="flex-1 w-full">
                      <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Update Status</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground"
                      >
                        <option value="pending">Pending Approval</option>
                        <option value="new">New</option>
                        <option value="in-progress">In-Progress (Advance Paid)</option>
                        <option value="active">Active (Fully Paid)</option>
                        <option value="inactive">Inactive</option>
                        <option value="blocked">Blocked</option>
                        <option value="deleted">Deleted (Soft Delete)</option>
                        <option value="rejected">Reject & Delete Profile</option>
                      </select>
                    </div>
                    <div className="flex-1 w-full">
                      <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Referral Code (Optional)</label>
                      <input
                        type="text"
                        value={client.referredBy || ''}
                        onChange={(e) => setClient(prev => ({ ...prev, referredBy: e.target.value.trim().toUpperCase() }))}
                        placeholder="Enter referrer's phone/code"
                        className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground uppercase"
                      />
                    </div>
                    <Button onClick={() => {
                        handleUpdateProfile(status);
                        if (client.referredBy) {
                          updateDoc(doc(db, 'users', id), { referredBy: client.referredBy }).catch(console.error);
                        }
                      }} 
                      loading={saving} 
                      className="w-full sm:w-auto h-11 shrink-0 rounded-xl"
                    >
                      <Save size={16} className="mr-2" /> Save Updates
                    </Button>
                  </div>
                  
                  <div className="p-5 border-t border-border">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-bold text-foreground">Call Experts Access</h4>
                        <p className="text-xs text-muted-foreground mt-0.5">Allow this client to view on-field specialists' contacts.</p>
                      </div>
                      <label className={`relative inline-flex items-center ${isSubAdmin ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                        <input 
                          type="checkbox" 
                          className="sr-only peer" 
                          disabled={isSubAdmin}
                          checked={client.expert_access_granted || false}
                          onChange={async (e) => {
                            if (isSubAdmin) return;
                            const val = e.target.checked;
                            setClient(prev => ({ ...prev, expert_access_granted: val }));
                            await updateDoc(doc(db, 'users', id), { expert_access_granted: val });
                          }}
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>

                    {client.expert_access_granted && (
                      <div className="mt-5 p-4 bg-slate-50/80 rounded-xl border border-border">
                        <h5 className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-3">Assign Specific Experts</h5>
                        {activeExperts.length === 0 ? (
                          <p className="text-xs text-muted-foreground">No active experts available.</p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {activeExperts.map(expert => {
                              const isAssigned = (client.assigned_experts || []).includes(expert.id);
                              return (
                                <label key={expert.id} className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${isAssigned ? 'border-primary bg-primary/5' : 'border-border bg-white hover:border-primary/50'}`}>
                                  <input 
                                    type="checkbox" 
                                    className="mt-0.5 shrink-0"
                                    checked={isAssigned}
                                    onChange={async (e) => {
                                      const current = client.assigned_experts || [];
                                      const updated = e.target.checked 
                                        ? [...current, expert.id]
                                        : current.filter(eid => eid !== expert.id);
                                      
                                      setClient(prev => ({ ...prev, assigned_experts: updated }));
                                      await updateDoc(doc(db, 'users', id), { assigned_experts: updated });
                                    }}
                                  />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-foreground truncate">{expert.name}</p>
                                    <p className="text-[10px] text-muted-foreground truncate uppercase font-bold mt-0.5">{expert.role}</p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-5 border-t border-border flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Manual File Access</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">Force unlock all files for this client, bypassing payment checks.</p>
                    </div>
                    <label className={`relative inline-flex items-center ${isSubAdmin ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                      <input 
                        type="checkbox" 
                        className="sr-only peer" 
                        disabled={isSubAdmin}
                        checked={client.file_access_granted || false}
                        onChange={async (e) => {
                          if (isSubAdmin) return;
                          const val = e.target.checked;
                          setClient(prev => ({ ...prev, file_access_granted: val }));
                          await updateDoc(doc(db, 'users', id), { file_access_granted: val });
                        }}
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                    </label>
                  </div>

                  {!isSubAdmin && isMaster && client.role !== 'admin' && (
                    <div className="p-5 border-t border-border flex flex-col sm:flex-row gap-4 items-center">
                      <Button onClick={async () => {
                        if(window.confirm('Are you sure you want to make this user an Admin?')) {
                          setSaving(true);
                          try {
                            await updateDoc(doc(db, 'users', id), { role: 'admin' });
                            setClient(prev => ({...prev, role: 'admin'}));
                            alert('User is now an Admin!');
                          } catch(e) { alert('Failed'); }
                          setSaving(false);
                        }
                      }} disabled={saving} className="w-full sm:w-auto h-11 shrink-0 rounded-xl bg-purple-100 text-purple-700 hover:bg-purple-200">
                        <ShieldAlert size={16} className="mr-2" /> Make Admin
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {!isSubAdmin && (
                <div className="bg-surface rounded-2xl shadow-subtle border border-border overflow-hidden">
                  <div className="p-5 border-b border-border bg-muted/30">
                    <h3 className="font-bold text-foreground">Date of Birth</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">Used by the birthday automation to send WhatsApp greetings.</p>
                  </div>
                  <div className="p-5 flex flex-col sm:flex-row gap-4 items-end">
                    <div className="flex-1 w-full">
                      <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
                        Date of Birth (YYYY-MM-DD)
                      </label>
                      <input
                        type="date"
                        value={dobInput}
                        onChange={e => setDobInput(e.target.value)}
                        className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground"
                      />
                    </div>
                    <Button
                      onClick={handleSaveDob}
                      disabled={!dobInput || savingDob}
                      loading={savingDob}
                      className="w-full sm:w-auto h-11 shrink-0 rounded-xl"
                    >
                      <Save size={16} className="mr-2" /> Save DOB
                    </Button>
                  </div>
                </div>
              )}

              {!isSubAdmin && isMaster && (
                <div className="bg-red-50/50 rounded-2xl shadow-sm border border-red-100 overflow-hidden mb-6">
                  <div className="p-5 border-b border-red-100 bg-red-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <h3 className="font-bold text-red-900 flex items-center gap-2"><Trash2 size={18} /> Danger Zone</h3>
                      <p className="text-xs text-red-700 mt-1 font-medium">Permanent deletion actions. These cannot be undone.</p>
                    </div>
                  </div>
                  <div className="p-5 flex flex-col sm:flex-row gap-4">
                    <Button 
                      onClick={() => handleDeleteUser(false)} 
                      loading={deleting} 
                      className="bg-white hover:bg-red-50 text-red-700 border border-red-200 shadow-sm"
                    >
                      Wipe Data Only
                    </Button>
                    <Button 
                      onClick={() => handleDeleteUser(true)} 
                      loading={deletingProfile} 
                      className="bg-red-600 hover:bg-red-700 text-white shadow-sm"
                    >
                      Delete Entire Profile
                    </Button>
                  </div>
                </div>
              )}

              {!isSubAdmin && (
                <div className="bg-surface rounded-2xl shadow-subtle border border-border overflow-hidden">
                  <div className="p-5 border-b border-border bg-muted/30 flex justify-between items-center">
                    <h3 className="font-bold text-foreground">Assign Sub-Admins</h3>
                  </div>
                  <div className="p-5">
                    {assignedSubAdmins.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-4">
                        {assignedSubAdmins.map(subId => {
                          const sub = availableSubAdmins.find(s => s.id === subId) || { name: subId };
                          return (
                            <span key={subId} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-xs font-bold border border-primary/20">
                              {sub.name || sub.phone}
                              <button onClick={() => handleRemoveSubAdmin(subId)} className="hover:text-red-500 transition-colors ml-1">
                                <Trash2 size={14} />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex flex-col sm:flex-row gap-3 items-end">
                      <div className="flex-1 w-full">
                        <select
                          value={selectedSubAdmin}
                          onChange={(e) => setSelectedSubAdmin(e.target.value)}
                          className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground"
                        >
                          <option value="">Select a Sub-Admin...</option>
                          {availableSubAdmins.filter(s => !assignedSubAdmins.includes(s.id)).map(sub => (
                            <option key={sub.id} value={sub.id}>{sub.name || sub.phone}</option>
                          ))}
                        </select>
                      </div>
                      <Button onClick={handleAssignSubAdmin} disabled={!selectedSubAdmin} loading={assigning} className="bg-primary hover:bg-primary/90 text-primary-foreground w-full sm:w-auto h-11 shrink-0 rounded-xl">
                        <Plus size={16} className="mr-2" /> Assign
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h3 className="font-bold text-foreground mb-4 ml-1 text-lg font-sora">Comprehensive Details</h3>
                <ClientDataTabs
                  user={client}
                  onSave={handleUpdateTabs}
                  isSaving={saving}
                  isAdmin={true}
                  currentUserId={adminUser?.uid}
                  hideUploads={true} // Hide uploads since we have a dedicated tab
                  hideLocation={true} // Hide location details per request
                />
              </div>
            </div>
          )}

          {/* DOCUMENTS TAB */}
          {activeTab === 'documents' && (
            <RequestDocumentManager clientId={id} isAdmin={true} currentUserId={adminUser?.uid} isSubAdmin={isSubAdmin} />
          )}

          {/* PAYMENTS TAB */}
          {activeTab === 'payments' && (
            <div className="w-full max-w-6xl">
              <InvoiceGenerator
                clientId={id}
                clientName={client.name}
                clientPhone={client.phone}
                clientAddress={extractAddress(client)}
                clientVaultBalance={client.vault_balance || 0}
                prefillRequestIds={location.state?.prefillData?.from_request ? [location.state.prefillData.from_request] : []}
              />
            </div>
          )}

          {/* REQUESTS TAB */}
          {activeTab === 'requests' && (
            <AdminRequestsTab requests={requests} client={client} setShowModal={setShowModal} isSubAdmin={isSubAdmin} availableSubAdmins={availableSubAdmins} clientId={id} />
          )}

          {/* VAULT TAB */}
          {activeTab === 'vault' && (
            <div className="space-y-6 max-w-5xl">
              
              {/* Wallet Summary Card */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-800 text-white md:col-span-2 relative overflow-hidden">
                  <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/5 rounded-full blur-2xl"></div>
                  <div className="relative z-10">
                    <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <CreditCard size={14} /> Current Wallet Balance
                    </p>
                    <p className="text-4xl font-black font-sora">₹{(client.vault_balance || 0).toLocaleString('en-IN')}</p>
                  </div>
                </div>
                <div className="bg-surface rounded-2xl p-5 shadow-sm border border-border">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Total Discounts</p>
                  <p className="text-xl font-bold text-emerald-600">₹{(client.total_wallet_savings || 0).toLocaleString('en-IN')}</p>
                </div>
                <div className="bg-surface rounded-2xl p-5 shadow-sm border border-border">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Last Transaction</p>
                  <p className="text-sm font-bold text-foreground mt-1">
                    {vaultHistory.length > 0 && vaultHistory[0].created_at?.toDate 
                      ? vaultHistory[0].created_at.toDate().toLocaleDateString('en-IN') 
                      : 'None'}
                  </p>
                </div>
              </div>

              {/* Add Funds Card */}
              <div className="bg-surface rounded-2xl shadow-subtle border border-border overflow-hidden">
                <div className="p-5 border-b border-border bg-muted/30 flex items-center justify-between">
                  <h3 className="font-bold text-foreground flex items-center gap-2">
                    <CreditCard size={18} className="text-primary" /> Manage Wallet Balance
                  </h3>
                </div>
                <form onSubmit={handleAddFunds} className="p-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div>
                      <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Amount (₹)</label>
                      <input 
                        type="number" 
                        value={vaultAmount}
                        onChange={e => setVaultAmount(e.target.value)}
                        placeholder="e.g. 5000"
                        className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground"
                        required
                        min="1"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Reference ID (Optional)</label>
                      <input 
                        type="text" 
                        value={vaultRef}
                        onChange={e => setVaultRef(e.target.value)}
                        placeholder="UPI Txn ID or Cheque No."
                        className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button type="submit" loading={vaultLoading} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-[46px]">
                        <Plus size={16} className="mr-2" /> Add Funds
                      </Button>
                    </div>
                  </div>
                </form>
              </div>

              {/* Transaction Ledger */}
              <div className="bg-surface rounded-2xl shadow-subtle border border-border overflow-hidden">
                <div className="p-5 border-b border-border bg-muted/30">
                  <h3 className="font-bold text-foreground">Transaction Audit Ledger</h3>
                </div>
                <div className="overflow-x-auto pb-4 no-scrollbar">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="bg-muted/30 border-b border-border text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                        <th className="p-4">Txn ID / Date</th>
                        <th className="p-4">Type / Ref</th>
                        <th className="p-4 text-right">Amount</th>
                        <th className="p-4 text-right">Balance After</th>
                        <th className="p-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {vaultHistory.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="p-8 text-center text-muted-foreground italic font-medium text-sm">No wallet transactions available.</td>
                        </tr>
                      ) : (
                        vaultHistory.map(tx => {
                          const isCredit = ['Wallet Topup', 'Wallet Credit', 'Wallet Refund', 'Wallet Cashback'].includes(tx.transaction_type);
                          return (
                            <tr key={tx.id} className="hover:bg-muted/30 transition-colors">
                              <td className="p-4">
                                <p className="text-[11px] font-mono text-muted-foreground">#{tx.transaction_id || tx.id}</p>
                                <p className="text-xs font-semibold text-foreground mt-0.5">
                                  {tx.created_at?.toDate ? tx.created_at.toDate().toLocaleString('en-IN') : 'Just now'}
                                </p>
                              </td>
                              <td className="p-4">
                                <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                                  isCredit ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                                }`}>
                                  {tx.transaction_type}
                                </span>
                                {tx.invoice_id && (
                                  <p className="text-[10px] font-mono text-muted-foreground mt-1">Inv: #{tx.invoice_id.toUpperCase()}</p>
                                )}
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex flex-col items-end">
                                  <span className={`text-sm font-bold ${isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                                    {isCredit ? '+' : '-'}₹{(tx.final_amount || tx.original_amount).toLocaleString('en-IN')}
                                  </span>
                                  {tx.discount_amount > 0 && (
                                    <span className="text-[10px] font-medium text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 mt-1 whitespace-nowrap">
                                      Saved ₹{tx.discount_amount.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-4 text-right text-sm font-bold text-foreground">
                                ₹{(tx.balance_after || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="p-4 text-center">
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 uppercase tracking-wider">
                                  {tx.status || 'Completed'}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* COMMUNICATIONS TAB */}
          {activeTab === 'communications' && (
            <AdminCommunicationsTab client={client} adminUser={adminUser} clientId={id} />
          )}

          {['documents', 'payments', 'requests'].includes(activeTab) && (
            <div className="flex justify-center mt-8 pb-8">
              <button onClick={() => setLimitCount(p => p + 50)} className="px-6 py-2.5 bg-muted text-foreground hover:bg-muted/80 rounded-xl font-bold text-sm transition-colors border border-border shadow-sm">
                Load Older Records
              </button>
            </div>
          )}

        </div>
      </div>

      {showModal && !isSubAdmin && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex justify-center items-end sm:items-center">
          <div className="bg-background w-full sm:max-w-2xl sm:rounded-2xl h-[95vh] sm:h-[85vh] flex flex-col shadow-2xl animate-slide-up">
            <div className="flex-1 overflow-y-auto custom-scrollbar">
              <ServiceRequestModal
                user={client}
                onClose={() => {
                  setShowModal(false);
                  // Refresh the page since we use manual fetch now instead of snapshot
                  setTimeout(() => window.location.reload(), 500);
                }}
                isAdmin={true}
                isSubAdmin={isSubAdmin}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Subcomponents for Tabs
// ----------------------------------------------------------------------------

function AdminCommunicationsTab({ client, adminUser, clientId }) {
  const [commsType, setCommsType] = useState('email'); // email or push
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    // Fetch comms logs
    const unsub = onSnapshot(query(collection(db, 'notifications'), where('userId', '==', clientId)), (snap) => {
      const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      msgs.sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setLogs(msgs);
    });
    return () => unsub();
  }, [clientId]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!message) return;
    setSending(true);

    try {
      // Always send Push & In-App Notification
      await createNotification({
        userId: clientId,
        title: subject || 'Message from Admin',
        message: message,
        type: 'custom_admin_message',
        link: '/client/dashboard'
      });

      // Always send Email if client has an email
      if (client.email) {
        await addDoc(collection(db, 'mail'), {
          to: client.email,
          message: {
            subject: subject || 'Message from Admin - SurveyVault',
            html: `<p>Dear ${client.name},</p><p>${message.replace(/\n/g, '<br/>')}</p><br/><p>Best regards,<br/>SurveyVault Team</p>`
          },
          status: 'pending',
          createdAt: serverTimestamp(),
          userId: clientId
        });
      }
      
      alert('Communication sent successfully (Push, In-App, and Email)!');
      setSubject('');
      setMessage('');
    } catch (err) {
      console.error(err);
      alert('Failed to send communication.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-surface rounded-2xl shadow-subtle border border-border overflow-hidden">
        <div className="p-5 border-b border-border bg-muted/30 flex items-center justify-between">
          <h3 className="font-bold text-foreground flex items-center gap-2">
            <Send size={18} className="text-primary" /> Send Custom Communication
          </h3>
        </div>
        <form onSubmit={handleSend} className="p-6 space-y-4">
          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 p-3 rounded-xl text-xs font-medium">
            This message will be sent to the client via <strong>Push Notification</strong>, <strong>In-App Notification</strong>, and <strong>Email</strong> (if they have one registered).
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Subject / Title</label>
            <input 
              type="text" 
              value={subject}
              onChange={e => setSubject(e.target.value)}
              placeholder="E.g. Important Update Regarding Your Survey"
              className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Message <span className="text-red-500">*</span></label>
            <textarea 
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Type your message here..."
              rows={5}
              required
              className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground resize-none"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={sending} className="bg-primary text-primary-foreground hover:bg-primary/90 px-6 rounded-xl">
              <Send size={16} className="mr-2" /> Send Communication
            </Button>
          </div>
        </form>
      </div>

      <div className="bg-surface rounded-2xl shadow-subtle border border-border overflow-hidden">
        <div className="p-5 border-b border-border bg-muted/30 flex items-center justify-between">
          <h3 className="font-bold text-foreground">Communication Log (Push & System)</h3>
        </div>
        <div className="divide-y divide-border">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground italic text-sm">No communications logged yet.</div>
          ) : (
            logs.map(log => (
              <div key={log.id} className="p-4 hover:bg-muted/30 transition-colors flex gap-4">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <Megaphone size={16} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-foreground">{log.title}</h4>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{log.message}</p>
                  <p className="text-[10px] text-muted-foreground font-mono mt-2">
                    {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString('en-IN') : 'Just now'}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
// Subcomponents for Tabs
// ----------------------------------------------------------------------------

function AdminDocumentsTab({ files, clientId, adminUser, isSubAdmin }) {
  const [uploading, setUploading] = useState({});
  const fileInputRef = useRef(null);
  const [activeCategory, setActiveCategory] = useState(null);
  const [expandedGroups, setExpandedGroups] = useState({});

  const toggleGroup = (id) => setExpandedGroups(prev => ({ ...prev, [id]: !prev[id] }));

  const deliverablesCount = files.filter(f => f.category === 'final_deliverable').length;

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file || !activeCategory) return;
    e.target.value = null;

    const ext = file.name.split('.').pop().toLowerCase();
    const catId = activeCategory;
    setUploading(prev => ({ ...prev, [catId]: { progress: 0, file: file.name } }));

    try {
      const safeName = `${Date.now()}_${file.name}`;
      const storageRef = ref(storage, `clients/${clientId}/${catId}_${safeName}`);
      
      let uploadData = file;
      try {
        if (file.arrayBuffer) {
          uploadData = await file.arrayBuffer();
        } else {
          uploadData = new Blob([file], { type: file.type || 'application/octet-stream' });
        }
      } catch (e) {
        console.warn('Fallback file conversion failed', e);
      }

      const task = uploadBytesResumable(storageRef, uploadData, {
        contentType: file.type || 'application/octet-stream',
        ...fileMetadata(clientId, isSubAdmin ? 'subadmin' : 'admin', adminUser?.uid || clientId),
      });

      task.on('state_changed',
        (snap) => {
          const progress = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
          setUploading(prev => ({ ...prev, [catId]: { ...prev[catId], progress } }));
        },
        (error) => {
          console.error(error);
          setUploading(prev => { const n = { ...prev }; delete n[catId]; return n; });
          alert('Upload failed: ' + error.message);
        },
        async () => {
          const url = await getDownloadURL(task.snapshot.ref);
          const catFiles = files.filter(f => f.category === catId);
          const versionNumber = catFiles.length + 1;

          await addDoc(collection(db, 'files'), {
            client_id: clientId,
            category: catId,
            url,
            file_name: file.name,
            file_type: ext,
            mime_type: file.type || '',
            size: file.size,
            timestamp: serverTimestamp(),
            storage_path: task.snapshot.ref.fullPath,
            uploaded_by: isSubAdmin ? 'subadmin' : 'admin',
            uploaded_by_uid: adminUser?.uid || clientId,
            version_number: versionNumber,
            visibility: isSubAdmin ? 'admin_only' : 'client_visible',
          });

          const catLabel = DOCUMENT_CATEGORIES.find(c => c.id === catId)?.label || 'Document';
          if (!isSubAdmin) {
            await createNotification({
              userId: clientId,
              title: 'New Document Uploaded',
              message: `A new document (${catLabel}) has been added to your account.`,
              type: 'file_uploaded',
              link: '/client/vault',
            });
          }

          setUploading(prev => { const n = { ...prev }; delete n[catId]; return n; });
          // auto expand group on upload
          setExpandedGroups(prev => ({ ...prev, [catId]: true }));
        }
      );
    } catch (err) {
      console.error(err);
      setUploading(prev => { const n = { ...prev }; delete n[catId]; return n; });
    }
  };

  const handleDelete = async (fileDoc) => {
    if (!window.confirm('Are you sure you want to delete this document?')) return;
    try {
      if (fileDoc.storage_path) await deleteObject(ref(storage, fileDoc.storage_path));
      await deleteDoc(doc(db, 'files', fileDoc.id));
    } catch (err) {
      console.error('Delete error:', err);
      alert('Could not delete file.');
    }
  };

  const handleApprove = async (fileDoc) => {
    try {
      await updateDoc(doc(db, 'files', fileDoc.id), { visibility: 'client_visible' });
      alert('File is now visible to the client.');
    } catch (err) {
      console.error('Approve error:', err);
      alert('Could not approve file.');
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <input type="file" ref={fileInputRef} onChange={handleFileSelect} className="hidden" accept={activeCategory ? DOCUMENT_CATEGORIES.find(c => c.id === activeCategory)?.accepts : '*'} />

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-surface p-4 rounded-2xl border border-border shadow-subtle flex flex-col justify-center">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Total Files</p>
          <p className="text-2xl font-bold text-foreground font-sora">{files.length}</p>
        </div>
        <div className="bg-surface p-4 rounded-2xl border border-border shadow-subtle flex flex-col justify-center">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Deliverables</p>
          <p className="text-2xl font-bold text-emerald-600 font-sora">{deliverablesCount}</p>
        </div>
        <div className="bg-surface p-4 rounded-2xl border border-border shadow-subtle flex flex-col justify-center col-span-2 md:col-span-2">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Latest Upload</p>
          <p className="text-sm font-semibold text-foreground truncate">
            {files[0]?.file_name || 'No files yet'}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {files[0]?.timestamp?.toDate ? files[0].timestamp.toDate().toLocaleDateString() : '—'}
          </p>
        </div>
      </div>

      {/* Accordion Groups */}
      <div className="space-y-3">
        {DOCUMENT_CATEGORIES.map(cat => {
          const catFiles = files.filter(f => f.category === cat.id).sort((a, b) => (b.version_number || 0) - (a.version_number || 0));
          const isExpanded = expandedGroups[cat.id];
          const hasFiles = catFiles.length > 0;
          const isUploading = uploading[cat.id];

          return (
            <div key={cat.id} className="bg-surface rounded-2xl border border-border shadow-subtle overflow-hidden transition-all duration-200">
              
              {/* Accordion Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-surface hover:bg-muted/30 transition-colors cursor-pointer" onClick={() => toggleGroup(cat.id)}>
                <div className="flex items-center gap-3">
                  <button className="text-muted-foreground hover:text-foreground focus:outline-none">
                    {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                  </button>
                  <div>
                    <h4 className="text-sm font-bold text-foreground leading-tight">{cat.label}</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">{catFiles.length} file{catFiles.length !== 1 ? 's' : ''}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-3 mt-3 sm:mt-0 pl-9 sm:pl-0" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => { setActiveCategory(cat.id); setTimeout(() => fileInputRef.current?.click(), 0); }}
                    disabled={!!isUploading}
                    className="shrink-0 px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <UploadCloud size={14} /> Upload
                  </button>
                </div>
              </div>

              {/* Upload Progress */}
              {isUploading && (
                <div className="px-4 py-2 bg-primary/5 border-t border-border flex items-center gap-3">
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${isUploading.progress}%` }}></div>
                  </div>
                  <span className="text-[10px] font-bold text-primary">{isUploading.progress}%</span>
                </div>
              )}

              {/* Accordion Body (File Rows) */}
              {isExpanded && (
                <div className="border-t border-border bg-muted/20 p-4">
                  {!hasFiles ? (
                    <p className="text-xs text-muted-foreground italic text-center py-2">No documents in this category.</p>
                  ) : (
                    <div className="space-y-2">
                      {catFiles.map((file, idx) => {
                        const uploader = file.uploaded_by || file.uploadedBy;
                        const isAdminFile = uploader === 'admin';
                        const vNum = file.version_number || (catFiles.length - idx);

                        return (
                          <div key={file.id || `${cat.id}_${idx}`} className="flex flex-wrap items-center justify-between gap-3 p-3 bg-surface border border-border rounded-xl shadow-sm hover:border-primary/30 transition-colors">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                                V{vNum}
                              </span>
                              <div className="min-w-0">
                                <a href={file.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary hover:underline truncate block">
                                  {file.file_name}
                                </a>
                                <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground font-medium">
                                  <span className={`px-1.5 py-0.5 rounded-md text-[9px] uppercase border ${isAdminFile ? 'bg-blue-500/10 text-blue-600 border-blue-500/20' : (uploader === 'subadmin' ? 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20' : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20')}`}>
                                    {isAdminFile ? 'Admin' : (uploader === 'subadmin' ? 'Sub-Admin' : 'Client')}
                                  </span>
                                  {file.visibility === 'admin_only' && (
                                    <span className="px-1.5 py-0.5 rounded-md text-[9px] uppercase bg-amber-500/10 text-amber-600 border border-amber-500/20 font-bold flex items-center gap-1">
                                      <Lock size={10} /> Pending Review
                                    </span>
                                  )}
                                  <span>{formatBytes(file.size)}</span>
                                  <span>•</span>
                                  <span>{file.timestamp?.toDate ? file.timestamp.toDate().toLocaleDateString() : 'Just now'}</span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <a href={file.url} target="_blank" rel="noopener noreferrer" className="p-2 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="View">
                                <Eye size={16} />
                              </a>
                              <a href={file.url} download className="p-2 text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10 rounded-lg transition-colors" title="Download">
                                <Download size={16} />
                              </a>
                              {!isSubAdmin && file.visibility === 'admin_only' && (
                                <button onClick={() => handleApprove(file)} className="p-2 text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10 rounded-lg transition-colors" title="Approve & Show to Client">
                                  <CheckCircle size={16} />
                                </button>
                              )}
                              {!isSubAdmin && (
                                <button onClick={() => handleDelete(file)} className="p-2 text-muted-foreground hover:text-red-600 hover:bg-red-500/10 rounded-lg transition-colors" title="Delete">
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

            </div>
          );
        })}
      </div>
    </div>
  );
}

function AdminRequestsTab({ requests, client, setShowModal, isSubAdmin, availableSubAdmins, clientId }) {
  const [expandedReq, setExpandedReq] = useState(null);
  const [servicesMap, setServicesMap] = useState({});

  const handleAssignSubadmin = async (requestId, subadminId) => {
    try {
      await updateDoc(doc(db, 'service_requests', requestId), { assigned_subadmin_id: subadminId });
      
      if (subadminId) {
        const currentSubAdmins = client.assigned_subadmins || [];
        if (!currentSubAdmins.includes(subadminId)) {
          const updatedList = [...currentSubAdmins, subadminId];
          await updateDoc(doc(db, 'users', clientId), { assigned_subadmins: updatedList });
        }

        // Notify the subadmin
        await createNotification({
          userId: subadminId,
          title: "New Task Assigned",
          message: `You have been assigned to service request #${requestId.slice(-6).toUpperCase()}`,
          type: "task_assigned",
          link: "/subadmin/dashboard",
        });
      }
    } catch (err) {
      console.error("Error assigning subadmin:", err);
      alert("Failed to assign subadmin");
    }
  };

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const snap = await getDocs(collection(db, 'services'));
        const map = {};
        snap.forEach(doc => {
          map[doc.id] = doc.data().label;
        });
        setServicesMap(map);
      } catch (err) {
        console.error('Error fetching services for map', err);
      }
    };
    fetchServices();
  }, []);

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex justify-between items-center bg-surface p-4 rounded-2xl border border-border shadow-subtle mb-4">
        <div>
          <h3 className="font-bold text-foreground">Service Requests</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Manage surveys and applications</p>
        </div>
        {!isSubAdmin && (
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground font-bold rounded-xl text-sm hover:bg-primary/90 transition-all shadow-sm"
          >
            <Plus size={16} /> New Request
          </button>
        )}
      </div>

      {requests.length === 0 ? (
        <div className="p-10 text-center bg-surface rounded-2xl border border-border shadow-subtle text-muted-foreground font-medium text-sm">
          No service requests found for this client.
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req, idx) => {
        const isExpanded = expandedReq === req.id;
        const dateStr = req.created_at?.toDate ? req.created_at.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent';
        
        return (
          <div key={req.id} className="bg-surface rounded-2xl border border-border shadow-subtle overflow-hidden transition-all duration-200">
            {/* Header */}
            <div 
              onClick={() => setExpandedReq(isExpanded ? null : req.id)}
              className={`p-4 sm:p-5 cursor-pointer hover:bg-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${isExpanded ? 'bg-primary/5' : ''}`}
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center text-muted-foreground font-bold shrink-0 shadow-inner">
                  #{requests.length - idx}
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-sm md:text-base capitalize">{servicesMap[req.service_type || req.serviceType] || req.service_type || req.serviceType || 'General Survey'}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <Clock size={12} className="text-muted-foreground" />
                    <p className="text-xs text-muted-foreground font-medium">{dateStr}</p>
                    {req.phone && !isSubAdmin && (
                      <>
                        <span className="opacity-50 text-muted-foreground">•</span>
                        <p className="text-xs text-muted-foreground font-medium">+91 {req.phone}</p>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto pl-14 sm:pl-0">
                {!isSubAdmin && (
                  <label className="relative inline-flex items-center cursor-pointer mr-2" title="Manual File Access for this Request" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[10px] font-bold mr-2 text-muted-foreground uppercase tracking-wider hidden sm:block">File Access</span>
                    <input 
                      type="checkbox" 
                      className="sr-only peer" 
                      checked={req.file_access_granted || false}
                      onChange={async (e) => {
                        e.stopPropagation();
                        const val = e.target.checked;
                        try {
                          await updateDoc(doc(db, 'service_requests', req.id), { file_access_granted: val });
                        } catch (err) {
                          console.error("Failed to update file access", err);
                        }
                      }}
                    />
                    <div className="w-8 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-emerald-500"></div>
                  </label>
                )}
                <span className={`px-3 py-1 rounded-md border text-[10px] uppercase font-bold tracking-wider ${
                  req.status === 'completed' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' :
                  req.status === 'in-progress' ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' :
                  'bg-muted text-muted-foreground border-border'
                }`}>
                  {req.status || 'PENDING'}
                </span>
                <ChevronDown size={20} className={`text-muted-foreground transition-transform duration-300 ${isExpanded ? 'rotate-180 text-foreground' : ''}`} />
              </div>
            </div>

            {/* Expanded Body */}
            {isExpanded && (
              <div className="p-5 sm:p-6 bg-muted/20 border-t border-border">
                
                {!isSubAdmin && availableSubAdmins && (
                  <div className="mb-6 bg-surface p-4 rounded-xl border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Assigned Sub-Admin</h4>
                      <p className="text-sm font-bold text-foreground">
                        {req.assigned_subadmin_id 
                          ? (availableSubAdmins.find(s => s.id === req.assigned_subadmin_id)?.name || 'Unknown') 
                          : 'Unassigned'}
                      </p>
                    </div>
                    <div className="w-full sm:w-64">
                      <select
                        value={req.assigned_subadmin_id || ''}
                        onChange={(e) => handleAssignSubadmin(req.id, e.target.value)}
                        className="w-full p-2.5 border border-border rounded-xl bg-background focus:ring-2 focus:ring-primary outline-none font-medium text-sm text-foreground"
                      >
                        <option value="">Unassigned</option>
                        {availableSubAdmins.map(sub => (
                          <option key={sub.id} value={sub.id}>{sub.name || sub.phone}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  
                  {!isSubAdmin && req.applicationDetails && (
                    <div className="bg-surface p-4 rounded-xl border border-border shadow-sm space-y-3">
                      <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b border-border/50 pb-2 flex items-center gap-2">
                        <Check size={14} className="text-emerald-500"/> Applicant Info
                      </h4>
                      {Object.entries(req.applicationDetails).map(([key, val]) => val && (
                        <div key={key} className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-muted-foreground uppercase tracking-wide">{key.replace(/_/g, ' ')}</span>
                          <span className="text-sm font-semibold text-foreground break-words">{val}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {!isSubAdmin && !req.applicationDetails && (
                    <div className="text-sm text-muted-foreground italic bg-surface p-4 rounded-xl border border-border">No application details provided.</div>
                  )}

                  {req.locationDetails ? (
                    <div className="bg-surface p-4 rounded-xl border border-border shadow-sm space-y-3">
                      <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b border-border/50 pb-2 flex items-center gap-2">
                        <Check size={14} className="text-emerald-500"/> Location Details
                      </h4>
                      {Object.entries(req.locationDetails).map(([key, val]) => val && !key.startsWith('boundary_') && (
                        <div key={key} className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-muted-foreground uppercase tracking-wide">{key.replace(/_/g, ' ')}</span>
                          <span className="text-sm font-semibold text-foreground break-words">{val}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground italic bg-surface p-4 rounded-xl border border-border">No location details provided.</div>
                  )}
                  {req.attachments && req.attachments.length > 0 && (
                    <div className="bg-surface p-4 rounded-xl border border-border shadow-sm space-y-3 col-span-1 md:col-span-2">
                      <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b border-border/50 pb-2 flex items-center gap-2">
                        <FileText size={14} className="text-emerald-500" /> Uploaded Files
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

                  {/* Boundaries */}
                  {req.locationDetails && Object.keys(req.locationDetails).some(k => k.startsWith('boundary_') && req.locationDetails[k]) && (
                    <div className="bg-surface p-4 rounded-xl border border-border shadow-sm space-y-3 col-span-1 md:col-span-2">
                      <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b border-border/50 pb-2 flex items-center gap-2">
                        <Check size={14} className="text-emerald-500"/> Boundaries & Measurements
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {['east', 'west', 'north', 'south'].map(dir => {
                          const b = {
                            survey_no: req.locationDetails[`boundary_${dir}_survey_no`],
                            name: req.locationDetails[`boundary_${dir}_name`],
                            address: req.locationDetails[`boundary_${dir}_address`],
                            measurements: req.locationDetails[`boundary_${dir}_measurement`]
                          };
                          // Support legacy boundaries object just in case
                          const legacyB = req.boundaries?.[dir] || {};
                          const combined = { ...b, ...legacyB };
                          if (Object.values(combined).every(v => !v)) return null;
                          return (
                            <div key={dir} className="p-3 bg-muted/30 rounded-lg border border-border">
                              <p className="text-[10px] font-bold text-primary uppercase tracking-widest mb-2">{dir}</p>
                              <div className="space-y-1">
                                {(combined.survey_no || combined.lpm_number) && <p className="text-xs text-foreground"><span className="font-bold text-muted-foreground">Survey/LPM:</span> {combined.survey_no || combined.lpm_number}</p>}
                                {combined.name && <p className="text-xs text-foreground"><span className="font-bold text-muted-foreground">Name:</span> {combined.name}</p>}
                                {combined.address && <p className="text-xs text-foreground"><span className="font-bold text-muted-foreground">Address:</span> {combined.address}</p>}
                                {combined.measurements && <p className="text-xs text-foreground"><span className="font-bold text-muted-foreground">Meas:</span> {combined.measurements}</p>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  
                </div>
              </div>
            )}
          </div>
        );
      })}
        </div>
      )}
    </div>
  );
}
