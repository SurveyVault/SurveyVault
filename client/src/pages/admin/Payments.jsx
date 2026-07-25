import { useState, useEffect, useMemo } from 'react';
import { db } from '../../services/firebase';
import { collection, query, onSnapshot, orderBy, getDocs, doc, setDoc } from 'firebase/firestore';
import { Download, CreditCard, History, TrendingUp, Search, X, CheckCircle2, Settings, Filter, ArrowUpDown, ArrowLeft, Wallet } from 'lucide-react';
import { resolveTimestamp, formatDate } from '../../utils/helpers';
import { exportToExcel } from '../../utils/exportExcel';
import { useNavigate } from 'react-router-dom';
import Button from '../../components/common/Button';
import InvoiceGenerator from '../../components/admin/InvoiceGenerator';

export default function AdminPayments() {
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices' | 'wallet' | 'custom_requests'
  const navigate = useNavigate();

  // Invoices state
  const [invoices, setInvoices] = useState([]);
  const [invLoading, setInvLoading] = useState(true);
  
  // Wallet State
  const [walletTxns, setWalletTxns] = useState([]);
  const [walletLoading, setWalletLoading] = useState(true);
  const [selectedTx, setSelectedTx] = useState(null);
  const [users, setUsers] = useState({});
  
  // Filtering & Sorting State
  const [invFilterStatus, setInvFilterStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  
  // Wallet Settings
  const [walletDiscount, setWalletDiscount] = useState(10);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [newDiscount, setNewDiscount] = useState(10);
  const [savingSettings, setSavingSettings] = useState(false);

  // Load Invoices
  useEffect(() => {
    const q = query(collection(db, 'invoices'), orderBy('created_at', 'desc'));
    const unsub = onSnapshot(q, snap => {
      setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setInvLoading(false);
    });
    return () => unsub();
  }, []);

  // Load Wallet Transactions and User mappings
  useEffect(() => {
    const fetchUsers = async () => {
      const snap = await getDocs(collection(db, 'users'));
      const uMap = {};
      snap.forEach(d => { uMap[d.id] = d.data(); });
      setUsers(uMap);
    };
    fetchUsers();

    const q = query(collection(db, 'wallet_transactions'), orderBy('created_at', 'desc'));
    const unsub = onSnapshot(q, snap => {
      setWalletTxns(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setWalletLoading(false);
    });

    const unsubSettings = onSnapshot(doc(db, 'settings', 'wallet'), (docSnap) => {
      if (docSnap.exists() && docSnap.data().discount_percentage !== undefined) {
        setWalletDiscount(docSnap.data().discount_percentage);
        setNewDiscount(docSnap.data().discount_percentage);
      }
    });

    return () => { unsub(); unsubSettings(); };
  }, []);

  const filteredInvs = useMemo(() => {
    let res = invoices;
    if (invFilterStatus !== 'all') res = res.filter(inv => inv.status === invFilterStatus);
    
    if (fromDate) {
      const fd = new Date(fromDate).setHours(0,0,0,0);
      res = res.filter(inv => resolveTimestamp(inv) >= fd);
    }
    if (toDate) {
      const td = new Date(toDate).setHours(23,59,59,999);
      res = res.filter(inv => resolveTimestamp(inv) <= td);
    }

    if (search) {
      const s = search.toLowerCase();
      res = res.filter(inv => (inv.client_name || inv.clientName || '').toLowerCase().includes(s) || inv.id.toLowerCase().includes(s));
    }
    return res;
  }, [invoices, invFilterStatus, search, fromDate, toDate]);

  const filteredWalletTxns = useMemo(() => {
    let res = walletTxns;
    
    if (fromDate) {
      const fd = new Date(fromDate).setHours(0,0,0,0);
      res = res.filter(tx => resolveTimestamp(tx) >= fd);
    }
    if (toDate) {
      const td = new Date(toDate).setHours(23,59,59,999);
      res = res.filter(tx => resolveTimestamp(tx) <= td);
    }

    if (search) {
      const s = search.toLowerCase();
      res = res.filter(tx => {
        const u = users[tx.user_id] || {};
        return (u.name?.toLowerCase().includes(s) || tx.id.toLowerCase().includes(s));
      });
    }
    return res;
  }, [walletTxns, search, fromDate, toDate, users]);

  const stats = useMemo(() => ({
    totalCollected: filteredInvs.reduce((s, inv) => s + Number(inv.advance_paid || 0), 0),
    totalDiscounted: filteredInvs.reduce((s, inv) => s + Number(inv.wallet_discount || 0), 0),
    totalBilled: filteredInvs.reduce((s, inv) => s + Number(inv.total_amount || 0), 0),
    outstanding: filteredInvs.reduce((s, inv) => s + Number(inv.balance_due || 0), 0),
  }), [filteredInvs]);

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await setDoc(doc(db, 'settings', 'wallet'), { discount_percentage: Number(newDiscount) }, { merge: true });
      setShowSettingsModal(false);
    } catch (e) { console.error(e); }
    finally { setSavingSettings(false); }
  };

  const handleExport = () => {
    const rows = activeTab === 'invoices' ? filteredInvs : filteredWalletTxns;
    exportToExcel(rows, `payments_${activeTab}_${new Date().toISOString().split('T')[0]}`);
  };

  const handleShare = (invId) => {
    const link = `${window.location.origin}/pay/${invId}`;
    if (navigator.share) {
      navigator.share({ title: 'Payment Request', text: 'Please pay your invoice using this link:', url: link }).catch(console.error);
    } else {
      navigator.clipboard.writeText(link);
      alert('Payment link copied to clipboard!');
    }
  };

  const InvoiceCard = ({ inv }) => (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex justify-between items-start">
        <div className="min-w-0 pr-4">
          <p className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-widest">#{inv.id.toUpperCase().slice(-8)}</p>
          <h3 className="font-bold text-slate-900 truncate mt-0.5">{inv.client_name || inv.clientName || 'Unknown Client'}</h3>
        </div>
        <span className={`text-[10px] font-black px-2 py-1 rounded uppercase tracking-wider border ${
          inv.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
          inv.status === 'partial' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-red-50 text-red-600 border-red-200'
        }`}>{inv.status}</span>
      </div>
      <div className="grid grid-cols-2 gap-4 py-2 border-y border-slate-100">
        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Billed</p>
          <p className="font-black text-slate-900">₹{inv.total_amount?.toLocaleString('en-IN')}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Balance Due</p>
          <p className="font-black text-red-500 text-right">₹{inv.balance_due?.toLocaleString('en-IN')}</p>
        </div>
      </div>
      <div className="flex justify-between items-center pt-1">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{formatDate(resolveTimestamp(inv))}</span>
        <div className="flex items-center gap-3">
          {(inv.status === 'pending' || inv.status === 'partial') && (
            <button onClick={() => handleShare(inv.id)} className="text-[10px] font-black text-slate-600 uppercase tracking-widest hover:text-slate-900 transition-colors">
              Share Link
            </button>
          )}
          {inv.client_id && !inv.client_id.startsWith('CUSTOM_') && (
            <button onClick={() => navigate(`/admin/client/${inv.client_id}`)} className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline">
              View Client →
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const WalletTxCard = ({ tx }) => {
    const isCredit = ['Wallet Topup', 'Wallet Credit', 'Wallet Refund'].includes(tx.transaction_type);
    const u = users[tx.user_id] || {};
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex justify-between items-start">
          <div className="min-w-0 pr-4">
            <h3 className="font-bold text-slate-900 truncate">{u.name || 'Unknown'}</h3>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{tx.transaction_type}</p>
          </div>
          <p className={`font-black text-lg ${isCredit ? 'text-emerald-500' : 'text-red-500'}`}>
            {isCredit ? '+' : '-'}₹{(tx.final_amount || tx.original_amount)?.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="flex justify-between items-center pt-2 border-t border-slate-100">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{formatDate(resolveTimestamp(tx))}</span>
          <span className="text-[10px] font-bold text-slate-500 bg-slate-50 px-2 py-0.5 rounded border border-slate-100">BAL: ₹{(tx.balance_after || 0).toLocaleString('en-IN')}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Payments</h1>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Financial Operations Ledger</p>
          </div>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center w-full sm:w-auto">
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
          <Button onClick={() => setShowSettingsModal(true)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 h-10 px-4 rounded-xl flex-1 sm:flex-none">
            <Settings size={16} className="mr-2" /> Discount
          </Button>
          <Button onClick={handleExport} className="bg-slate-900 text-white h-10 px-4 rounded-xl shadow-lg shadow-slate-900/10 flex-1 sm:flex-none">
            <Download size={16} className="mr-2" /> Export
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-emerald-500 text-white p-4 rounded-3xl shadow-lg shadow-emerald-500/10">
          <p className="text-[9px] font-black uppercase tracking-[0.2em] opacity-80 mb-1">Total Collected</p>
          <p className="text-xl font-black font-sora">₹{stats.totalCollected.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-blue-600 text-white p-4 rounded-3xl shadow-lg shadow-blue-600/10">
          <p className="text-[9px] font-black uppercase tracking-[0.2em] opacity-80 mb-1">Total Billed</p>
          <p className="text-xl font-black font-sora">₹{stats.totalBilled.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-purple-600 text-white p-4 rounded-3xl shadow-lg shadow-purple-600/10">
          <p className="text-[9px] font-black uppercase tracking-[0.2em] opacity-80 mb-1">Total Discounts</p>
          <p className="text-xl font-black font-sora text-purple-100">₹{stats.totalDiscounted.toLocaleString('en-IN')}</p>
        </div>
        <div className="bg-slate-900 text-white p-4 rounded-3xl shadow-lg shadow-slate-900/10">
          <p className="text-[9px] font-black uppercase tracking-[0.2em] opacity-80 mb-1">Outstanding</p>
          <p className="text-xl font-black font-sora text-amber-400">₹{stats.outstanding.toLocaleString('en-IN')}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 p-1.5 bg-slate-100 rounded-2xl w-fit">
        {['invoices', 'wallet', 'custom_requests'].map(t => (
          <button key={t} onClick={() => setActiveTab(t)} className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeTab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{t.replace('_', ' ')}</button>
        ))}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input type="text" placeholder="Search by name or ID..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-2xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 outline-none text-sm transition-all shadow-sm" />
        </div>
        {activeTab === 'invoices' && (
          <select value={invFilterStatus} onChange={e => setInvFilterStatus(e.target.value)} className="bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs font-black uppercase outline-none shadow-sm cursor-pointer">
            <option value="all">All Status</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
          </select>
        )}
      </div>

      {/* Grid List / Content */}
      <div className={activeTab === 'custom_requests' ? '' : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'}>
        {activeTab === 'invoices' && (
          invLoading ? [...Array(6)].map((_, i) => <div key={i} className="h-32 bg-slate-100 rounded-2xl animate-pulse" />) :
          filteredInvs.map(inv => <InvoiceCard key={inv.id} inv={inv} />)
        )}
        {activeTab === 'wallet' && (
          walletLoading ? [...Array(6)].map((_, i) => <div key={i} className="h-32 bg-slate-100 rounded-2xl animate-pulse" />) :
          filteredWalletTxns.map(tx => <WalletTxCard key={tx.id} tx={tx} />)
        )}
        {activeTab === 'custom_requests' && (
          <div className="max-w-4xl">
             <InvoiceGenerator 
               clientId={`CUSTOM_${Date.now()}`} 
               clientName="" 
               clientPhone="" 
               clientAddress="" 
               onCreated={() => {
                  alert('Custom payment request created successfully!');
                  setActiveTab('invoices');
               }} 
             />
          </div>
        )}
      </div>

      {/* Wallet Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm my-auto animate-slide-up relative">
             <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-3xl">
                <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">Discount Config</h3>
                <button onClick={() => setShowSettingsModal(false)} className="text-slate-400"><X size={20}/></button>
             </div>
             <div className="p-8 space-y-6">
                <div className="space-y-4">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">Wallet Payment Reward (%)</label>
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-2xl p-5 gap-5 focus-within:bg-white focus-within:border-amber-400 transition-all">
                    <input type="number" value={newDiscount} onChange={e => setNewDiscount(e.target.value)} className="bg-transparent text-3xl font-black text-slate-900 outline-none w-full text-center" />
                    <span className="text-2xl font-bold text-slate-400">%</span>
                  </div>
                  <p className="text-[10px] text-blue-600 font-bold uppercase tracking-tighter italic">Automatic discount applied when clients use wallet balance.</p>
                </div>
                <Button onClick={handleSaveSettings} loading={savingSettings} className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg uppercase tracking-widest">Save Settings</Button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
}
