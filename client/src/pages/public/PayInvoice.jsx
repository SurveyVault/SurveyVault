import { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../services/firebase';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { Shield, Loader2, CheckCircle, XCircle } from 'lucide-react';
import { loadCashfreeScript } from '../../services/paymentService';
export default function PayInvoice() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [payLoading, setPayLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [paymentSessionId, setPaymentSessionId] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [paymentLink, setPaymentLink] = useState(null);
  
  // Track if we auto-launched
  const [hasAutoLaunched, setHasAutoLaunched] = useState(false);

  useEffect(() => {
    const fetchAndInitialize = async () => {
      try {
        setLoading(true);
        
        const returnOrderId = searchParams.get('order_id');
        if (returnOrderId) {
           // Verify returning payment
           const verifyPayment = httpsCallable(functions, 'verifyPayment');
           await verifyPayment({
             order_id: returnOrderId,
             invoice_id: id
           });
           setSuccess(true);
           setInvoice({ id, status: 'paid', balance_due: 0 }); // Mock minimal state for success UI
           setLoading(false);
           return;
        }

        // Load Cashfree SDK immediately
        const isLoaded = await loadCashfreeScript();
        if (!isLoaded) {
          throw new Error('Payment gateway failed to load. Please check your internet connection.');
        }

        // Call the secure cloud function to fetch invoice and generate session
        const returnUrl = `${window.location.origin}/pay/${id}?order_id={order_id}`;
        const createOrder = httpsCallable(functions, 'createOrder');
        const { data } = await createOrder({ 
           invoice_id: id,
           return_url: returnUrl 
        });
        
        if (data.invoiceData) {
          setInvoice({ id, ...data.invoiceData });
        }
        
        
        setPaymentSessionId(data.payment_session_id);
        setOrderId(data.order_id);
        
        const appId = import.meta.env.CASHFREE_APP_ID || import.meta.env.VITE_CASHFREE_APP_ID || "12930774796114f6be179a4a3a17703921";
        const isProd = appId && !appId.startsWith("TEST");
        const fallbackLink = isProd 
          ? `https://payments.cashfree.com/order/#${data.payment_session_id}`
          : `https://sandbox.cashfree.com/pg/order/#${data.payment_session_id}`;
        
        setPaymentLink(data.payment_link || fallbackLink);

      } catch (err) {
        console.error(err);
        if (err.message === 'This invoice has already been paid.' || err?.code === 'already-exists') {
           setSuccess(true);
           setInvoice({ id, status: 'paid', balance_due: 0 }); // Mock minimal state for success UI
        } else {
           setError(err.message || 'Could not load invoice details.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchAndInitialize();
  }, [id]);

  const handlePay = async () => {
    if ((!paymentSessionId && !paymentLink) || (!window.Cashfree && !paymentLink)) return;
    
    setPayLoading(true);
    
    try {
      const isMobile = window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      
      const appId = import.meta.env.CASHFREE_APP_ID || import.meta.env.VITE_CASHFREE_APP_ID || "12930774796114f6be179a4a3a17703921";
      const isProd = appId && !appId.startsWith("TEST");
      const cashfree = window.Cashfree({ mode: isProd ? "production" : "sandbox" });
      
      const checkoutOptions = {
        paymentSessionId: paymentSessionId,
        redirectTarget: isMobile ? "_self" : "_modal"
      };

      cashfree.checkout(checkoutOptions).then(async (result) => {
        if (result.error) {
          console.error("Cashfree checkout error:", result.error);
          alert(result.error.message || 'Payment was cancelled or failed.');
          setPayLoading(false);
          return;
        }

        if (result.paymentDetails) {
          // Verify with Backend
          const verifyPayment = httpsCallable(functions, 'verifyPayment');
          await verifyPayment({
            order_id: orderId,
            invoice_id: id
          });
          
          setSuccess(true);
        }
      }).catch(err => {
         console.error("Cashfree checkout promise error:", err);
         alert('Payment checkout failed unexpectedly. Please try again.');
         setPayLoading(false);
      });

    } catch (err) {
      console.error(err);
      alert('Payment initialization failed. Please try again.');
      setPayLoading(false);
    }
  };

  // Auto-launch checkout when ready
  useEffect(() => {
    if (paymentSessionId && !hasAutoLaunched && !success && !error && !loading) {
      setHasAutoLaunched(true);
      handlePay();
    }
  }, [paymentSessionId, hasAutoLaunched, success, error, loading]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <Loader2 className="w-10 h-10 text-emerald-500 animate-spin mb-4" />
        <p className="text-slate-600 font-medium">Loading secure payment portal...</p>
      </div>
    );
  }

  if (error && !success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white p-8 rounded-2xl shadow-sm text-center max-w-sm w-full border border-red-100">
          <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Access Denied</h2>
          <p className="text-slate-600 text-sm mb-6">{error}</p>
          <button onClick={() => navigate(`/pay/${id}`, { replace: true })} className="px-6 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (success || (invoice && invoice.balance_due === 0) || (invoice && invoice.status === 'paid')) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white p-8 rounded-3xl shadow-xl shadow-emerald-500/10 text-center max-w-sm w-full border border-emerald-100">
          <div className="w-20 h-20 bg-emerald-500 text-white rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg shadow-emerald-500/30">
            <CheckCircle className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Payment Successful!</h2>
          <p className="text-slate-600 mb-6">This invoice has been fully paid. Thank you for choosing Bharat Land Surveyors.</p>
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-sm font-medium text-slate-500">
            Invoice #{invoice?.invoice_id || invoice?.id?.slice(0, 8).toUpperCase() || id.slice(0, 8).toUpperCase()}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6">
      <div className="max-w-md mx-auto">
        
        {/* Header */}
        <div className="text-center mb-10">
          <div className="w-16 h-16 bg-white rounded-2xl border border-slate-200 shadow-sm flex items-center justify-center mx-auto mb-4">
            <span className="font-bold text-emerald-600 text-xl tracking-tighter">BLS</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Bharat Land Surveyors</h1>
          <p className="text-slate-500 text-sm mt-1 flex items-center justify-center gap-1">
            <Shield className="w-4 h-4 text-emerald-500" /> Secure Payment Portal
          </p>
        </div>

        {/* Invoice Card */}
        {invoice && (
          <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden mb-6">
            <div className="p-6 border-b border-slate-100 bg-slate-900 text-white text-center">
              <p className="text-slate-400 text-sm font-medium uppercase tracking-wider mb-2">Balance Due</p>
              <h2 className="text-4xl font-extrabold tracking-tight">{formatCurrency(invoice.balance_due)}</h2>
            </div>
            
            <div className="p-6">
              <div className="flex justify-between items-center mb-4 text-sm">
                <span className="text-slate-500">Invoice Number</span>
                <span className="font-bold text-slate-900">#{invoice.invoice_id || invoice.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <div className="flex justify-between items-center mb-4 text-sm">
                <span className="text-slate-500">Date Issued</span>
                <span className="font-medium text-slate-900">{formatDate(invoice.created_at)}</span>
              </div>
              <div className="flex justify-between items-center mb-4 text-sm">
                <span className="text-slate-500">Billed To</span>
                <span className="font-medium text-slate-900 text-right">{invoice.client_name}</span>
              </div>
              <div className="flex justify-between items-center pb-4 text-sm border-b border-slate-100 mb-4">
                <span className="text-slate-500">Description</span>
                <span className="font-medium text-slate-900 text-right truncate max-w-[200px]">{invoice.description}</span>
              </div>

              {/* Total Math */}
              <div className="space-y-2">
                 <div className="flex justify-between text-sm">
                   <span className="text-slate-500">Grand Total</span>
                   <span className="font-medium">{formatCurrency(invoice.total_amount)}</span>
                 </div>
                 <div className="flex justify-between text-sm">
                   <span className="text-slate-500">Advance Paid</span>
                   <span className="font-medium text-emerald-600">-{formatCurrency(invoice.advance_paid)}</span>
                 </div>
                 {invoice.wallet_discount > 0 && (
                   <div className="flex justify-between text-sm">
                     <span className="text-slate-500">Wallet Discount</span>
                     <span className="font-medium text-emerald-600">-{formatCurrency(invoice.wallet_discount)}</span>
                   </div>
                 )}
              </div>
            </div>
          </div>
        )}

        {/* Payment Action */}
        <button
          onClick={handlePay}
          disabled={payLoading || !paymentSessionId}
          className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-lg shadow-emerald-600/25 transition-all hover:-translate-y-1 active:scale-95 disabled:opacity-70 disabled:hover:translate-y-0 disabled:active:scale-100 flex items-center justify-center gap-3 text-lg"
        >
          {payLoading ? (
            <><Loader2 className="w-6 h-6 animate-spin" /> Processing...</>
          ) : (
            <><Shield className="w-6 h-6" /> Pay Securely</>
          )}
        </button>

        <p className="text-center text-xs text-slate-400 mt-6 flex justify-center items-center gap-1">
          <Shield className="w-3 h-3" /> Secure Online Payment
        </p>
      </div>
    </div>
  );
}
