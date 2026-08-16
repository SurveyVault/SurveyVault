import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, doc, updateDoc, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Calendar, User, DollarSign, Plus, X, StopCircle, CheckCircle, Search } from 'lucide-react';
import Button from '../../components/common/Button';
import { AnimatePresence } from 'framer-motion';

export default function AdminSubscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  
  const [showModal, setShowModal] = useState(false);
  const [clients, setClients] = useState([]);
  
  const [newSub, setNewSub] = useState({
    client_id: '',
    client_name: '',
    client_phone: '',
    service_name: '',
    amount: '',
    next_billing_date: new Date().toISOString().split('T')[0]
  });

  useEffect(() => {
    const q = query(collection(db, 'subscriptions'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setSubscriptions(data.sort((a, b) => b.created_at?.toMillis() - a.created_at?.toMillis()));
      setLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (showModal) {
      getDocs(query(collection(db, 'users'))).then(snap => {
        const data = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(u => u.role === 'client');
        setClients(data);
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
        service_name: newSub.service_name,
        amount: Number(newSub.amount),
        status: 'active',
        next_billing_date: new Date(newSub.next_billing_date),
        created_at: serverTimestamp(),
      });
      setShowModal(false);
      setNewSub({ client_id: '', client_name: '', client_phone: '', service_name: '', amount: '', next_billing_date: new Date().toISOString().split('T')[0] });
    } catch (err) {
      console.error(err);
      alert('Failed to create subscription');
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

  const filtered = subscriptions.filter(s => 
    s.client_name?.toLowerCase().includes(search.toLowerCase()) || 
    s.service_name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Monthly <span className="text-blue-600">Subscriptions</span></h1>
          <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Manage Recurring Billing</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
             <Search size={16} className="absolute left-3 top-3 text-slate-400" />
             <input type="text" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-100" />
          </div>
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
                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${sub.status === 'active' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                  {sub.status}
                </span>
              </div>
              
              <div className="space-y-3 mb-5">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Service</p>
                  <p className="text-sm font-semibold text-slate-800">{sub.service_name}</p>
                </div>
                <div className="flex gap-4">
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Amount/Month</p>
                    <p className="text-lg font-bold text-slate-900 flex items-center"><DollarSign size={16} className="text-slate-400 mr-0.5"/> {sub.amount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Next Billing</p>
                    <p className="text-sm font-semibold text-slate-800 flex items-center mt-1"><Calendar size={14} className="text-slate-400 mr-1"/> {sub.next_billing_date?.toDate ? sub.next_billing_date.toDate().toLocaleDateString('en-IN') : new Date(sub.next_billing_date).toLocaleDateString('en-IN')}</p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <button 
                  onClick={() => toggleStatus(sub.id, sub.status)}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${sub.status === 'active' ? 'text-red-600 bg-red-50 hover:bg-red-100' : 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'}`}
                >
                  {sub.status === 'active' ? <><StopCircle size={14}/> Cancel Subscription</> : <><CheckCircle size={14}/> Reactivate</>}
                </button>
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
                  <input required placeholder="e.g. Monthly Land Monitoring" value={newSub.service_name} onChange={e => setNewSub({...newSub, service_name: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Monthly Fee (₹)</label>
                    <input required type="number" min="0" value={newSub.amount} onChange={e => setNewSub({...newSub, amount: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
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
