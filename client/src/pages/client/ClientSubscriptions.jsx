import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { useOutletContext } from 'react-router-dom';
import { Calendar, ShieldCheck, Camera, Sparkles, MapPin, CheckCircle, ArrowRight, X } from 'lucide-react';
import Button from '../../components/common/Button';
import { AnimatePresence } from 'framer-motion';

const SUBSCRIPTION_PACKAGES = [
  {
    id: 'nri_property_management',
    title: 'NRI Property Management',
    price: '₹5,000 / month',
    amount: 5000,
    icon: <ShieldCheck size={24} className="text-blue-500" />,
    gradient: 'from-blue-500 to-indigo-600',
    desc: 'Complete peace of mind for NRIs. Monthly visits, legal checks, boundary monitoring, and full video reports.',
    features: ['Monthly detailed video reports', 'Boundary stone verification', 'Legal status monitoring', 'Dedicated account manager']
  },
  {
    id: 'monthly_land_monitoring',
    title: 'Monthly Land Monitoring',
    price: '₹2,500 / month',
    amount: 2500,
    icon: <Camera size={24} className="text-teal-500" />,
    gradient: 'from-teal-500 to-emerald-600',
    desc: 'Regular check-ups on your land to prevent encroachment and ensure safety.',
    features: ['1 Physical visit per month', 'Live video confirmation', 'Drone overview images', 'Encroachment alerts']
  },
  {
    id: 'land_cleaning_maintenance',
    title: 'Land Cleaning & Maintenance',
    price: '₹3,000 / month',
    amount: 3000,
    icon: <Sparkles size={24} className="text-amber-500" />,
    gradient: 'from-orange-500 to-amber-600',
    desc: 'Keep your property clean and well-maintained. Includes bush clearing and garbage removal.',
    features: ['Monthly bush & weed clearing', 'Garbage removal', 'Fence maintenance', 'Before/After photos']
  }
];

export default function ClientSubscriptions() {
  const { user } = useOutletContext();
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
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
    setSubmitting(true);
    try {
      const nextDate = new Date();
      nextDate.setMonth(nextDate.getMonth() + 1);

      await addDoc(collection(db, 'subscriptions'), {
        client_id: user.uid,
        client_name: user.name || 'Unknown',
        client_phone: user.phone || '',
        service_name: selectedPackage.title,
        amount: selectedPackage.amount,
        status: 'active',
        next_billing_date: nextDate,
        created_at: serverTimestamp(),
      });
      setSelectedPackage(null);
      alert('Successfully subscribed! You will be billed monthly.');
    } catch (err) {
      console.error(err);
      alert('Failed to subscribe. Please try again.');
    } finally {
      setSubmitting(false);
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
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Subscription Catalog Section */}
      <div className="pt-8">
        <div className="mb-6">
          <h2 className="text-2xl font-black text-slate-900">Available Packages</h2>
          <p className="text-slate-500 text-sm mt-1">Subscribe to our monthly plans for complete peace of mind.</p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {SUBSCRIPTION_PACKAGES.map(pkg => {
            const isSubscribed = activeSubs.some(s => s.service_name === pkg.title);
            return (
              <div key={pkg.id} className="bg-white rounded-3xl border border-slate-200 overflow-hidden hover:shadow-xl transition-all group flex flex-col h-full">
                <div className={`h-2 w-full bg-gradient-to-r ${pkg.gradient}`}></div>
                <div className="p-6 flex-1 flex flex-col">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    {pkg.icon}
                  </div>
                  <h3 className="text-xl font-black text-slate-900 mb-1">{pkg.title}</h3>
                  <p className="text-2xl font-bold text-slate-800 mb-4">{pkg.price}</p>
                  <p className="text-sm text-slate-600 mb-6 flex-1 leading-relaxed">{pkg.desc}</p>
                  
                  <ul className="space-y-3 mb-6">
                    {pkg.features.map(f => (
                      <li key={f} className="flex items-start gap-2 text-sm font-medium text-slate-700">
                        <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  {isSubscribed ? (
                    <button disabled className="w-full py-3.5 bg-slate-100 text-slate-400 font-bold rounded-xl cursor-not-allowed">
                      Currently Subscribed
                    </button>
                  ) : (
                    <button 
                      onClick={() => setSelectedPackage(pkg)}
                      className="w-full py-3.5 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-colors shadow-lg active:scale-95"
                    >
                      Subscribe Now
                    </button>
                  )}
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
              <div key={sub.id} className="flex items-center justify-between p-4 bg-white rounded-xl border border-slate-100">
                <div>
                  <p className="font-bold text-slate-700">{sub.service_name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">Status: {sub.status}</p>
                </div>
                <p className="font-bold text-slate-600">₹{sub.amount}</p>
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
                    {selectedPackage.icon}
                  </div>
                  <h4 className="text-xl font-black text-slate-900">{selectedPackage.title}</h4>
                  <p className="text-slate-500 font-medium mt-1">You will be billed {selectedPackage.price}.</p>
                </div>
                
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 font-medium">
                  By confirming, you agree to receive a monthly invoice for this service. You can pay via wallet or UPI each month. You can contact support to cancel at any time.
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
