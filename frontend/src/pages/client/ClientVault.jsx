import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { CreditCard, ArrowDownRight, ArrowUpRight, History, X, IndianRupee, Search, Filter, TrendingUp, SearchX, CheckCircle2, Banknote, LayoutList, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { initializeVaultPayment } from '../../services/paymentService';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { formatDistanceToNow } from 'date-fns';
import PendingApprovalState from '../../components/shared/PendingApprovalState';
import { resolveTimestamp, formatDate } from '../../utils/helpers';
import { exportToExcel } from '../../utils/exportExcel';
import { subscribeToClientInvoices } from '../../services/invoiceService';

const fmtINR = (v) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

export default function ClientVault() {
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [minTopup, setMinTopup] = useState(500);
  const [amount, setAmount] = useState('500');
  const [processing, setProcessing] = useState(false);
  
  const [walletDiscount, setWalletDiscount] = useState(10);
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices' or 'wallet'
  
  const [expandedTxn, setExpandedTxn] = useState(null);
  const [expandedInv, setExpandedInv] = useState(null);

  // Filters and Sort
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest'); // newest, oldest, highest, lowest
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    if (!user?.uid) return;
    
    // Subscribe to Wallet Transactions
    const q = query(collection(db, 'wallet_transactions'), where('user_id', '==', user.uid));
    const unsubTx = onSnapshot(q, snap => {
      const txns = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setHistory(txns);
      setLoading(false);
    });
    
    // Subscribe to Invoices
    const unsubInv = subscribeToClientInvoices(user.uid, (data) => {
      setInvoices(data);
    });

    const unsubSettings = onSnapshot(doc(db, 'settings', 'wallet'), (docSnap) => {
      if (docSnap.exists() && docSnap.data().discount_percentage !== undefined) {
        setWalletDiscount(docSnap.data().discount_percentage);
      }
    });

    const unsubPaymentSettings = onSnapshot(doc(db, 'settings', 'payment'), (docSnap) => {
      if (docSnap.exists() && docSnap.data().min_wallet_topup !== undefined) {
        setMinTopup(docSnap.data().min_wallet_topup);
        // Only update input if it hasn't been touched or is less than new min
        setAmount(prev => Number(prev) < docSnap.data().min_wallet_topup ? String(docSnap.data().min_wallet_topup) : prev);
      }
    });
    
    return () => {
      unsubTx();
      unsubInv();
      unsubSettings();
      unsubPaymentSettings();
    };
  }, [user]);

  const handleAddFunds = async (e) => {
    e.preventDefault();
    const addAmount = Number(amount);
    if (addAmount < minTopup) return alert(`Minimum amount is ₹${minTopup}`);

    setProcessing(true);
    
    await initializeVaultPayment(
      addAmount,
      user,
      () => {
        setShowModal(false);
        setAmount(String(minTopup));
        alert(`Successfully added ₹${addAmount.toLocaleString('en-IN')} to your Wallet!`);
        setProcessing(false);
      },
      (errorMsg) => {
        console.error(errorMsg);
        alert(errorMsg || 'Payment failed or cancelled.');
        setProcessing(false);
      }
    );
  };

  // -------------------------------------------------------------
  // Process Wallet Data
  // -------------------------------------------------------------
  let filteredTxns = history.filter(tx => {
    const matchesSearch = (tx.transaction_id || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (tx.invoice_id || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'all' || tx.transaction_type === filterType;
    let matchesDate = true;
    if (fromDate) matchesDate = matchesDate && resolveTimestamp(tx) >= new Date(fromDate).getTime();
    if (toDate) matchesDate = matchesDate && resolveTimestamp(tx) <= new Date(toDate).setHours(23,59,59,999);
    return matchesSearch && matchesType && matchesDate;
  });

  filteredTxns.sort((a, b) => {
    const timeA = resolveTimestamp(a);
    const timeB = resolveTimestamp(b);
    const amtA = a.final_amount || a.original_amount || 0;
    const amtB = b.final_amount || b.original_amount || 0;
    if (sortOrder === 'newest') return timeB - timeA;
    if (sortOrder === 'oldest') return timeA - timeB;
    if (sortOrder === 'highest') return amtB - amtA;
    if (sortOrder === 'lowest') return amtA - amtB;
    return 0;
  });

  const recentTxns = [...history].sort((a, b) => resolveTimestamp(b) - resolveTimestamp(a)).slice(0, 3);
  const lastTxn = recentTxns[0];
  const savedThisMonth = history.filter(tx => {
    const date = new Date(resolveTimestamp(tx));
    const now = new Date();
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  }).reduce((sum, tx) => sum + (tx.discount_amount || 0), 0);
  const txnCount = history.length;
  const paymentCount = history.filter(tx => ['Wallet Payment', 'Subscription Payment', 'Paid for Call Experts'].includes(tx.transaction_type)).length;
  const topupCount = history.filter(tx => tx.transaction_type === 'Wallet Topup' || tx.transaction_type === 'Wallet Credit' || tx.transaction_type === 'Wallet Cashback').length;
  const uniqueTypes = [...new Set(history.map(tx => tx.transaction_type))];

  // -------------------------------------------------------------
  // Process Invoice Data
  // -------------------------------------------------------------
  let filteredInvoices = invoices.filter(inv => {
    const matchesSearch = (inv.id || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (inv.status || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'all' || inv.status === filterType;
    let matchesDate = true;
    const ts = inv.created_at?.toMillis?.() || 0;
    if (fromDate) matchesDate = matchesDate && ts >= new Date(fromDate).getTime();
    if (toDate) matchesDate = matchesDate && ts <= new Date(toDate).setHours(23,59,59,999);
    return matchesSearch && matchesType && matchesDate;
  });

  filteredInvoices.sort((a, b) => {
    const timeA = a.created_at?.toMillis?.() || 0;
    const timeB = b.created_at?.toMillis?.() || 0;
    const amtA = a.total_amount || 0;
    const amtB = b.total_amount || 0;
    if (sortOrder === 'newest') return timeB - timeA;
    if (sortOrder === 'oldest') return timeA - timeB;
    if (sortOrder === 'highest') return amtB - amtA;
    if (sortOrder === 'lowest') return amtA - amtB;
    return 0;
  });

  const uniqueInvStatuses = [...new Set(invoices.map(inv => inv.status))];

  if (!user) return <div className="p-10 text-center text-slate-500">Loading vault...</div>;

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20 px-4 md:px-0">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-2">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 font-sora">Transactions & Wallet</h1>
          <p className="text-slate-500 text-sm mt-1">Manage your project payments and wallet history securely</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Wallet Balance Card */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-5 md:p-6 text-white relative overflow-hidden shadow-lg border border-slate-700 sm:col-span-2">
          <div className="absolute top-0 right-0 w-32 h-32 md:w-48 md:h-48 bg-amber-500/20 rounded-full blur-3xl"></div>
          <div className="relative z-10 flex flex-col h-full justify-between">
            <div>
              <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <CreditCard size={14} /> Available Wallet Balance
              </p>
              <h1 className="text-3xl md:text-4xl font-black font-sora break-words">₹{(user?.vault_balance || 0).toLocaleString('en-IN')}</h1>
            </div>
            <div className="mt-4 md:mt-6 flex flex-wrap gap-3">
              <button 
                onClick={() => setShowModal(true)}
                className="bg-amber-500 hover:bg-amber-600 text-white text-[11px] md:text-sm font-bold py-2 px-4 md:py-2.5 md:px-6 rounded-xl transition-colors shadow-[0_0_15px_rgba(245,158,11,0.3)] border border-amber-400 w-full sm:w-auto"
              >
                Add Funds
              </button>
            </div>
          </div>
        </div>

        {/* Savings Card */}
        <div className="bg-emerald-50 rounded-3xl p-5 md:p-6 border border-emerald-100 flex flex-col justify-between shadow-sm group hover:shadow-md transition-shadow">
          <div>
            <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-emerald-100 flex items-center justify-center mb-3 md:mb-4 text-emerald-600 group-hover:scale-110 transition-transform">
              <TrendingUp size={18} className="md:w-5 md:h-5 w-4 h-4" />
            </div>
            <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mb-1">Total Savings</p>
            <h2 className="text-2xl md:text-3xl font-black font-sora text-slate-900 break-words">₹{(user?.total_wallet_savings || 0).toLocaleString('en-IN')}</h2>
          </div>
          <div className="mt-4 pt-4 border-t border-emerald-200/60">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-500 font-medium">Saved this month</span>
              <span className="font-bold text-emerald-700">+₹{savedThisMonth.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center text-xs mt-2">
              <span className="text-slate-500 font-medium">Current Discount</span>
              <span className="font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">{walletDiscount}% OFF</span>
            </div>
          </div>
        </div>

        {/* Last Activity Card */}
        <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200 flex flex-col justify-between shadow-sm group hover:shadow-md transition-shadow">
          <div>
            <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-blue-50 flex items-center justify-center mb-3 md:mb-4 text-blue-500 group-hover:scale-110 transition-transform">
              <History size={18} className="md:w-5 md:h-5 w-4 h-4" />
            </div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Last Activity</p>
            {lastTxn ? (
              <>
                <h2 className={`text-lg md:text-xl font-bold break-words ${['Wallet Topup', 'Wallet Credit', 'Wallet Refund', 'Wallet Cashback'].includes(lastTxn.transaction_type) ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {['Wallet Topup', 'Wallet Credit', 'Wallet Refund', 'Wallet Cashback'].includes(lastTxn.transaction_type) ? '+' : '-'}₹{(lastTxn.final_amount || lastTxn.original_amount).toLocaleString('en-IN')}
                </h2>
                <p className="text-xs text-slate-600 font-medium mt-1">{lastTxn.transaction_type}</p>
              </>
            ) : (
              <p className="text-slate-400 text-sm font-medium">No activity yet</p>
            )}
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-500 font-medium">Total Topups</span>
              <span className="font-bold text-slate-900">{topupCount}</span>
            </div>
            <div className="flex justify-between items-center text-xs mt-2">
              <span className="text-slate-500 font-medium">Wallet Payments</span>
              <span className="font-bold text-slate-900">{paymentCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* TABS */}
      <div className="flex gap-2 p-1 bg-slate-100 rounded-2xl w-fit">
        <button 
          onClick={() => { setActiveTab('invoices'); setSearchTerm(''); }}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${
            activeTab === 'invoices' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <LayoutList size={18} /> Normal Transactions (Invoices)
        </button>
        <button 
          onClick={() => { setActiveTab('wallet'); setSearchTerm(''); }}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all ${
            activeTab === 'wallet' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <CreditCard size={18} /> Wallet Transactions
        </button>
      </div>

      {/* Transaction Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
        <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50">
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2 font-sora">
            {activeTab === 'invoices' ? <Banknote size={22} className="text-blue-500" /> : <History size={22} className="text-amber-500" />}
            {activeTab === 'invoices' ? 'Invoice Ledger' : 'Wallet Transactions'}
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search size={16} className="text-slate-400" />
              </div>
              <input
                type="text"
                placeholder={activeTab === 'invoices' ? "Search Invoice ID..." : "Search Txn ID or Invoice"}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-48"
              />
            </div>
            
            <div className="flex items-center gap-2">
              <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="text-sm px-3 py-2 border border-slate-200 rounded-xl bg-white" />
              <span className="text-slate-400 text-sm">to</span>
              <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="text-sm px-3 py-2 border border-slate-200 rounded-xl bg-white" />
            </div>

            <div className="relative flex items-center">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Filter size={16} className="text-slate-400" />
              </div>
              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="pl-9 pr-8 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none appearance-none bg-white font-medium text-slate-700"
              >
                <option value="all">All Status/Types</option>
                {activeTab === 'wallet' 
                  ? uniqueTypes.map(t => <option key={t} value={t}>{t}</option>)
                  : uniqueInvStatuses.map(t => <option key={t} value={t}>{t}</option>)
                }
              </select>
            </div>

            <select
              value={sortOrder}
              onChange={e => setSortOrder(e.target.value)}
              className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors bg-white outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest">Highest Amount</option>
              <option value="lowest">Lowest Amount</option>
            </select>

            <button
              onClick={() => {
                if (activeTab === 'wallet') {
                  if (filteredTxns.length === 0) return alert("No transactions to export");
                  const rows = filteredTxns.map(tx => ({
                    "Transaction ID": tx.transaction_id || tx.id,
                    "Date": new Date(resolveTimestamp(tx)).toLocaleString('en-IN'),
                    "Invoice Ref": tx.invoice_id || '',
                    "Type": tx.transaction_type,
                    "Amount": tx.final_amount || tx.original_amount || 0,
                    "Status": tx.status || 'Completed'
                  }));
                  exportToExcel(rows, `my_wallet_transactions_${new Date().toISOString().split('T')[0]}`);
                } else {
                  if (filteredInvoices.length === 0) return alert("No invoices to export");
                  const rows = filteredInvoices.map(inv => ({
                    "Invoice ID": inv.id,
                    "Date": inv.created_at?.toDate ? inv.created_at.toDate().toLocaleString('en-IN') : '',
                    "Service Type": inv.service_type || 'Unknown',
                    "Total Amount": inv.total_amount || 0,
                    "Advance Paid": inv.advance_paid || 0,
                    "Balance Due": inv.balance_due || 0,
                    "Status": inv.status || 'Pending'
                  }));
                  exportToExcel(rows, `my_invoices_${new Date().toISOString().split('T')[0]}`);
                }
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-sm font-bold rounded-xl transition-colors"
            >
              Export Excel
            </button>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'wallet' ? (
           loading ? (
             <div className="p-10 text-center">
               <div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full mx-auto mb-4"></div>
               <p className="text-slate-500 font-medium">Loading transactions...</p>
             </div>
           ) : history.length === 0 ? (
             <div className="flex flex-col items-center justify-center p-16 text-center bg-slate-50">
               <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6 border-8 border-white shadow-sm">
                 <History size={40} className="text-slate-300" />
               </div>
               <h3 className="text-xl font-bold text-slate-800 mb-2">No wallet transactions available.</h3>
               <p className="text-slate-500 max-w-md mx-auto">Your wallet transaction history will appear here once you top up or make a payment.</p>
             </div>
           ) : filteredTxns.length === 0 ? (
             <div className="flex flex-col items-center justify-center p-16 text-center">
               <SearchX size={40} className="text-slate-300 mb-4" />
               <h3 className="text-lg font-bold text-slate-800 mb-2">No matches found</h3>
             </div>
           ) : (
             <div className="flex flex-col divide-y divide-slate-100">
                   {filteredTxns.map(tx => {
                     const isCredit = ['Wallet Topup', 'Wallet Credit', 'Wallet Refund', 'Wallet Cashback'].includes(tx.transaction_type);
                     return (
                       <motion.div layout key={tx.id} className="hover:bg-slate-50 transition-colors group">
                         <div 
                           onClick={() => setExpandedTxn(expandedTxn === tx.id ? null : tx.id)}
                           className="px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between cursor-pointer"
                         >
                           <div className="flex items-center gap-3 sm:gap-4">
                             <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 ${isCredit ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'}`}>
                               {isCredit ? <ArrowDownRight size={18} /> : <ArrowUpRight size={18} />}
                             </div>
                             <div>
                               <p className="text-sm sm:text-base font-bold text-slate-800 font-sora">
                                 {tx.invoice_id ? `Invoice Ref: #${tx.invoice_id.slice(0, 8).toUpperCase()}` : 'Wallet Top Up'}
                               </p>
                               <p className="text-[10px] sm:text-xs text-slate-500 font-medium mt-0.5">
                                 {new Date(resolveTimestamp(tx)).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} • {tx.transaction_type}
                               </p>
                             </div>
                           </div>
                           <div className="flex items-center gap-3 sm:gap-4">
                             <div className="text-right">
                               <p className={`text-sm sm:text-base font-black ${isCredit ? 'text-emerald-500' : 'text-rose-500'}`}>
                                 {isCredit ? '+' : '-'}₹{(tx.final_amount || tx.original_amount).toLocaleString('en-IN')}
                               </p>
                             </div>
                             <ChevronDown className={`w-4 h-4 sm:w-5 sm:h-5 text-slate-400 transition-transform duration-300 ${expandedTxn === tx.id ? 'rotate-180 text-slate-800' : ''}`} />
                           </div>
                         </div>
                         <AnimatePresence>
                           {expandedTxn === tx.id && (
                             <motion.div 
                               initial={{ height: 0, opacity: 0 }}
                               animate={{ height: 'auto', opacity: 1 }}
                               exit={{ height: 0, opacity: 0 }}
                               className="overflow-hidden bg-slate-50/50"
                             >
                               <div className="p-4 sm:px-6 pb-5 grid grid-cols-2 gap-4 text-sm border-t border-slate-100/50">
                                 <div>
                                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Transaction ID</p>
                                   <p className="font-mono text-slate-700 font-semibold text-xs">#{tx.transaction_id || tx.id}</p>
                                 </div>
                                 <div>
                                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Date & Time</p>
                                   <p className="font-medium text-slate-700">{new Date(resolveTimestamp(tx)).toLocaleString('en-IN')}</p>
                                 </div>
                                 <div>
                                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Status</p>
                                   <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded border border-emerald-100 uppercase tracking-wider">
                                     <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                                     {tx.status || 'Completed'}
                                   </span>
                                 </div>
                                 <div>
                                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Balance After</p>
                                   <p className="font-bold text-slate-800">₹{(tx.balance_after || 0).toLocaleString('en-IN')}</p>
                                 </div>
                                 {tx.discount_amount > 0 && (
                                   <div className="col-span-2 mt-1">
                                     <p className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1.5 rounded border border-emerald-100 flex items-center gap-1.5 w-fit">
                                       <CheckCircle2 size={14} /> Discount Applied: Saved ₹{tx.discount_amount.toLocaleString('en-IN')}
                                     </p>
                                   </div>
                                 )}
                               </div>
                             </motion.div>
                           )}
                         </AnimatePresence>
                       </motion.div>
                     );
                   })}
             </div>
           )
        ) : (
          /* Invoices Tab */
          invoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-16 text-center bg-slate-50">
              <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6 border-8 border-white shadow-sm">
                <Banknote size={40} className="text-slate-300" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 mb-2">No invoices found.</h3>
              <p className="text-slate-500 max-w-md mx-auto">Your normal transactions and project invoices will appear here.</p>
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-16 text-center">
              <SearchX size={40} className="text-slate-300 mb-4" />
              <h3 className="text-lg font-bold text-slate-800 mb-2">No matches found</h3>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-slate-100">
                  {filteredInvoices.map(inv => {
                    const isPaid = inv.balance_due === 0;
                    return (
                      <motion.div layout key={inv.id} className="hover:bg-slate-50 transition-colors group">
                        <div 
                          onClick={() => setExpandedInv(expandedInv === inv.id ? null : inv.id)}
                          className="px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between cursor-pointer"
                        >
                          <div className="flex items-center gap-3 sm:gap-4">
                            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 bg-blue-100 text-blue-600">
                              <Banknote size={18} />
                            </div>
                            <div>
                              <p className="text-sm sm:text-base font-bold text-slate-800 font-sora">
                                #{inv.id.slice(0, 8).toUpperCase()}
                              </p>
                              <p className="text-[10px] sm:text-xs text-slate-500 font-medium mt-0.5">
                                {inv.created_at?.toDate ? inv.created_at.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''} • {inv.service_type || 'Project'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 sm:gap-4">
                            <div className="text-right">
                              <p className="text-sm sm:text-base font-black text-slate-800">{fmtINR(inv.total_amount)}</p>
                            </div>
                            <ChevronDown className={`w-4 h-4 sm:w-5 sm:h-5 text-slate-400 transition-transform duration-300 ${expandedInv === inv.id ? 'rotate-180 text-slate-800' : ''}`} />
                          </div>
                        </div>
                        <AnimatePresence>
                          {expandedInv === inv.id && (
                            <motion.div 
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="overflow-hidden bg-slate-50/50"
                            >
                              <div className="p-4 sm:px-6 pb-5 grid grid-cols-2 gap-4 text-sm border-t border-slate-100/50">
                                <div>
                                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Status</p>
                                  <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded border uppercase tracking-wider ${
                                    isPaid ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                                  }`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${isPaid ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                                    {inv.status || 'Pending'}
                                  </span>
                                </div>
                                <div>
                                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Amount Paid</p>
                                  <p className={`font-bold ${isPaid ? 'text-emerald-600' : 'text-slate-800'}`}>{fmtINR(inv.advance_paid || 0)}</p>
                                </div>
                                {inv.balance_due > 0 && (
                                  <div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Balance Due</p>
                                    <p className="font-bold text-amber-600">{fmtINR(inv.balance_due)}</p>
                                  </div>
                                )}
                                <div className="col-span-2 mt-2">
                                  <button onClick={() => navigate('/client/invoice')} className="text-blue-600 hover:text-blue-700 font-bold text-xs bg-blue-50 hover:bg-blue-100 px-4 py-2 rounded-lg border border-blue-200 transition-colors flex items-center justify-center w-full sm:w-max">
                                    View Full Invoice
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    );
                  })}
            </div>
          )
        )}
      </div>

      {/* Add Funds Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl scale-in">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-xl text-slate-900 font-sora flex items-center gap-2">
                <CreditCard className="text-amber-500" size={24} /> Top Up Wallet
              </h3>
              <button 
                onClick={() => !processing && setShowModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleAddFunds} className="p-6">
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Amount (₹)</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <IndianRupee className="text-slate-400" size={20} />
                    </div>
                    <input
                      type="number"
                      required
                      min={minTopup}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      disabled={processing}
                      className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-lg font-bold text-slate-900 disabled:opacity-50"
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-2">Minimum top up amount is ₹{minTopup}.</p>
                </div>
                
                <div className="flex gap-2">
                  {[minTopup, minTopup * 2, minTopup * 4, minTopup * 10].map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmount(String(val))}
                      disabled={processing}
                      className={`flex-1 py-2 rounded-lg text-sm font-bold transition-colors border ${
                        amount === String(val) 
                          ? 'bg-amber-50 border-amber-200 text-amber-700' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      +₹{val}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-8">
                <button
                  type="submit"
                  disabled={processing}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 px-4 rounded-xl transition-colors disabled:opacity-70 flex items-center justify-center gap-2"
                >
                  {processing ? 'Connecting to gateway...' : `Pay Securely ₹${Number(amount).toLocaleString('en-IN')}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
