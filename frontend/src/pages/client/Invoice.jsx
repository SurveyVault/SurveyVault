import { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { subscribeToClientInvoices } from '../../services/invoiceService';
import { formatDate, resolveTimestamp } from '../../utils/helpers';
import { initializePayment, payViaWallet } from '../../services/paymentService';
import { TOKEN_AMOUNT } from '../../utils/paymentConstants';
import { Wallet, CreditCard, Banknote, X, CheckCircle2 } from 'lucide-react';
import PendingApprovalState from '../../components/shared/PendingApprovalState';

const fmtINR = (v) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

export default function Invoice() {
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  // Payment Modal State
  const [activeInvoice, setActiveInvoice] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('online'); // 'online', 'wallet', 'manual'
  const [isProcessing, setIsProcessing] = useState(false);
  const [walletDiscount, setWalletDiscount] = useState(10); // Default to 10%
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');

  useEffect(() => {
    // Fetch global wallet discount setting
    const unsubSettings = onSnapshot(doc(db, 'settings', 'wallet'), (docSnap) => {
      if (docSnap.exists() && docSnap.data().discount_percentage !== undefined) {
        setWalletDiscount(docSnap.data().discount_percentage);
      }
    });
    return () => unsubSettings();
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeToClientInvoices(user.uid, (data) => {
      setInvoices(data);
      setLoading(false);
    });
    return () => unsub();
  }, [user?.uid]);

  const handleOpenPayment = (invoice) => {
    setActiveInvoice(invoice);
    setPaymentMethod('online');
  };

  const handleClosePayment = () => {
    if (isProcessing) return;
    setActiveInvoice(null);
    setPaymentMethod('online');
  };

  const handleProceedPayment = async () => {
    if (!activeInvoice) return;
    setIsProcessing(true);

    if (paymentMethod === 'wallet') {
      await payViaWallet(
        activeInvoice.id,
        (data) => {
          setIsProcessing(false);
          setActiveInvoice(null);
          alert('Wallet Payment successful! Your invoice status has been updated.');
        },
        (errMsg) => {
          console.error('Wallet Payment error:', errMsg);
          alert(errMsg || 'Payment failed or cancelled. Please try again.');
          setIsProcessing(false);
        }
      );
    } else if (paymentMethod === 'online') {
      await initializePayment(
        activeInvoice,
        user,
        () => {
          setIsProcessing(false);
          setActiveInvoice(null);
          alert('Online Payment successful! Your invoice status has been updated.');
        },
        (errMsg) => {
          console.error('Online Payment error:', errMsg);
          alert(errMsg || 'Payment failed or cancelled. Please try again.');
          setIsProcessing(false);
        }
      );
    } else if (paymentMethod === 'manual') {
      // For manual, typically it's just instructions
      setIsProcessing(false);
      alert('Please contact the admin or visit our office to complete the manual payment.');
      setActiveInvoice(null);
    }
  };

  // Derive global metrics
  const totalInvoiced = invoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + (inv.advance_paid || inv.paid_amount || 0), 0);
  const remainingDue = totalInvoiced - totalPaid;
  
  let progressPercent = totalInvoiced > 0 ? Math.min(Math.round((totalPaid / totalInvoiced) * 100), 100) : 0;
  
  // Cap progress at 50% if the final/balance invoice hasn't been generated yet
  const hasFinalInvoice = invoices.some(inv => inv.invoice_type === 'final' || inv.invoice_type === 'balance');
  if (!hasFinalInvoice && progressPercent > 50) {
    progressPercent = 50; 
  }

  let paymentStageStr = 'No Payment Requests';
  if (totalInvoiced > 0) {
    if (totalPaid === 0 && !invoices.some(i => i.status === 'quotation')) paymentStageStr = 'Token Pending';
    else if (invoices.some(i => i.status === 'quotation')) paymentStageStr = 'Quotation Received';
    else if (remainingDue > 0 || !hasFinalInvoice) paymentStageStr = 'In Progress';
    else paymentStageStr = 'Fully Paid';
  }

  // Payment Calculation Helpers for Modal
  const getPaymentDetails = (inv) => {
    if (!inv) return null;
    const isAdvance = inv.invoice_type === 'advance' || inv.payment_stage === 'token';
    const isTokenPayment = isAdvance && (inv.advance_paid || 0) === 0;
    const baseAmount = isTokenPayment ? (inv.token_amount || TOKEN_AMOUNT) : (inv.balance_due || 0);
    
    let discount = 0;
    if (paymentMethod === 'wallet') {
      discount = Math.round(baseAmount * (walletDiscount / 100));
    }
    
    return {
      baseAmount,
      discount,
      finalAmount: baseAmount, // Full amount is paid, discount is given as cashback later
      isTokenPayment
    };
  };

  if (user?.status === 'new') {
    return <PendingApprovalState />;
  }

  const sortedInvoices = [...invoices].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') {
      const nameA = (a.invoice_type || '').toLowerCase();
      const nameB = (b.invoice_type || '').toLowerCase();
      cmp = nameA.localeCompare(nameB);
    } else if (sortBy === 'id') {
      cmp = (a.id || '').localeCompare(b.id || '');
    } else if (sortBy === 'time') {
      const timeA = new Date(resolveTimestamp(a));
      const timeB = new Date(resolveTimestamp(b));
      cmp = (timeA.getHours() * 60 + timeA.getMinutes()) - (timeB.getHours() * 60 + timeB.getMinutes());
    } else {
      cmp = resolveTimestamp(a) - resolveTimestamp(b);
    }
    return sortOrder === 'desc' ? -cmp : cmp;
  });

  return (
    <div className="px-4 lg:px-8 py-6 max-w-4xl mx-auto pb-24">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 text-sm mb-6 transition-colors font-semibold">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Project Billing</h1>
        <p className="text-slate-500 text-sm font-medium">మీ ప్రాజెక్ట్ చెల్లింపు వివరాలు · Track your project payments</p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-48 bg-slate-100 rounded-3xl animate-pulse" />
          <div className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl flex flex-col items-center py-16 text-center shadow-sm">
          <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-3xl mb-4 shadow-inner">💳</div>
          <p className="text-slate-900 font-bold text-lg">No Payment Requests</p>
          <p className="text-slate-500 text-sm mt-1 max-w-xs">Your payment workflow will appear here once the admin initiates the project.</p>
        </div>
      ) : (
        <div className="space-y-6">
          
          {/* Global Summary Card */}
          <div className="bg-slate-900 rounded-3xl shadow-lg overflow-hidden border border-slate-800">
            <div className="p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-800">
              <div>
                <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Project Total Cost</p>
                <p className="text-3xl font-bold text-white">{fmtINR(totalInvoiced)}</p>
              </div>
              <div className="flex gap-3">
                <div className="px-4 py-2 bg-slate-800 rounded-xl border border-slate-700">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Amount Paid</p>
                  <p className="text-lg font-bold text-emerald-400">{fmtINR(totalPaid)}</p>
                </div>
                <div className="px-4 py-2 bg-slate-800 rounded-xl border border-slate-700">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Remaining Due</p>
                  <p className={`text-lg font-bold ${remainingDue > 0 ? 'text-amber-400' : 'text-slate-400'}`}>{fmtINR(remainingDue)}</p>
                </div>
              </div>
            </div>
            <div className="p-6 md:px-8 md:py-5 bg-slate-800/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${
                  paymentStageStr === 'Fully Paid' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                  paymentStageStr === 'In Progress' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
                  'bg-blue-500/20 text-blue-400 border-blue-500/30'
                }`}>
                  {paymentStageStr}
                </span>
                {paymentStageStr === 'Fully Paid' && (
                  <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    All files unlocked
                  </span>
                )}
                {paymentStageStr === 'In Progress' && (
                  <span className="text-xs text-slate-400 font-medium">Final payment required to download deliverables</span>
                )}
              </div>
              
              <div className="flex-1 max-w-xs w-full">
                <div className="flex justify-between text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wider">
                  <span>Progress</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-1000 ${progressPercent === 100 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${progressPercent}%` }}></div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-8 mb-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider ml-1">Payment Requests</h3>
            {invoices.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="date">Sort by Date</option>
                  <option value="time">Sort by Time</option>
                  <option value="name">Sort by Type</option>
                  <option value="id">Sort by ID</option>
                </select>
                <button 
                  onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                  className="p-2 border border-slate-200 rounded-xl bg-white hover:bg-slate-50 text-slate-700 transition-colors shrink-0"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" /></svg>
                </button>
              </div>
            )}
          </div>
          
          <div className="space-y-4">
            {sortedInvoices.map((inv) => {
              const isQuotation = inv.status === 'quotation';
              const isPaid = inv.balance_due === 0 && !isQuotation;
              const isPending = inv.balance_due > 0 && !isQuotation;
              const isAdvance = inv.invoice_type === 'advance' || inv.payment_stage === 'token';
              const balanceDue = inv.balance_due || 0;
              const dateStr = inv.created_at?.toDate?.()?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

              return (
                <div key={inv.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col sm:flex-row sm:items-center justify-between p-5 gap-4 hover:shadow-md transition-shadow">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner ${
                      isQuotation ? 'bg-purple-50 text-purple-600' :
                      isPaid ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                    }`}>
                      {isPaid ? <CheckCircle2 className="w-6 h-6" /> : <Banknote className="w-6 h-6" />}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-lg">
                        {(() => {
                          if (isQuotation) return 'Quotation';
                          if (inv.service_id === 'call_experts' || inv.service_type === 'call_experts') return 'Call Experts Payment';
                          if (inv.payment_stage === 'token') return 'Token Payment';
                          if (inv.payment_stage === 'partial') return isPaid ? 'Full Payment' : 'Partial Payment';
                          if (inv.payment_stage === 'full') return 'Full Payment';
                          if (inv.invoice_type === 'advance') return 'Token Payment';
                          return 'Final Payment';
                        })()}
                      </h4>
                      <p className="text-slate-400 text-xs font-medium mt-0.5">
                        {dateStr} · Req #{inv.id?.slice(0, 8).toUpperCase()}
                      </p>
                      {inv.payment_mode && inv.wallet_cashback > 0 && (
                        <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mt-1">Wallet Cashback Earned</p>
                      )}
                      {inv.payment_mode === 'offline' && (
                        <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mt-1">Cleared Offline</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-5">
                    <div className="text-left sm:text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{isQuotation ? 'Quoted Amount' : (isPaid ? 'Amount Paid' : 'Amount Due')}</p>
                      <p className={`font-black text-xl ${isPaid ? 'text-slate-900' : (isQuotation ? 'text-purple-600' : 'text-amber-600')}`}>
                        {fmtINR(isPaid ? inv.total_amount : (isAdvance && (inv.advance_paid || 0) === 0 ? inv.token_amount : balanceDue))}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button onClick={() => {
                        if (inv.invoice_pdf_url) window.open(inv.invoice_pdf_url, '_blank');
                        else navigate(`/invoice/${inv.id}?type=request`);
                      }}
                        className="py-3 px-4 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 font-bold rounded-xl text-sm transition-all flex items-center gap-2 whitespace-nowrap">
                        Invoice
                      </button>
                      
                      {!isPaid && isPending && !isQuotation && (
                        <button
                          onClick={() => handleOpenPayment(inv)}
                          className="py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition-all shadow-sm shadow-blue-500/30 whitespace-nowrap"
                        >
                          Pay Now
                        </button>
                      )}
                      
                      {isQuotation && (
                        <button
                          disabled
                          className="py-3 px-6 bg-slate-100 text-slate-500 font-bold rounded-xl text-sm whitespace-nowrap cursor-not-allowed"
                        >
                          Contact Admin to Approve
                        </button>
                      )}
                      
                      {(isPaid || (inv.advance_paid || 0) > 0) && (
                        <button onClick={() => {
                          if (inv.receipt_pdf_url) window.open(inv.receipt_pdf_url, '_blank');
                          else navigate(`/invoice/${inv.id}?type=receipt`);
                        }}
                          className="py-3 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold rounded-xl text-sm transition-all flex items-center gap-2 whitespace-nowrap">
                          Receipt
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      )}

      {/* Payment Modal */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-xl overflow-hidden animate-fade-in relative">
            <button 
              onClick={handleClosePayment}
              disabled={isProcessing}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-6 md:p-8">
              <h2 className="text-2xl font-bold text-slate-900 mb-1">Select Payment Method</h2>
              <p className="text-slate-500 text-sm mb-6">Choose how you want to pay for this invoice.</p>

              <div className="space-y-3 mb-8">
                {/* Wallet Option */}
                <label className={`flex items-start gap-4 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  paymentMethod === 'wallet' ? 'border-amber-500 bg-amber-50/50' : 'border-slate-200 hover:border-amber-200'
                }`}>
                  <div className="mt-0.5">
                    <input 
                      type="radio" 
                      name="payment_method" 
                      value="wallet" 
                      checked={paymentMethod === 'wallet'} 
                      onChange={() => setPaymentMethod('wallet')}
                      className="w-4 h-4 text-amber-500 focus:ring-amber-500"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Wallet className="w-5 h-5 text-slate-700" />
                      <span className="font-bold text-slate-900">SurveyVault Wallet</span>
                    </div>
                    <p className="text-xs text-slate-500">Pay directly using your internal wallet balance.</p>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded-lg uppercase tracking-wider">
                      <CheckCircle2 className="w-3 h-3" />
                      {walletDiscount}% Cashback
                    </div>
                  </div>
                </label>

                {/* Online Payment */}
                <label className={`flex items-start gap-4 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  paymentMethod === 'online' ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 hover:border-blue-200'
                }`}>
                  <div className="mt-0.5">
                    <input 
                      type="radio" 
                      name="payment_method" 
                      value="online" 
                      checked={paymentMethod === 'online'} 
                      onChange={() => setPaymentMethod('online')}
                      className="w-4 h-4 text-blue-600 focus:ring-blue-600"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <CreditCard className="w-5 h-5 text-slate-700" />
                      <span className="font-bold text-slate-900">Online Payment</span>
                    </div>
                    <p className="text-xs text-slate-500">Pay securely via UPI, NetBanking, or Cards.</p>
                  </div>
                </label>

                {/* Manual Payment */}
                <label className={`flex items-start gap-4 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  paymentMethod === 'manual' ? 'border-slate-400 bg-slate-50' : 'border-slate-200 hover:border-slate-300'
                }`}>
                  <div className="mt-0.5">
                    <input 
                      type="radio" 
                      name="payment_method" 
                      value="manual" 
                      checked={paymentMethod === 'manual'} 
                      onChange={() => setPaymentMethod('manual')}
                      className="w-4 h-4 text-slate-600 focus:ring-slate-600"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Banknote className="w-5 h-5 text-slate-700" />
                      <span className="font-bold text-slate-900">Manual Payment</span>
                    </div>
                    <p className="text-xs text-slate-500">Cash or bank transfer instructions.</p>
                  </div>
                </label>
              </div>

              {/* Payment Summary */}
              {paymentMethod !== 'manual' && (
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 mb-6">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Payment Summary</h4>
                  <div className="space-y-2 text-sm font-medium">
                    <div className="flex justify-between text-slate-600">
                      <span>Remaining Amount</span>
                      <span>{fmtINR(getPaymentDetails(activeInvoice).baseAmount)}</span>
                    </div>
                    
                    {getPaymentDetails(activeInvoice).discount > 0 && (
                      <div className="flex justify-between text-emerald-600">
                        <span>Wallet Cashback Earned ({walletDiscount}%)</span>
                        <span>+ {fmtINR(getPaymentDetails(activeInvoice).discount)} to Wallet</span>
                      </div>
                    )}
                    
                    <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-slate-900 text-lg">
                      <span>Final Payable</span>
                      <span>{fmtINR(getPaymentDetails(activeInvoice).finalAmount)}</span>
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={handleProceedPayment}
                disabled={isProcessing}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-white transition-all shadow-sm ${
                  paymentMethod === 'wallet' ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/30' :
                  paymentMethod === 'online' ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/30' :
                  'bg-slate-800 hover:bg-slate-900 shadow-slate-800/30'
                } disabled:opacity-50 flex items-center justify-center gap-2`}
              >
                {isProcessing ? 'Processing...' : `Proceed with ${paymentMethod === 'wallet' ? 'Wallet' : paymentMethod === 'online' ? 'Online' : 'Manual'} Payment`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
