import { useState, useEffect } from 'react';
import { useOutletContext, Link, useNavigate } from 'react-router-dom';
import { subscribeToClientInvoices } from '../../services/invoiceService';
import { subscribeToClientRequests } from '../../services/requestService';
import { getStatusConfig, formatCurrency, resolveTimestamp } from '../../utils/helpers';
import OfferSlider from '../../components/client/OfferSlider';
import { 
  AlertCircle, Wallet, FileText, ChevronRight, 
  Activity, ArrowUpRight, ClipboardList, Plus, MapPin, 
  Map as MapIcon, Ruler, History, TrendingUp, ArrowDownRight
} from 'lucide-react';
import { collection, query, where, orderBy, limit, onSnapshot, getDoc, doc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { motion } from 'framer-motion';

export default function Dashboard() {
  console.log('[TRACE] Dashboard: Rendering');
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [requests, setRequests] = useState([]);
  const [walletTxns, setWalletTxns] = useState([]);
  const [requestStatuses, setRequestStatuses] = useState([]);

  useEffect(() => {
    console.log(`[TRACE] Dashboard Effect: user=${user?.uid || 'null'}`);
    if (!user?.uid) return;

    let active = true;
    let unsubInv = () => {};
    let unsubReq = () => {};

    unsubInv = subscribeToClientInvoices(user.uid, (data) => {
      if (active) setInvoices(data);
    });
    unsubReq = subscribeToClientRequests(user.uid, 50, (data) => {
      if (active) setRequests(data);
    });
    
    // Subscribe to recent wallet transactions
    console.log(`[DEBUG] Dashboard: Subscribing to wallet_transactions for user_id: ${user.uid} (Limit 3)`);
    const qTxns = query(
      collection(db, 'wallet_transactions'),
      where('user_id', '==', user.uid),
      orderBy('created_at', 'desc'),
      limit(3)
    );
    const unsubTxns = onSnapshot(qTxns, snap => {
      if (!active) return;
      console.log(`[DEBUG] Dashboard: Snapshot received. Documents fetched: ${snap.docs.length}`);
      setWalletTxns(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, err => {
      if (!active) return;
      console.error("[Dashboard] Wallet transactions subscription error:", err);
      setWalletTxns([]);
    });

    const fetchConfig = async () => {
      try {
        const statusDoc = await getDoc(doc(db, 'settings', 'request_statuses'));
        if (active && statusDoc.exists() && statusDoc.data().statuses) {
          setRequestStatuses(statusDoc.data().statuses);
        }
      } catch (err) { console.error(err); }
    };
    fetchConfig();

    return () => {
      active = false;
      unsubInv();
      unsubReq();
      unsubTxns();
    };
  }, [user?.uid]);

  if (!user) {
    console.log('[TRACE] Dashboard: No user in outlet context, rendering skeleton');
    return <DashboardSkeleton />;
  }

  console.log('[TRACE] Dashboard: Rendering full UI');
  const statusCfg = getStatusConfig(user.status);

  const totalInvoiced = invoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + (inv.advance_paid || inv.paid_amount || 0), 0);
  const remainingDue = totalInvoiced - totalPaid;
  
  // Calculate tokens paid from requests that might not have invoices yet
  const totalTokensPaid = requests.reduce((sum, req) => sum + (req.paymentId || req.token_payment_id ? (Number(req.token_amount) || 500) : 0), 0);
  
  let progressPercent = 0;
  if (totalInvoiced > 0) {
    progressPercent = Math.min(Math.round((totalPaid / totalInvoiced) * 100), 100);
  } else if (totalTokensPaid > 0) {
    // If they paid token but no invoice yet, show 25% progress roughly
    progressPercent = 25;
  } else if (user.status === 'active') {
    progressPercent = 100;
  } else if (user.status === 'in-progress') {
    progressPercent = 25;
  }
  
  return (
    <div className="space-y-6 pb-24 lg:pb-8 max-w-6xl mx-auto">
      {/* TEMPORARY DEBUG INFO */}
      <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-md mb-6">
        <h3 className="font-bold text-red-700">Debug Info (Please copy this and send to assistant):</h3>
        <p className="text-sm font-mono text-slate-700 mt-2">
          User UID: {user?.uid}<br/>
          Phone: {user?.phone}<br/>
          Requests Loaded: {requests.length}
        </p>
      </div>
      {/* Subtle Depth Background */}
      <div className="absolute inset-x-0 -top-10 -z-10 h-64 bg-gradient-to-b from-primary/5 via-primary/5 to-transparent rounded-t-3xl blur-2xl" />
      {/* Header Profile Section */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-muted-foreground text-sm font-medium mb-1">Welcome back, 👋</p>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-foreground font-sora tracking-tight">
              {user.name?.split(' ')[0]}
            </h1>
            {user.client_id && (
              <span className="px-2.5 py-1 bg-accent/10 text-accent text-[10px] font-bold rounded-md border border-accent/20">
                {user.client_id}
              </span>
            )}
          </div>
        </div>
        <Link to="/client/profile" className="flex flex-col items-center group">
          <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg group-hover:scale-105 transition-transform shadow-sm">
            {user.name?.[0]?.toUpperCase() || 'U'}
          </div>
        </Link>
      </div>

      {/* Profile incomplete warning (Premium Pill Banner) */}
      {!user.profile_completed && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          className="bg-surface/80 backdrop-blur-md border border-amber-500/30 shadow-[0_4px_20px_-10px_rgba(245,158,11,0.2)] rounded-2xl p-4 flex items-center justify-between relative overflow-hidden"
        >
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-500" />
          <div className="flex items-center gap-4 ml-1">
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0 border border-amber-100">
              <AlertCircle strokeWidth={2.5} className="w-5 h-5" />
            </div>
            <div>
              <p className="text-foreground font-bold text-sm tracking-wide">Action Required</p>
              <p className="text-muted-foreground text-xs mt-0.5 font-medium">Please complete your profile to book services.</p>
            </div>
          </div>
          <button onClick={() => navigate('/client/profile')} className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-xl transition-colors whitespace-nowrap shadow-sm border border-amber-200">
            Setup
          </button>
        </motion.div>
      )}

      {/* Offer Slider */}
      <div className="mt-2 mb-2">
        <OfferSlider />
      </div>

      {/* Main Project Summary Card - Clean Modular Style */}
      <div className="bg-surface border border-border rounded-2xl shadow-sm overflow-hidden relative">
        <div className="p-5 md:p-6 relative z-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-foreground font-bold flex items-center gap-3 font-sora">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Activity strokeWidth={2.5} className="w-5 h-5" />
              </div>
              Project Overview
            </h2>
            <span className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md border flex items-center gap-2 ${statusCfg.bg.replace('bg-', 'bg-opacity-10 bg-')} ${statusCfg.color} ${statusCfg.border.replace('border-', 'border-opacity-20 border-')}`}>
              <span className={`w-2 h-2 rounded-full ${statusCfg.dot} animate-pulse`}></span>
              {statusCfg.label}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="bg-background border border-border rounded-xl p-5 hover:border-primary/30 transition-colors">
              <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider mb-2">Total Billed</p>
              <p className={`text-3xl font-bold font-sora text-foreground tracking-tight`}>
                {totalInvoiced > 0 ? formatCurrency(totalInvoiced) : '—'}
              </p>
            </div>
            <div className="bg-background border border-border rounded-xl p-5 hover:border-primary/30 transition-colors">
              <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider mb-2">Total Paid</p>
              <p className={`text-3xl font-bold font-sora text-emerald-600 tracking-tight`}>
                {totalPaid > 0 ? formatCurrency(totalPaid) : '—'}
              </p>
            </div>
          </div>

          <div className="bg-muted/50 rounded-xl p-5 border border-border">
            <div className="flex justify-between text-xs font-bold text-muted-foreground mb-3 uppercase tracking-wider">
              <span>Payment Progress</span>
              <span className={progressPercent === 100 ? 'text-emerald-500' : 'text-primary'}>{progressPercent}%</span>
            </div>
            <div className="h-2.5 bg-background rounded-full overflow-hidden border border-border">
              <div className="h-full rounded-full transition-all duration-1000 bg-primary relative" style={{ width: `${progressPercent}%` }}>
                <div className="absolute inset-0 bg-white/20 animate-pulse-slow"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Wallet Dashboard Card */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl shadow-lg overflow-hidden border border-slate-700 relative isolate">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl -z-10"></div>
        <div className="p-5 md:p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-white font-bold flex items-center gap-2 font-sora">
              <Wallet className="text-amber-400" size={20} /> My Wallet
            </h2>
            <Link to="/client/vault" className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg transition-colors border border-white/10 flex items-center gap-1">
              View Wallet <ChevronRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-white/5 border border-white/10 rounded-xl p-4">
              <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">Available Balance</p>
              <p className="text-3xl font-black text-white font-sora">
                ₹{(user.vault_balance || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex flex-col justify-center">
              <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <TrendingUp size={14} className="text-emerald-400" /> Total Savings
              </p>
              <p className="text-2xl font-bold text-emerald-400 font-sora">
                ₹{(user.total_wallet_savings || 0).toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="bg-black/20 rounded-xl p-4 border border-white/5">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Recent Wallet Activity</p>
            {walletTxns.length === 0 ? (
              <p className="text-sm text-slate-500 italic py-2">No wallet transactions available.</p>
            ) : (
              <div className="space-y-3">
                {walletTxns.map(tx => {
                  const isCredit = ['Wallet Topup', 'Wallet Credit', 'Wallet Refund'].includes(tx.transaction_type);
                  return (
                    <div key={tx.id} className="flex justify-between items-center group">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isCredit ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                          {isCredit ? <ArrowDownRight size={16} /> : <ArrowUpRight size={16} />}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">{tx.transaction_type}</p>
                          <p className="text-[10px] text-slate-400">{new Date(resolveTimestamp(tx)).toLocaleString('en-IN')}</p>
                        </div>
                      </div>
                      <p className={`text-sm font-bold ${isCredit ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isCredit ? '+' : '-'}₹{(tx.final_amount || tx.original_amount).toLocaleString('en-IN')}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Services Grid */}
      <div className="mt-8 mb-2">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-foreground font-sora tracking-wide">
            Book a Service
          </h2>
          <Link to="/client/services" className="text-xs font-bold text-primary hover:text-primary/80 transition-colors flex items-center gap-1 group">
            View Catalog <ChevronRight strokeWidth={2} className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>
        
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { label: 'Land Survey', icon: MapIcon },
            { label: 'Topo Survey', icon: MapPin },
            { label: 'Layout Marking', icon: Ruler },
            { label: 'Road Survey', icon: Activity },
            { label: 'Water Survey', icon: AlertCircle },
            { label: 'DGPS Survey', icon: MapPin },
          ].map((srv, idx) => (
            <Link key={idx} to="/client/services" className="bg-surface border border-border p-4 rounded-2xl flex flex-col items-center justify-center gap-3 text-center transition-all shadow-subtle hover:shadow-md hover:border-primary/20 active:scale-95 group">
              <div className="w-12 h-12 rounded-full bg-muted group-hover:bg-primary/10 flex items-center justify-center transition-colors">
                <srv.icon className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" strokeWidth={2} />
              </div>
              <span className="text-xs font-semibold text-foreground">{srv.label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Quick Action Workflow Cards */}
      <div className="grid grid-cols-2 gap-4">
        <Link to="/client/invoice" className="bg-surface border border-border shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 rounded-2xl p-5 group flex flex-col items-start justify-between">
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
            <ArrowUpRight strokeWidth={2} className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-foreground mb-1 font-sora">Payments</h3>
            <p className="text-xs text-muted-foreground font-medium">{remainingDue > 0 ? 'Payment pending' : 'All cleared'}</p>
          </div>
        </Link>

        <Link to="/client/files" className="bg-surface border border-border shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 rounded-2xl p-5 group flex flex-col items-start justify-between">
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
            <FileText strokeWidth={2} className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-foreground mb-1 font-sora">Documents</h3>
            <p className="text-xs text-muted-foreground font-medium">{user.status === 'active' ? 'Files unlocked' : 'View uploads'}</p>
          </div>
        </Link>
      </div>


      {/* Active Service Requests summary */}
      <div className="bg-surface border border-border rounded-2xl shadow-subtle flex flex-col overflow-hidden">
        <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/30">
          <h2 className="text-sm font-bold text-foreground uppercase tracking-widest flex items-center gap-2">
            <ClipboardList strokeWidth={2.5} className="w-4 h-4 text-primary" />
            Recent Requests
          </h2>
          <Link to="/client/requests" className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 group">
            View All <ChevronRight strokeWidth={2} className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>
        
        <div className="p-2">
          {requests.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
              <ClipboardList strokeWidth={1.5} className="w-12 h-12 mb-3 opacity-20" />
              <p className="text-sm font-medium">No service requests yet</p>
              <Link to="/client/services" className="mt-4 px-5 py-2.5 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors shadow-sm">
                Explore Services
              </Link>
            </div>
          ) : (
            <div className="space-y-1">
              {requests.slice(0, 3).map((req) => {
                const s = requestStatuses.find(x => x.id === (req.status || 'pending')) || { id: req.status, label: req.status, color: 'slate' };
                return (
                  <div key={req.id} className="flex items-center justify-between p-4 rounded-xl hover:bg-muted transition-colors group">
                    <div>
                      <h4 className="font-bold text-foreground text-sm group-hover:text-primary transition-colors">{req.service?.label || req.serviceType || 'Custom Service'}</h4>
                      <p className="text-xs text-muted-foreground font-medium mt-1">{new Date(resolveTimestamp(req)).toLocaleDateString()}</p>
                    </div>
                    <span className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md border flex items-center gap-1.5 bg-${s.color}-500/10 text-${s.color}-600 border-${s.color}-500/20`}>
                      <span className={`w-1.5 h-1.5 rounded-full bg-${s.color}-500`} />
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

    
      {/* Floating Action Button (FAB) */}
      <div className="fixed bottom-[100px] right-5 md:bottom-10 md:right-10 z-50">
        <Link 
          to="/client/services" 
          className="flex items-center gap-2.5 bg-primary text-primary-foreground px-6 py-4 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.2)] shadow-primary/30 hover:shadow-[0_8px_40px_rgb(0,0,0,0.3)] hover:shadow-primary/40 hover:scale-[1.02] active:scale-95 transition-all duration-300 group border border-primary-foreground/10"
        >
          <Plus strokeWidth={3} className="w-5 h-5 group-hover:rotate-90 transition-transform duration-300" />
          <span className="font-bold text-sm tracking-wide">New Request</span>
        </Link>
      </div>

    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-8">
      <div className="flex justify-between">
        <div><div className="h-4 w-24 bg-muted rounded mb-2" /><div className="h-8 w-40 bg-muted rounded" /></div>
        <div className="h-12 w-12 bg-muted rounded-xl" />
      </div>
      <div className="h-64 bg-muted rounded-2xl" />
      <div className="grid grid-cols-2 gap-4">
        <div className="h-32 bg-muted rounded-2xl" />
        <div className="h-32 bg-muted rounded-2xl" />
      </div>
    </div>
  );
}
