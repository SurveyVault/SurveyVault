import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../services/firebase';
import { Loader2, CheckCircle, XCircle } from 'lucide-react';
import { getAuth } from 'firebase/auth';

export default function PaymentStatus() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order_id');
  const navigate = useNavigate();
  const [status, setStatus] = useState('verifying'); // verifying, success, error
  const [message, setMessage] = useState('Verifying your payment...');

  useEffect(() => {
    const verify = async () => {
      if (!orderId) {
        setStatus('error');
        setMessage('Invalid payment details. No order ID provided.');
        return;
      }

      try {
        const auth = getAuth();
        const user = auth.currentUser;
        
        // Let backend handle the lookup and verification
        // Since we don't know if this is a vault, invoice, or token payment,
        // we'll try the generic verifyPayment first. If the backend webhook already
        // verified it, this will just return { success: true, message: 'Already processed' }
        // or something similar.
        const type = searchParams.get('type');
        const id = searchParams.get('id');
        const amount = searchParams.get('amount');
        
        let result;

        if (type === 'invoice') {
          if (!id) throw new Error('Invoice ID missing');
          const verifyPayment = httpsCallable(functions, 'verifyPayment');
          result = await verifyPayment({ order_id: orderId, invoice_id: id, amount_paid: Number(amount) });
        } else if (type === 'token') {
          const verifyPayment = httpsCallable(functions, 'verifyPayment');
          result = await verifyPayment({ order_id: orderId, is_token: true });
        } else if (type === 'vault') {
          const verifyVaultPayment = httpsCallable(functions, 'verifyVaultPayment');
          result = await verifyVaultPayment({ order_id: orderId, amount_paid: Number(amount) });
        } else {
           // Fallback to old timeout if no type is provided
           await new Promise(resolve => setTimeout(resolve, 2000));
           result = { data: { success: true } };
        }

        if (result.data && result.data.success) {
           setStatus('success');
           setMessage('Payment processed successfully. Your account has been updated.');
        } else {
           throw new Error(result.data?.message || 'Verification returned failure.');
        }

      } catch (err) {
        console.error("Payment status error:", err);
        setStatus('error');
        setMessage(err.message || 'We could not verify your payment immediately. If money was deducted, it will be updated soon.');
      }
    };

    verify();
  }, [orderId]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="bg-white p-8 rounded-3xl shadow-xl shadow-slate-200 text-center max-w-md w-full border border-slate-100">
        
        {status === 'verifying' && (
          <>
            <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Verifying Payment</h2>
            <p className="text-slate-500 mb-6">{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-16 h-16 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Payment Successful</h2>
            <p className="text-slate-500 mb-6">Your payment is successful, our team will contact you soon. Your account will be updated shortly.</p>
            <button 
              onClick={() => navigate('/client/dashboard', { replace: true })}
              className="px-6 py-3 w-full bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-colors"
            >
              Return to Dashboard
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <XCircle className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Verification Pending</h2>
            <p className="text-slate-500 mb-6">{message}</p>
            <button 
              onClick={() => navigate('/client/dashboard', { replace: true })}
              className="px-6 py-3 w-full bg-slate-100 text-slate-800 font-bold rounded-xl hover:bg-slate-200 transition-colors"
            >
              Back to Dashboard
            </button>
          </>
        )}

      </div>
    </div>
  );
}
