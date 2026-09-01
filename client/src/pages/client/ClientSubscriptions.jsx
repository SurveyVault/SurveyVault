import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, doc, getDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useOutletContext } from 'react-router-dom';
import { Calendar, ShieldCheck, Camera, Sparkles, MapPin, CheckCircle, ArrowRight, X, Star, Map, Home, MessageSquare } from 'lucide-react';
import Button from '../../components/common/Button';
import { AnimatePresence } from 'framer-motion';
import SubscriptionChat from '../../components/shared/SubscriptionChat';

const getIcon = (name) => {
  switch(name) {
    case 'ShieldCheck': return <ShieldCheck size={24} className="text-blue-500" />;
    case 'Camera': return <Camera size={24} className="text-teal-500" />;
    case 'Sparkles': return <Sparkles size={24} className="text-amber-500" />;
    case 'Map': return <Map size={24} className="text-emerald-500" />;
    case 'Home': return <Home size={24} className="text-indigo-500" />;
    default: return <Star size={24} className="text-amber-500" />;
  }
};

const DEFAULT_PACKAGES = [
  {
    id: 'nri_property_management',
    title: 'NRI Property Management',
    price: '₹5,000 / month',
    amount: 5000,
    iconName: 'ShieldCheck',
    gradient: 'from-blue-500 to-indigo-600',
    desc: 'Complete peace of mind for NRIs. Monthly visits, legal checks, boundary monitoring, and full video reports.',
    features: ['Monthly detailed video reports', 'Boundary stone verification', 'Legal status monitoring', 'Dedicated account manager']
  },
  {
    id: 'monthly_land_monitoring',
    title: 'Monthly Land Monitoring',
    price: '₹2,500 / month',
    amount: 2500,
    iconName: 'Camera',
    gradient: 'from-teal-500 to-emerald-600',
    desc: 'Regular check-ups on your land to prevent encroachment and ensure safety.',
    features: ['1 Physical visit per month', 'Live video confirmation', 'Drone overview images', 'Encroachment alerts']
  },
  {
    id: 'land_cleaning_maintenance',
    title: 'Land Cleaning & Maintenance',
    price: '₹3,000 / month',
    amount: 3000,
    iconName: 'Sparkles',
    gradient: 'from-orange-500 to-amber-600',
    desc: 'Keep your property clean and well-maintained. Includes bush clearing and garbage removal.',
    features: ['Monthly bush & weed clearing', 'Garbage removal', 'Fence maintenance', 'Before/After photos']
  }
];

