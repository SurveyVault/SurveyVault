import { useState, useEffect } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { auth } from '../../services/firebase';
import { Copy, Gift, Coins, History, Share2, Check, Users, CheckCircle2, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Referrals() {
  const { user } = useOutletContext();
  const [config, setConfig] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [converting, setConverting] = useState(false);
  const [redeemGift, setRedeemGift] = useState(null);
  const [cashAmount, setCashAmount] = useState('');

  const referralLink = `https://thesurveyvault.com/signup?ref=${user?.referralCode || user?.phone}`;

  useEffect(() => {
    if (!user?.uid) return;
    fetchData();
  }, [user?.uid]);

  const fetchData = async () => {
    try {
      const confSnap = await getDoc(doc(db, 'settings', 'referrals'));
      if (confSnap.exists()) setConfig(confSnap.data());

      const txQ = query(collection(db, 'point_transactions'), where('userId', '==', user.uid));
      const txSnap = await getDocs(txQ);
      const txData = txSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      txData.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      setTransactions(txData);

      const isOffice = user.role === 'admin' || user.role === 'master_admin';
      let refSnap;
      if (isOffice) {
        try {
          refSnap = await getDocs(collection(db, 'referrals'));
        } catch (err) {
          console.error('Office referral list denied, showing own referrals.', err);
          refSnap = await getDocs(query(collection(db, 'referrals'), where('referrerId', '==', user.uid)));
        }
      } else {
        refSnap = await getDocs(query(collection(db, 'referrals'), where('referrerId', '==', user.uid)));
      }
      const refData = refSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      refData.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
      setReferrals(refData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join SurveyVault',
          text: `Use my referral code to join SurveyVault!`,
          url: referralLink,
        });
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      handleCopy();
    }
  };

  const handleConvertCash = async () => {
    const pts = parseInt(cashAmount);
    if (isNaN(pts) || pts <= 0 || pts > (user.totalPointsBalance || 0)) {
      alert("Invalid points amount.");
      return;
    }
    
    setConverting(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('https://asia-south1-vault-f3d47.cloudfunctions.net/redeemPoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ data: { type: 'cash', amount: pts } })
      });
      const res = await response.json();
      if (res.error) throw new Error(res.error.message);

      alert(res.result?.message || `Successfully converted ${pts} points!`);
      setCashAmount('');
      window.location.reload();
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to convert points.");
    } finally {
      setConverting(false);
    }
  };

  const handleRedeemGift = async () => {
    if (!redeemGift) return;
    const reqPts = redeemGift.pointsRequired || 0;
    
    if ((user.totalPointsBalance || 0) < reqPts) {
      alert("Insufficient points for this gift.");
      return;
    }

    setConverting(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch('https://asia-south1-vault-f3d47.cloudfunctions.net/redeemPoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ data: { type: 'gift', gift: redeemGift } })
      });
      const res = await response.json();
      if (res.error) throw new Error(res.error.message);

      alert(res.result?.message || "Gift request submitted! Admin will contact you.");
      setRedeemGift(null);
      window.location.reload();
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to redeem gift.");
    } finally {
      setConverting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-amber-500/30 border-t-amber-500 rounded-full animate-spin" />
      </div>
    );
  }

  const didBusiness = (row) => row.status === 'completed' || Number(row.pointsGranted) > 0;
  const totalSignups = referrals.length;
  const completedReferrals = referrals.filter(didBusiness).length;
  const waitingReferrals = totalSignups - completedReferrals;
  const isOffice = user?.role === 'admin' || user?.role === 'master_admin';
  const totalEarned = transactions.filter(tx => tx.type === 'earned').reduce((sum, tx) => sum + (tx.amount || 0), 0);

  return (
    <div className="space-y-6 lg:space-y-8 pb-24 max-w-6xl mx-auto">
      
      {/* Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-amber-500 to-amber-600 rounded-3xl p-6 lg:p-8 text-white shadow-xl shadow-amber-500/20">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/4" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-black/10 rounded-full blur-2xl translate-y-1/4 -translate-x-1/4" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-bold tracking-widest uppercase mb-4 shadow-sm border border-white/20">
              <Gift size={14} /> Rewards Program
            </div>
            <h1 className="text-3xl lg:text-4xl font-black font-sora tracking-tight mb-2">Refer & Earn</h1>
            <p className="text-amber-50 max-w-md text-sm md:text-base font-medium leading-relaxed">
              Invite friends to SurveyVault. When they complete a service request, you both win! Earn <strong>10% of their first bill</strong> as points per successful referral.
            </p>
          </div>
          
          <div className="bg-white/10 backdrop-blur-md border border-white/20 p-5 rounded-2xl flex flex-col items-center justify-center min-w-[160px] shadow-lg">
            <span className="text-amber-100 text-[10px] font-bold uppercase tracking-widest mb-1">Your Balance</span>
            <div className="flex items-center gap-2">
              <Coins size={28} className="text-amber-200 drop-shadow-sm" />
              <span className="text-4xl font-black font-sora tracking-tight drop-shadow-sm">{user?.totalPointsBalance || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Section */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow group relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-blue-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out" />
          <div className="relative z-10">
            <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center mb-3">
              <Users size={20} strokeWidth={2.5} />
            </div>
            <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mb-0.5">People referred</p>
            <p className="text-2xl font-black font-sora text-slate-900">{totalSignups}</p>
            <p className="text-[10px] text-slate-400 mt-1">రిఫర్ చేసిన వారు</p>
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow group relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-emerald-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out" />
          <div className="relative z-10">
            <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center mb-3">
              <CheckCircle2 size={20} strokeWidth={2.5} />
            </div>
            <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mb-0.5">Did business</p>
            <p className="text-2xl font-black font-sora text-slate-900">{completedReferrals}</p>
            <p className="text-[10px] text-slate-400 mt-1">{waitingReferrals} signed up, no payment yet</p>
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow group relative overflow-hidden col-span-2 lg:col-span-2">
           <div className="absolute -right-4 -top-4 w-24 h-24 bg-amber-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out" />
           <div className="relative z-10 flex items-center justify-between h-full">
              <div>
                <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center mb-3">
                  <Coins size={20} strokeWidth={2.5} />
                </div>
                <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mb-0.5">Lifetime Earned</p>
                <p className="text-2xl font-black font-sora text-slate-900">{totalEarned} <span className="text-sm font-bold text-slate-400">Pts</span></p>
              </div>
              <div className="text-right">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Your Code</span>
                <span className="inline-block px-3 py-1.5 bg-slate-900 text-white font-mono font-bold rounded-lg shadow-sm">{user?.referralCode || user?.phone}</span>
              </div>
           </div>
        </div>
      </div>

      {/* Main Interaction Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Share Link Card */}
        <div className={`${user?.role === 'admin' ? 'lg:col-span-3' : 'lg:col-span-2'} bg-white border border-slate-100 rounded-3xl p-6 lg:p-8 shadow-sm flex flex-col justify-center`}>
          <div className="mb-6">
            <h2 className="text-xl font-bold font-sora text-slate-900 mb-2 flex items-center gap-2">
              Share Your Link <Share2 size={20} className="text-amber-500" />
            </h2>
            <p className="text-sm text-slate-500">Send this link to your friends. They just need to sign up and book a service.</p>
          </div>
          
          <div className="flex flex-wrap sm:flex-nowrap gap-3">
            <div className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center overflow-hidden">
              <span className="text-slate-700 font-mono text-sm truncate w-full block select-all">{referralLink}</span>
            </div>
            {/* Buttons won't stretch awkwardly. They shrink-wrap on desktop and flex comfortably on mobile */}
            <div className="flex gap-2 shrink-0">
              <button 
                onClick={handleCopy} 
                className="flex-1 sm:flex-none bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-4 rounded-2xl transition-colors flex items-center justify-center gap-2 font-bold whitespace-nowrap active:scale-95"
              >
                {copied ? <Check size={18} className="text-emerald-500" /> : <Copy size={18} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button 
                onClick={handleShare} 
                className="flex-1 sm:flex-none bg-slate-900 hover:bg-slate-800 text-white px-6 py-4 rounded-2xl transition-all shadow-lg shadow-slate-900/20 flex items-center justify-center gap-2 font-bold whitespace-nowrap active:scale-95"
              >
                <Share2 size={18} /> Share
              </button>
            </div>
          </div>
        </div>

        {/* Convert to Cash Card */}
        {user?.role !== 'admin' && (
          <div className="bg-slate-900 rounded-3xl p-6 lg:p-8 shadow-xl relative overflow-hidden flex flex-col justify-center">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/20 rounded-full blur-3xl" />
          
          <h2 className="text-xl font-bold font-sora text-white mb-2 relative z-10">Convert to Cash</h2>
          <p className="text-xs text-slate-400 mb-6 relative z-10">
            Exchange your points for a wallet top-up. (1 Pt = ₹{config?.conversionRateToCash || 1})
          </p>

          <div className="relative z-10 flex gap-2">
            <input 
              type="number" 
              value={cashAmount} 
              onChange={e => setCashAmount(e.target.value)} 
              placeholder="0" 
              min="1"
              max={user?.totalPointsBalance || 0}
              className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3.5 text-white outline-none focus:border-emerald-400 focus:bg-white/15 transition-all font-bold text-lg font-mono placeholder:text-slate-600"
            />
            <button 
              onClick={handleConvertCash} 
              disabled={converting || !cashAmount || cashAmount <= 0}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-900 px-5 py-3.5 rounded-2xl transition-all shadow-lg shadow-emerald-500/25 flex items-center justify-center font-bold active:scale-95 disabled:opacity-50 disabled:active:scale-100 shrink-0"
            >
              <ArrowRight size={20} strokeWidth={3} />
            </button>
          </div>
          {cashAmount > 0 && (
             <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest mt-3 relative z-10">
               You get ₹{(parseInt(cashAmount) * (config?.conversionRateToCash || 1)).toLocaleString()}
             </p>
          )}
        </div>
        )}
      </div>

      {/* Gifts Section */}
      {user?.role !== 'admin' && (
        <div className="bg-white border border-slate-100 rounded-3xl p-6 lg:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
          <h2 className="text-xl font-bold font-sora text-slate-900 flex items-center gap-2">
            <Gift className="text-amber-500" /> Exclusive Gifts
          </h2>
        </div>
        
        {(!config?.gifts || config.gifts.length === 0) ? (
          <div className="py-10 bg-slate-50/50 rounded-3xl border border-slate-100 border-dashed text-center">
            <Gift size={40} className="mx-auto text-slate-300 mb-4" />
            <h3 className="font-bold text-slate-700 text-lg mb-1">Custom Gift Redemption</h3>
            <p className="text-sm text-slate-500 mb-6 max-w-sm mx-auto">Want something special? Request a custom gift redemption and our team will coordinate with you.</p>
            <button onClick={() => setRedeemGift({ name: 'Custom Request', pointsRequired: 0 })} className="bg-amber-500 text-slate-900 font-bold px-8 py-4 rounded-2xl shadow-lg shadow-amber-500/20 hover:bg-amber-400 transition-all active:scale-95">
              Request Custom Gift
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {config.gifts.map((g, i) => (
              <div key={i} className="bg-slate-50 border border-slate-100 rounded-3xl p-5 hover:border-amber-200 hover:bg-amber-50/30 transition-all group flex flex-col">
                <div className="bg-white rounded-2xl p-4 shadow-sm mb-4 h-40 flex items-center justify-center">
                   {g.imageUrl ? (
                     <img src={g.imageUrl} alt={g.name} className="max-w-full max-h-full object-contain group-hover:scale-105 transition-transform duration-300" />
                   ) : (
                     <Gift size={48} className="text-slate-200" />
                   )}
                </div>
                <div className="flex-1 flex flex-col justify-end">
                   <h3 className="font-bold text-slate-900 mb-1 line-clamp-2">{g.name}</h3>
                   <div className="flex items-end justify-between mt-2">
                     <p className="text-amber-600 font-black text-sm flex items-center gap-1"><Coins size={14}/> {g.pointsRequired}</p>
                     <button 
                       onClick={() => setRedeemGift(g)}
                       disabled={(user.totalPointsBalance || 0) < g.pointsRequired}
                       className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl disabled:bg-slate-200 disabled:text-slate-400 transition-colors uppercase tracking-widest shadow-sm active:scale-95"
                     >
                       {(user.totalPointsBalance || 0) < g.pointsRequired ? 'Locked' : 'Redeem'}
                     </button>
                   </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Referrals Breakdown */}
      <div className="bg-white border border-slate-100 rounded-3xl p-6 lg:p-8 shadow-sm">
        <h2 className="text-xl font-bold font-sora text-slate-900 mb-2">
          {isOffice ? 'All referrals' : 'People you referred'}
        </h2>
        <p className="text-sm text-slate-500 mb-6">
          {totalSignups} referred. {completedReferrals} did business. {waitingReferrals} have only signed up.
        </p>
        {referrals.length === 0 ? (
          <div className="py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <p className="text-sm font-medium text-slate-400">No referrals yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {referrals.map((row) => {
              const business = didBusiness(row);
              return (
                <div key={row.id} className="flex items-center justify-between gap-3 p-4 border border-slate-100 rounded-2xl bg-slate-50">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{row.refereeName || 'New signup'}</p>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">
                      {isOffice ? `Referrer ${String(row.referrerId || '').slice(-6)}` : 'Your referral'}
                      {row.invoiceId ? ` · Invoice ${row.invoiceId}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`inline-block text-[10px] font-black uppercase px-2 py-1 rounded border ${business ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-amber-50 text-amber-700 border-amber-100'}`}>
                      {business ? 'Did business' : 'Signed up only'}
                    </span>
                    {business && (
                      <p className="text-xs font-bold text-slate-700 mt-1">{Number(row.pointsGranted) || 0} pts</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* History */}
      <div className="bg-white border border-slate-100 rounded-3xl p-6 lg:p-8 shadow-sm">
        <h2 className="text-xl font-bold font-sora text-slate-900 mb-6 flex items-center gap-2">
          <History className="text-slate-400" /> Transaction Ledger
        </h2>
        <div className="space-y-3">
          {transactions.length === 0 ? (
            <div className="py-8 text-center bg-slate-50 rounded-2xl border border-slate-100 border-dashed">
              <p className="text-sm font-medium text-slate-400">No point transactions yet. Start referring!</p>
            </div>
          ) : transactions.map(tx => (
            <div key={tx.id} className="flex justify-between items-center p-4 lg:p-5 border border-slate-100 bg-slate-50 hover:bg-white rounded-2xl transition-colors group">
              <div className="flex items-center gap-4">
                 <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${tx.type === 'earned' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                    {tx.type === 'earned' ? <Check size={18} strokeWidth={3}/> : <Gift size={18} strokeWidth={2}/>}
                 </div>
                 <div>
                   <p className="font-bold text-slate-900 text-sm md:text-base">{tx.description}</p>
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
                     {tx.createdAt?.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                     {tx.type === 'earned' && tx.expiresAt && tx.status !== 'expired' && (
                       <> • Expires: {tx.expiresAt.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</>
                     )}
                     {tx.status === 'expired' && (
                       <> • <span className="text-red-400">Expired</span></>
                     )}
                   </p>
                 </div>
              </div>
              <span className={`font-black font-sora text-lg ${tx.type === 'earned' ? 'text-emerald-500' : 'text-amber-500'}`}>
                {tx.type === 'earned' ? '+' : '-'}{tx.amount}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Confirm Gift Modal */}
      <AnimatePresence>
        {redeemGift && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[2rem] p-8 max-w-sm w-full shadow-2xl text-center relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-32 bg-gradient-to-b from-amber-50 to-white" />
              <div className="relative z-10">
                <div className="w-20 h-20 bg-white shadow-xl rounded-full flex items-center justify-center mx-auto mb-6 border border-slate-50">
                  <Gift size={32} className="text-amber-500" />
                </div>
                <h3 className="text-2xl font-black font-sora text-slate-900 mb-2">Redeem Gift</h3>
                <p className="text-slate-500 text-sm mb-8 font-medium">
                  Are you sure you want to redeem <br/><strong className="text-slate-800">{redeemGift.name}</strong> for {redeemGift.pointsRequired > 0 ? <span className="text-amber-600 font-bold">{redeemGift.pointsRequired} points</span> : 'points'}?
                </p>
                <div className="flex gap-3">
                  <button onClick={() => setRedeemGift(null)} className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl transition-colors active:scale-95">Cancel</button>
                  <button onClick={handleRedeemGift} disabled={converting} className="flex-1 py-4 bg-amber-500 hover:bg-amber-400 text-slate-900 shadow-lg shadow-amber-500/20 font-bold rounded-2xl flex justify-center items-center transition-all active:scale-95">
                    {converting ? 'Processing...' : 'Confirm'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
