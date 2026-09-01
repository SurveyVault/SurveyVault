import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, doc, updateDoc, addDoc, deleteDoc, serverTimestamp, getDocs, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Calendar, User, DollarSign, Plus, X, StopCircle, CheckCircle, Search, MessageSquare, MapPin, Trash2, Download } from 'lucide-react';
import Button from '../../components/common/Button';
import { AnimatePresence } from 'framer-motion';
import SubscriptionChat from '../../components/shared/SubscriptionChat';
import useAuth from '../../hooks/useAuth';
import { exportToExcel } from '../../utils/exportExcel';

export default function AdminSubscriptions() {
  const { user } = useAuth();
  const [subscriptions, setSubscriptions] = useState([]);
  const [invoices, setInvoices] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [activeChatId, setActiveChatId] = useState(null);
  
  const [showModal, setShowModal] = useState(false);
  const [clients, setClients] = useState([]);
  const [subAdmins, setSubAdmins] = useState([]);
  const [availablePackages, setAvailablePackages] = useState([]);
  
  const [newSub, setNewSub] = useState({
    client_id: '',
    client_name: '',
    client_phone: '',
    service_name: '',
    amount: '',
    billing_cycle: 'monthly',
    assigned_subadmin_id: '',
    next_billing_date: new Date().toISOString().split('T')[0]
  });

  useEffect(() => {
    const q = query(collection(db, 'subscriptions'));
    const unsubSubs = onSnapshot(q, (snap) => {
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setSubscriptions(data);
      setLoading(false);
    });

    const unsubInvoices = onSnapshot(query(collection(db, 'invoices')), (snap) => {
      const invData = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Sort newest first
      invData.sort((a,b) => (b.created_at?.toMillis() || 0) - (a.created_at?.toMillis() || 0));
      const subInvoices = {};
      for (const inv of invData) {
        if (inv.subscription_id && !subInvoices[inv.subscription_id]) {
          subInvoices[inv.subscription_id] = inv;
        }
      }
      setInvoices(subInvoices);
    });

    // Fetch Sub-admins globally
    getDocs(query(collection(db, 'users'))).then(snap => {
      const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setSubAdmins(users.filter(u => u.role === 'subadmin'));
    });

    return () => {
      unsubSubs();
      unsubInvoices();
    };
  }, []);

  useEffect(() => {
    if (showModal) {
      getDocs(query(collection(db, 'users'))).then(snap => {
        const data = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(u => u.role === 'client');
        setClients(data);
      });
      getDoc(doc(db, 'settings', 'subscriptions')).then(snap => {
        if (snap.exists() && snap.data().packages) {
          setAvailablePackages(snap.data().packages);
        }
      });
    }
  }, [showModal]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const selectedClient = clients.find(c => c.id === newSub.client_id);
      await addDoc(collection(db, 'subscriptions'), {
        client_id: newSub.client_id,
        client_name: selectedClient?.name || 'Unknown',
        client_phone: selectedClient?.phone || '',
        service_name: newSub.service_name === 'Custom' ? (newSub.custom_service || '') : (newSub.service_name || ''),
        amount: Number(newSub.amount) || 0,
        billing_cycle: newSub.billing_cycle || 'monthly',
        assigned_subadmin_id: newSub.assigned_subadmin_id || '',
        status: 'active',
        next_billing_date: new Date(newSub.next_billing_date),
        created_at: serverTimestamp(),
      });
      setShowModal(false);
      setNewSub({ client_id: '', client_name: '', client_phone: '', service_name: '', amount: '', billing_cycle: 'monthly', assigned_subadmin_id: '', next_billing_date: new Date().toISOString().split('T')[0] });
    } catch (err) {
      console.error(err);
      alert('Failed to create subscription');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to permanently delete this subscription?")) return;
    try {
      await deleteDoc(doc(db, 'subscriptions', id));
    } catch (err) {
      console.error(err);
      alert('Failed to delete subscription');
    }
  };

  const toggleStatus = async (id, currentStatus) => {
    if (!window.confirm(`Are you sure you want to ${currentStatus === 'active' ? 'cancel' : 'activate'} this subscription?`)) return;
    try {
      await updateDoc(doc(db, 'subscriptions', id), {
        status: currentStatus === 'active' ? 'cancelled' : 'active',
        updated_at: serverTimestamp()
      });
    } catch (err) {
      console.error(err);
      alert('Failed to update status');
    }
  };

  const handleAssignSubadmin = async (subId, subAdminId) => {
    try {
      await updateDoc(doc(db, 'subscriptions', subId), {
        assigned_subadmin_id: subAdminId,
        updated_at: serverTimestamp()
      });
    } catch (err) {
      console.error(err);
      alert('Failed to assign sub-admin');
    }
  };

  const handleSendReminder = async (sub) => {
    if (!window.confirm(`Send payment reminder to ${sub.client_name}?`)) return;
    try {
      await addDoc(collection(db, 'notifications'), {
        userId: sub.client_id,
        title: 'Subscription Payment Reminder',
        message: `This is a reminder that your subscription payment of ₹${sub.amount} for ${sub.service_name} is due.`,
        type: 'payment_reminder',
        link: '/client/dashboard',
        read: false,
        createdAt: serverTimestamp(),
      });
      alert('Reminder sent successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to send reminder');
    }
  };

  const handleExport = () => {
    const exportData = filtered.map(sub => ({
      ID: sub.id,
      Client_Name: sub.client_name,
      Client_Phone: sub.client_phone,
      Service_Name: sub.service_name,
      Amount: sub.amount,
      Status: sub.status,
      Payment_Status: sub.paymentStatus,
      Next_Billing_Date: sub.next_billing_date?.toDate ? sub.next_billing_date.toDate().toLocaleDateString('en-IN') : new Date(sub.next_billing_date).toLocaleDateString('en-IN'),
      Created_At: sub.created_at?.toDate ? sub.created_at.toDate().toLocaleDateString('en-IN') : ''
    }));
    exportToExcel(exportData, 'Subscriptions', 'Subscriptions');
  };

  const processedSubscriptions = subscriptions.map(sub => {
    const latestInvoice = invoices[sub.id];
    let paymentStatus = 'unknown'; // default
    if (latestInvoice) {
      paymentStatus = (latestInvoice.payment_status === 'paid' || latestInvoice.balance_due === 0) ? 'paid' : 'unpaid';
    } else if (sub.status === 'active') {
      paymentStatus = 'paid'; // If active and no invoice, assume paid initially (or custom plan)
    }
    return { ...sub, paymentStatus, latestInvoice };
  });

  let filtered = processedSubscriptions.filter(s => 
    s.client_name?.toLowerCase().includes(search.toLowerCase()) || 
    s.service_name?.toLowerCase().includes(search.toLowerCase())
  );

  // Sorting
  filtered.sort((a, b) => {
    if (sortBy === 'date_desc') return (b.created_at?.toMillis() || 0) - (a.created_at?.toMillis() || 0);
    if (sortBy === 'date_asc') return (a.created_at?.toMillis() || 0) - (b.created_at?.toMillis() || 0);
    if (sortBy === 'amount_desc') return (b.amount || 0) - (a.amount || 0);
    if (sortBy === 'amount_asc') return (a.amount || 0) - (b.amount || 0);
    if (sortBy === 'type_asc') return (a.service_name || '').localeCompare(b.service_name || '');
    if (sortBy === 'paid') {
      if (a.paymentStatus === 'paid' && b.paymentStatus !== 'paid') return -1;
      if (b.paymentStatus === 'paid' && a.paymentStatus !== 'paid') return 1;
      return 0;
    }
    if (sortBy === 'unpaid') {
      if (a.paymentStatus === 'unpaid' && b.paymentStatus !== 'unpaid') return -1;
      if (b.paymentStatus === 'unpaid' && a.paymentStatus !== 'unpaid') return 1;
      return 0;
    }
    return 0;
  });

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Monthly <span className="text-blue-600">Subscriptions</span></h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Manage Recurring Billing</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <select 
            value={sortBy} 
            onChange={e => setSortBy(e.target.value)} 
            className="w-full sm:w-auto px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
          >
            <option value="date_desc">Newest First</option>
            <option value="date_asc">Oldest First</option>
            <option value="amount_desc">Amount (High to Low)</option>
            <option value="amount_asc">Amount (Low to High)</option>
            <option value="type_asc">Service Type (A-Z)</option>
            <option value="unpaid">Show Unpaid First</option>
            <option value="paid">Show Paid First</option>
          </select>
          <div className="relative w-full sm:w-64">
             <Search size={16} className="absolute left-3 top-3 text-slate-400" />
             <input type="text" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-100" />
          </div>
          <button onClick={handleExport} className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-sm font-bold rounded-xl transition-colors shrink-0 shadow-sm">
            <Download size={16} /> Export
          </button>
          <Button onClick={() => setShowModal(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl whitespace-nowrap shadow-md">
            <Plus size={16} className="mr-2" /> New Subscription
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="p-20 text-center font-bold text-slate-400">Loading Subscriptions...</div>
      ) : filtered.length === 0 ? (
        <div className="p-20 text-center text-slate-400 bg-white rounded-3xl border border-slate-200">No subscriptions found.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(sub => (
            <div key={sub.id} className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm relative overflow-hidden">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600"><User size={20}/></div>
                  <div>
                    <h3 className="font-bold text-slate-900 leading-tight">{sub.client_name}</h3>
                    <p className="text-xs text-slate-500">{sub.client_phone}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-1 items-end">
                  <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${sub.status === 'active' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                    {sub.status}
                  </span>
                  <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${sub.paymentStatus === 'paid' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : sub.paymentStatus === 'unpaid' ? 'bg-rose-50 text-rose-600 border border-rose-100' : 'bg-slate-50 text-slate-500'}`}>
                    {sub.paymentStatus === 'paid' ? 'Current Bill Paid' : sub.paymentStatus === 'unpaid' ? 'Current Bill Pending' : 'Unknown'}
                  </span>
                </div>
              </div>
              
              <div className="space-y-3 mb-5">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Service</p>
                  <p className="text-sm font-semibold text-slate-800">{sub.service_name}</p>
                </div>
                <div className="flex gap-4">
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Amount / {sub.billing_cycle === 'yearly' ? 'Year' : 'Month'}</p>
                    <p className="text-lg font-bold text-slate-900 flex items-center"><DollarSign size={16} className="text-slate-400 mr-0.5"/> {sub.amount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Next Billing</p>
                    <p className="text-sm font-semibold text-slate-800 flex items-center mt-1"><Calendar size={14} className="text-slate-400 mr-1"/> {sub.next_billing_date?.toDate ? sub.next_billing_date.toDate().toLocaleDateString('en-IN') : new Date(sub.next_billing_date).toLocaleDateString('en-IN')}</p>
                  </div>
                </div>
                {sub.land_details && (
                  <div className="mt-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1 mb-1"><MapPin size={12} /> Land Details (Visit: {sub.visit_day ? sub.visit_day + (['1','21','31'].includes(sub.visit_day.toString())?'st':['2','22'].includes(sub.visit_day.toString())?'nd':['3','23'].includes(sub.visit_day.toString())?'rd':'th') : 'N/A'})</p>
                    <p className="text-xs text-slate-700">{sub.land_details}</p>
                    {sub.location_coords && (
                      <a 
                        href={sub.location_coords.startsWith('http') ? sub.location_coords : `https://maps.google.com/?q=${sub.location_coords}`} 
                        target="_blank" rel="noopener noreferrer" 
                        className="inline-flex items-center gap-1 mt-2 px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-bold hover:bg-blue-200 transition-colors"
                      >
                        <MapPin size={12}/> View on Map
                      </a>
                    )}
                  </div>
                )}
                <div className="mt-3">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Assign Sub-Admin</p>
                  <select 
                    value={sub.assigned_subadmin_id || ''} 
                    onChange={e => handleAssignSubadmin(sub.id, e.target.value)}
                    className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white outline-none cursor-pointer"
                  >
                    <option value="">Unassigned</option>
                    {subAdmins.map(sa => <option key={sa.id} value={sa.id}>{sa.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setActiveChatId(activeChatId === sub.id ? null : sub.id)}
                    className="flex-1 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors text-blue-600 bg-blue-50 hover:bg-blue-100"
                  >
                    <MessageSquare size={14}/> {activeChatId === sub.id ? 'Close Chat' : 'Chat'}
                  </button>
                  <button 
                    onClick={() => toggleStatus(sub.id, sub.status)}
                    className={`flex-1 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors ${sub.status === 'active' ? 'text-amber-600 bg-amber-50 hover:bg-amber-100' : 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'}`}
                  >
                    {sub.status === 'active' ? <><StopCircle size={14}/> Cancel</> : <><CheckCircle size={14}/> Reactivate</>}
                  </button>
                  {sub.paymentStatus === 'unpaid' && (
                    <button 
                      onClick={() => handleSendReminder(sub)}
                      className="flex-1 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors text-indigo-600 bg-indigo-50 hover:bg-indigo-100"
                    >
                      Reminder
                    </button>
                  )}
                  <button 
                    onClick={() => handleDelete(sub.id)}
                    className="px-3 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors text-red-600 bg-red-50 hover:bg-red-100"
                    title="Delete Subscription"
                  >
                    <Trash2 size={14}/>
                  </button>
                </div>
                {activeChatId === sub.id && (
                  <SubscriptionChat subscriptionId={sub.id} user={user} isAdmin={true} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-slide-up">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">New Subscription</h3>
                <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
              </div>
              <form onSubmit={handleCreate} className="p-6 space-y-5">
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Select Client</label>
                  <select required value={newSub.client_id} onChange={e => setNewSub({...newSub, client_id: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none">
                    <option value="">Choose a client...</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Service/Package Name</label>
                  <select required value={newSub.service_name} onChange={e => {
                    const selected = availablePackages.find(p => p.title === e.target.value);
                    if (selected) {
                      setNewSub({...newSub, service_name: selected.title, amount: selected.amount});
                    } else {
                      setNewSub({...newSub, service_name: e.target.value, amount: ''});
                    }
                  }} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none">
                    <option value="" disabled>Select a package...</option>
                    {availablePackages.map(p => (
                      <option key={p.id} value={p.title}>{p.title} (₹{p.amount})</option>
                    ))}
                    <option value="Custom">Custom</option>
                  </select>
                  {newSub.service_name === 'Custom' && (
                    <input required placeholder="Custom Service Name" value={newSub.custom_service || ''} onChange={e => setNewSub({...newSub, custom_service: e.target.value})} className="w-full mt-2 p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Fee (₹)</label>
                    <input required type="number" min="0" value={newSub.amount} onChange={e => setNewSub({...newSub, amount: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Billing Cycle</label>
                    <select value={newSub.billing_cycle} onChange={e => setNewSub({...newSub, billing_cycle: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none">
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Assign Sub-Admin</label>
                    <select value={newSub.assigned_subadmin_id} onChange={e => setNewSub({...newSub, assigned_subadmin_id: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none">
                      <option value="">None</option>
                      {subAdmins.map(sa => <option key={sa.id} value={sa.id}>{sa.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">First Billing Date</label>
                    <input required type="date" value={newSub.next_billing_date} onChange={e => setNewSub({...newSub, next_billing_date: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                </div>
                <div className="pt-4 border-t border-slate-100 flex gap-3">
                  <Button type="button" onClick={() => setShowModal(false)} className="flex-1 bg-slate-100 text-slate-700 font-bold py-3.5 rounded-xl">Cancel</Button>
                  <Button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl shadow-lg">Create</Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