export default function ClientSubscriptions() {
  const { user } = useOutletContext();
  const [subscriptions, setSubscriptions] = useState([]);
  const [availablePackages, setAvailablePackages] = useState(DEFAULT_PACKAGES);
  const [loading, setLoading] = useState(true);
  
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [globalGst, setGlobalGst] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [landDetails, setLandDetails] = useState('');
  const [mapLink, setMapLink] = useState('');
  const [activeBillingCycle, setActiveBillingCycle] = useState('monthly');
  const [visitDay, setVisitDay] = useState('');
  const [activeChatId, setActiveChatId] = useState(null);
  const [billingCycle, setBillingCycle] = useState('monthly');

  useEffect(() => {
    if (!user?.uid) return;
    
    const fetchPackages = async () => {
      try {
        const docSnap = await getDoc(doc(db, 'settings', 'subscriptions'));
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.gst_percent !== undefined) setGlobalGst(data.gst_percent);
          
          if (data.packages && data.packages.length > 0) {
            const pkgs = data.packages;
            setAvailablePackages(pkgs);
            const planParam = new URLSearchParams(window.location.search).get('plan');
            if (planParam) {
              const match = pkgs.find(p => p.title === planParam);
              if (match) setSelectedPackage(match);
            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch packages:", err);
      }
    };
    fetchPackages();

    const q = query(collection(db, 'subscriptions'), where('client_id', '==', user.uid));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setSubscriptions(data.sort((a, b) => b.created_at?.toMillis() - a.created_at?.toMillis()));
      setLoading(false);
    });
    return unsub;
  }, [user]);

  const handleSubscribe = async () => {
    if (!selectedPackage || !user) return;
    if (!landDetails.trim() || !visitDay) {
      alert("Please provide land details and select a preferred visit day.");
      return;
    }

    setSubmitting(true);
    try {
      const isYearly = activeBillingCycle === 'yearly';
      const actualAmount = isYearly ? (selectedPackage.yearly_amount || 0) : selectedPackage.amount;

      const today = new Date();
      let nextDate = new Date(today.getFullYear(), today.getMonth(), Number(visitDay));
      if (nextDate <= today) {
        nextDate.setMonth(nextDate.getMonth() + 1);
      }
      if (isYearly) {
        nextDate.setFullYear(nextDate.getFullYear() + 1);
      }

      const subRef = await addDoc(collection(db, 'subscriptions'), {
        client_id: user.uid,
        client_name: user.name || 'Unknown',
        client_phone: user.phone || '',
        service_name: selectedPackage.title,
        amount: actualAmount,
        billing_cycle: activeBillingCycle,
        location_coords: mapLink,
        status: 'active',
        next_billing_date: nextDate,
        visit_day: Number(visitDay),
        land_details: landDetails,
        created_at: serverTimestamp(),
      });

      const { generateInvoiceId } = await import('../../services/invoiceService');
      const invoice_id = await generateInvoiceId();

      const halfGst = globalGst / 2;
      const cgstAmt = Math.round(actualAmount * (halfGst / 100));
      const sgstAmt = Math.round(actualAmount * (halfGst / 100));
      const totalAmt = actualAmount + cgstAmt + sgstAmt;

      // Generate the first invoice
      const invoice = {
        invoice_id,
        client_id: user.uid,
        client_name: user.name || 'Unknown',
        client_phone: user.phone || '',
        client_address: landDetails,
        subscription_id: subRef.id,
        items: [
          {
            id: Date.now(),
            description: `Subscription Package: ${selectedPackage.title} (${isYearly ? 'Yearly' : 'Monthly'})`,
            hsn: '9983',
            qty: 1,
            rate: actualAmount,
            per: isYearly ? 'Year' : 'Month'
          }
        ],
        invoice_type: 'final',
        payment_stage: 'full',
        taxable_amount: actualAmount,
        cgst_percent: halfGst,
        sgst_percent: halfGst,
        cgst_amount: cgstAmt,
        sgst_amount: sgstAmt,
        round_off: 0,
        total_amount: totalAmt,
        balance_due: totalAmt,
        advance_paid: 0,
        paid_amount: 0,
        payment_status: 'unpaid',
        status: 'pending',
        notes: `Initial subscription payment for ${selectedPackage.title}. Next billing will be on ${nextDate.toLocaleDateString('en-IN')}.`,
        created_at: serverTimestamp(),
      };
      await addDoc(collection(db, 'invoices'), invoice);

      // Notify admins
      try {
        const { getDocs } = await import('firebase/firestore');
        const adminSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin')));
        adminSnap.forEach(async (adminDoc) => {
          const blsId = user.client_id ? `(${user.client_id})` : '';
          await addDoc(collection(db, 'notifications'), {
            userId: adminDoc.id,
            title: 'New Subscription Added',
            message: `${user.name || 'A client'} ${blsId} just subscribed to ${selectedPackage.title}.`,
            type: 'subscription_created',
            link: '/admin/dashboard',
            read: false,
            createdAt: serverTimestamp(),
          });
        });
      } catch (notifErr) {
        console.warn('Failed to notify admins:', notifErr);
      }

      setSelectedPackage(null);
      setLandDetails('');
      setMapLink('');
      setVisitDay('');
      setBillingCycle('monthly');
      alert('Successfully subscribed! An invoice has been generated for your first month.');
    } catch (err) {
      console.error(err);
      alert('Failed to subscribe. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSubscription = async (subId) => {
    if (!window.confirm("Are you sure you want to cancel this subscription? This action cannot be undone.")) return;
    try {
      await updateDoc(doc(db, 'subscriptions', subId), { status: 'cancelled' });
      alert("Subscription cancelled successfully.");
    } catch (err) {
      console.error(err);
      alert("Failed to cancel subscription. You may not have permission.");
    }
  };


  const activeSubs = subscriptions.filter(s => s.status === 'active');
  const pastSubs = subscriptions.filter(s => s.status !== 'active');

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight mb-2">My Subscriptions</h1>
        <p className="text-slate-500 font-medium">Manage your recurring services and monthly packages.</p>
      </div>

      {/* Active Subscriptions Section */}
      {loading ? (
        <div className="animate-pulse bg-slate-100 rounded-2xl h-32 w-full"></div>
      ) : activeSubs.length > 0 ? (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-800">Active Plans</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSubs.map(sub => (
              <div key={sub.id} className="bg-white border-2 border-blue-500/20 rounded-3xl p-5 shadow-lg shadow-blue-500/5 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none"></div>
                <div className="relative z-10 flex justify-between items-start mb-4">
                  <div>
                    <span className="px-2.5 py-1 bg-blue-100 text-blue-700 font-black text-[10px] uppercase tracking-wider rounded-lg mb-2 inline-block">Active</span>
                    <h3 className="font-bold text-slate-900 text-lg">{sub.service_name}</h3>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-black text-slate-900">₹{sub.amount}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">per month</p>
                  </div>
                </div>
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-600 flex items-center gap-2">
                    <Calendar size={16} className="text-blue-500"/>
                    Next bill: {sub.next_billing_date?.toDate ? sub.next_billing_date.toDate().toLocaleDateString('en-IN') : new Date(sub.next_billing_date).toLocaleDateString('en-IN')}
                  </p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setActiveChatId(activeChatId === sub.id ? null : sub.id)} className="flex items-center gap-1.5 text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                      <MessageSquare size={14} /> {activeChatId === sub.id ? 'Close Chat' : 'Chat'}
                    </button>
                    <button onClick={() => handleCancelSubscription(sub.id)} className="text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors">
                      Cancel
                    </button>
                  </div>
                </div>
                {activeChatId === sub.id && (
                  <SubscriptionChat subscriptionId={sub.id} user={user} isAdmin={false} />
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Subscription Catalog Section */}
      <div className="pt-8">
        <div className="mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-slate-900">Available Packages</h2>
            <p className="text-slate-500 text-sm mt-1">Subscribe to our recurring plans for complete peace of mind.</p>
          </div>
          
          <div className="flex bg-slate-100 p-1.5 rounded-2xl w-full sm:w-auto">
            <button 
              onClick={() => setActiveBillingCycle('monthly')}
              className={`flex-1 sm:w-32 py-2.5 text-sm font-bold rounded-xl transition-all ${activeBillingCycle === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Monthly
            </button>
            <button 
              onClick={() => setActiveBillingCycle('yearly')}
              className={`flex-1 sm:w-32 py-2.5 text-sm font-bold rounded-xl transition-all ${activeBillingCycle === 'yearly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Yearly
            </button>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {availablePackages.map(pkg => {
            const displayAmount = activeBillingCycle === 'yearly' ? (pkg.yearly_amount || 0) : pkg.amount;
            const displayPriceLabel = activeBillingCycle === 'yearly' ? (pkg.yearly_price || `₹${displayAmount.toLocaleString()} / year`) : (pkg.price || `₹${displayAmount.toLocaleString()} / month`);

            return (
              <div key={pkg.id} className="bg-white rounded-3xl border border-slate-200 overflow-hidden hover:shadow-xl transition-all group flex flex-col h-full relative">
                <div className={`h-2 w-full bg-gradient-to-r ${pkg.gradient || 'from-blue-500 to-indigo-600'}`}></div>
                <div className="p-6 flex-1 flex flex-col">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    {getIcon(pkg.iconName)}
                  </div>
                  <h3 className="text-xl font-black text-slate-900 mb-1">{pkg.title}</h3>
                  <p className="text-2xl font-bold text-slate-800 mb-4">{displayPriceLabel}</p>
                  <p className="text-sm text-slate-600 mb-6 flex-1 leading-relaxed">{pkg.desc}</p>
                  
                  <ul className="space-y-3 mb-6">
                    {pkg.features.map(f => (
                      <li key={f} className="flex items-start gap-2 text-sm font-medium text-slate-700">
                        <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <button 
                    onClick={() => setSelectedPackage(pkg)}
                    className="w-full py-3.5 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-colors shadow-lg active:scale-95"
                  >
                    Subscribe Now
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Past Subscriptions */}
      {pastSubs.length > 0 && (
        <div className="pt-8">
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">Past Subscriptions</h2>
          <div className="space-y-3">
            {pastSubs.map(sub => (
              <div key={sub.id} className="bg-white rounded-xl border border-slate-100 overflow-hidden">
                <div className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-bold text-slate-700">{sub.service_name}</p>
                    <p className="text-xs text-slate-400 mt-0.5">Status: {sub.status}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="font-bold text-slate-600">₹{sub.amount}</p>
                    <button 
                      onClick={() => setActiveChatId(activeChatId === sub.id ? null : sub.id)} 
                      className="flex items-center gap-1.5 text-xs font-bold text-slate-500 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition-colors border border-slate-200"
                    >
                      <MessageSquare size={14} /> {activeChatId === sub.id ? 'Close' : 'View Data'}
                    </button>
                  </div>
                </div>
                {activeChatId === sub.id && (
                  <div className="border-t border-slate-100 p-4 bg-slate-50">
                    <SubscriptionChat subscriptionId={sub.id} user={user} isAdmin={false} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subscribe Confirmation Modal */}
      <AnimatePresence>
        {selectedPackage && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-slide-up">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">Confirm Subscription</h3>
                <button onClick={() => setSelectedPackage(null)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
              </div>
              <div className="p-6 space-y-4">
                <div className="text-center">
                  <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                    {getIcon(selectedPackage.iconName)}
                  </div>
                  <h4 className="text-xl font-black text-slate-900">{selectedPackage.title}</h4>
                  <p className="text-slate-500 font-medium mt-1">You will be billed {selectedPackage.price}.</p>
                </div>
                
                <div className="space-y-3">
                  <div className="flex bg-slate-100 p-1 rounded-xl justify-center items-center py-2 text-xs font-bold text-blue-600 shadow-sm border border-slate-200">
                    {activeBillingCycle === 'yearly' ? 'Yearly Billing Plan' : 'Monthly Billing Plan'}
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Land Details (Survey No, Address)</label>
                    <textarea required value={landDetails} onChange={e => setLandDetails(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl outline-none text-sm bg-slate-50 focus:bg-white resize-none h-20" placeholder="Enter full details of the land..."></textarea>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Map Link / Coordinates (Optional)</label>
                    <input type="text" value={mapLink} onChange={e => setMapLink(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl outline-none text-sm bg-slate-50 focus:bg-white" placeholder="Paste Google Maps link here..." />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Billing Date (Invoice Generation Date)</label>
                    <select required value={visitDay} onChange={e => setVisitDay(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl outline-none text-sm bg-slate-50 focus:bg-white cursor-pointer">
                      <option value="" disabled>Select a day</option>
                      {[...Array(28)].map((_, i) => (
                        <option key={i+1} value={i+1}>{i+1}{[1,21].includes(i+1)?'st':[2,22].includes(i+1)?'nd':[3,23].includes(i+1)?'rd':'th'} of the month</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 font-medium mt-4">
                  By confirming, you agree to receive a {activeBillingCycle} invoice for this service. You can pay via wallet or UPI. You can contact support to cancel at any time.
                  <div className="mt-2 pt-2 border-t border-amber-200/50 flex justify-between font-bold">
                    <span>Total Amount (Inc. GST):</span>
                    <span>₹{((activeBillingCycle === 'yearly' ? (selectedPackage.yearly_amount || 0) : selectedPackage.amount) * (1 + globalGst / 100)).toLocaleString(undefined, {maximumFractionDigits: 0})}</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex gap-3">
                  <Button type="button" onClick={() => setSelectedPackage(null)} className="flex-1 bg-slate-100 text-slate-700 font-bold py-3.5 rounded-xl">Cancel</Button>
                  <Button onClick={handleSubscribe} loading={submitting} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl shadow-lg">Confirm</Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
