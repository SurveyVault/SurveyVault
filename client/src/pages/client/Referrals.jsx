import { useState, useEffect } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import { collection, query, where, orderBy, getDocs, doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../services/firebase';
import { Copy, Gift, Coins, History, ChevronRight, Share2, Check, AlertCircle, Users, CheckCircle2 } from 'lucide-react';
import Button from '../../components/common/Button';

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

      const refQ = query(collection(db, 'referrals'), where('referrerId', '==', user.uid));
      const refSnap = await getDocs(refQ);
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
      const conversionRate = config?.conversionRateToCash || 1;
      const cashValue = pts * conversionRate;

      const redeemPoints = httpsCallable(functions, 'redeemPoints');
      const res = await redeemPoints({ type: 'cash', amount: pts });

      alert(res.data.message || `Successfully converted ${pts} points!`);
      setCashAmount('');
      window.location.reload(); // Quick refresh to update state in context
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
      const redeemPoints = httpsCallable(functions, 'redeemPoints');
      const res = await redeemPoints({ type: 'gift', gift: redeemGift });

      alert(res.data.message || "Gift request submitted! Admin will contact you.");
      setRedeemGift(null);
      window.location.reload();
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to redeem gift.");
    } finally {
      setConverting(false);
    }
  };

  if (loading) return <div className="p-10 text-center">Loading...</div>;

  const totalSignups = referrals.length;
  const completedReferrals = referrals.filter(r => r.status === 'completed').length;
  const totalEarned = transactions.filter(tx => tx.type === 'earned').reduce((sum, tx) => sum + (tx.amount || 0), 0);

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-sora text-slate-900">Refer & Earn</h1>
          <p className="text-slate-500 text-sm">Invite friends and earn reward points!</p>
        </div>
      </div>

      {/* Stats Section */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center">
            <Users size={24} />
          </div>
          <div>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Signups</p>
            <p className="text-2xl font-black font-sora text-slate-900">{totalSignups}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center">
            <CheckCircle2 size={24} />
          </div>
          <div>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Completed Requests</p>
            <p className="text-2xl font-black font-sora text-slate-900">{completedReferrals}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center">
            <Coins size={24} />
          </div>
          <div>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Earned</p>
            <p className="text-2xl font-black font-sora text-slate-900">{totalEarned}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Points Summary */}
        <div className="md:col-span-1 bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-6 shadow-lg text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/20 rounded-full blur-3xl" />
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
            <Coins size={16} className="text-amber-400" /> Total Points
          </h2>
          <p className="text-5xl font-black font-sora text-amber-400">
            {user?.totalPointsBalance || 0}
          </p>
          <p className="text-xs text-slate-400 mt-2">
            1 Point = ₹{config?.conversionRateToCash || 1}
          </p>

          <div className="mt-8 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Convert to Cash</h3>
            <div className="flex gap-2">
              <input 
                type="number" 
                value={cashAmount} 
                onChange={e => setCashAmount(e.target.value)} 
                placeholder="Points" 
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-amber-400"
              />
              <button 
                onClick={handleConvertCash} 
                disabled={converting || !cashAmount}
                className="bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
              >
                Convert
              </button>
            </div>
          </div>
        </div>

        {/* Invite Section */}
        <div className="md:col-span-2 bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-lg font-bold font-sora text-slate-900 mb-2">Share Your Link</h2>
              <p className="text-sm text-slate-500">When your friends sign up and complete a service request, you get {config?.pointsPerReferral || 500} points!</p>
            </div>
            <div className="text-right">
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Your Referral Code</span>
              <span className="inline-block text-lg sm:text-xl font-black font-mono text-amber-600 bg-amber-50 px-4 py-1.5 rounded-xl border border-amber-200">{user?.referralCode || user?.phone}</span>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <span className="text-slate-700 font-mono text-sm truncate pr-4">{referralLink}</span>
            </div>
            <div className="flex gap-2">
              <button onClick={handleCopy} className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-4 rounded-xl transition-colors flex items-center gap-2 font-bold">
                {copied ? <Check size={18} className="text-emerald-500" /> : <Copy size={18} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button onClick={handleShare} className="bg-slate-900 hover:bg-slate-800 text-white p-4 rounded-xl transition-colors flex items-center gap-2 font-bold">
                <Share2 size={18} /> Share
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Gifts Section */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold font-sora text-slate-900 mb-4 flex items-center gap-2">
          <Gift className="text-amber-500" /> Redeem Gifts
        </h2>
        
        {(!config?.gifts || config.gifts.length === 0) ? (
          <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 text-center">
            <Gift size={32} className="mx-auto text-slate-300 mb-3" />
            <h3 className="font-bold text-slate-700 mb-1">Custom Gift Redemption</h3>
            <p className="text-sm text-slate-500 mb-4">You can request to redeem your points for a special gift. Our team will contact you to arrange it.</p>
            <button onClick={() => setRedeemGift({ name: 'Custom Request', pointsRequired: 0 })} className="bg-amber-500 text-slate-900 font-bold px-6 py-3 rounded-xl shadow-sm hover:bg-amber-600 transition-colors">
              Request Gift
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {config.gifts.map((g, i) => (
              <div key={i} className="border border-slate-200 rounded-2xl p-4 hover:border-amber-300 transition-colors bg-slate-50 group">
                {g.imageUrl && <img src={g.imageUrl} alt={g.name} className="w-full h-32 object-contain mb-3 rounded-xl bg-white p-2" />}
                <h3 className="font-bold text-slate-900">{g.name}</h3>
                <p className="text-amber-600 font-bold text-sm mb-4">{g.pointsRequired} Points</p>
                <button 
                  onClick={() => setRedeemGift(g)}
                  disabled={(user.totalPointsBalance || 0) < g.pointsRequired}
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl disabled:bg-slate-200 disabled:text-slate-400 transition-colors uppercase tracking-widest"
                >
                  {(user.totalPointsBalance || 0) < g.pointsRequired ? 'Not Enough Points' : 'Redeem'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* History */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold font-sora text-slate-900 mb-4 flex items-center gap-2">
          <History className="text-slate-400" /> Transaction History
        </h2>
        <div className="space-y-3">
          {transactions.length === 0 ? (
            <p className="text-sm text-slate-500">No point transactions yet.</p>
          ) : transactions.map(tx => (
            <div key={tx.id} className="flex justify-between items-center p-4 border border-slate-100 bg-slate-50 rounded-xl">
              <div>
                <p className="font-bold text-slate-900 text-sm">{tx.description}</p>
                <p className="text-xs text-slate-500">{tx.createdAt?.toDate().toLocaleDateString()}</p>
              </div>
              <span className={`font-black text-lg ${tx.type === 'earned' ? 'text-emerald-500' : 'text-rose-500'}`}>
                {tx.type === 'earned' ? '+' : '-'}{tx.amount}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Confirm Gift Modal */}
      {redeemGift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl text-center">
            <Gift size={40} className="mx-auto text-amber-500 mb-4" />
            <h3 className="text-xl font-bold font-sora text-slate-900 mb-2">Confirm Redemption</h3>
            <p className="text-slate-500 text-sm mb-6">
              Are you sure you want to redeem <strong>{redeemGift.name}</strong> for {redeemGift.pointsRequired > 0 ? `${redeemGift.pointsRequired} points` : 'points'}?
            </p>
            <div className="flex gap-3">
              <button onClick={() => setRedeemGift(null)} className="flex-1 py-3 bg-slate-100 text-slate-700 font-bold rounded-xl">Cancel</button>
              <button onClick={handleRedeemGift} disabled={converting} className="flex-1 py-3 bg-amber-500 text-slate-900 font-bold rounded-xl flex justify-center items-center">
                {converting ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
