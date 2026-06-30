import { functions } from './firebase';
import { httpsCallable } from 'firebase/functions';

// Utility to load Cashfree script dynamically
export const loadCashfreeScript = () => {
  return new Promise((resolve) => {
    if (window.Cashfree) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

const getCashfreeInstance = async () => {
  const isLoaded = await loadCashfreeScript();
  if (!isLoaded) {
    throw new Error('Cashfree SDK failed to load. Are you online?');
  }
  return window.Cashfree({
    mode: "sandbox", // Using sandbox mode as per keys provided
  });
};

export const initializePayment = async (invoice, user, onSuccess, onError) => {
  try {
    const cashfree = await getCashfreeInstance();

    // 1. Determine amount to pay
    const isAdvance = invoice.invoice_type === 'advance' || invoice.payment_stage === 'token';
    const amountToPay = (isAdvance && (invoice.advance_paid || 0) === 0)
      ? (invoice.token_amount || invoice.balance_due || 0)
      : (invoice.balance_due || 0);

    // 2. Call Cloud Function to create an order
    const createOrder = httpsCallable(functions, 'createOrder');
    const { data: orderData } = await createOrder({
      amount: amountToPay,
      receipt: invoice.id || invoice.invoice_id,
      client_id: user.uid,
      phone: user.phone || '9999999999'
    });

    // 3. Open Cashfree Checkout Modal
    const checkoutOptions = {
      paymentSessionId: orderData.payment_session_id,
      redirectTarget: "_self"
    };

    cashfree.checkout(checkoutOptions).then(async (result) => {
      if (result.error) {
        console.log("Cashfree payment error or closed:", result.error);
        if (onError) onError(result.error.message || 'Payment closed or failed.');
        return;
      }
      if (result.paymentDetails) {
        // 4. Verify Payment via Cloud Function
        const verifyPayment = httpsCallable(functions, 'verifyPayment');
        await verifyPayment({
          order_id: orderData.order_id,
          invoice_id: invoice.id || invoice.invoice_id,
          client_id: user.uid,
          amount_paid: amountToPay
        });
        
        if (onSuccess) onSuccess();
      }
    });

  } catch (error) {
    console.error("Payment Initialization Error:", error);
    if (onError) onError(error.message || "Failed to initialize payment. Please try again.");
    else alert(error.message || "Failed to initialize payment. Please try again.");
  }
};

export const initializeTokenPayment = async (amount, user, onSuccess, onError) => {
  try {
    const cashfree = await getCashfreeInstance();

    const createOrder = httpsCallable(functions, 'createOrder');
    const { data: orderData } = await createOrder({
      amount: amount,
      receipt: 'token_payment',
      client_id: user.uid,
      phone: user.phone || '9999999999'
    });

    const checkoutOptions = {
      paymentSessionId: orderData.payment_session_id,
      redirectTarget: "_self"
    };

    cashfree.checkout(checkoutOptions).then(async (result) => {
      if (result.error) {
        if (onError) onError(result.error.message || 'Payment closed or failed.');
        return;
      }
      if (result.paymentDetails) {
        const verifyPayment = httpsCallable(functions, 'verifyPayment');
        await verifyPayment({
          order_id: orderData.order_id,
          client_id: user.uid,
          is_token: true
        });
        
        onSuccess({
          paymentId: result.paymentDetails.paymentMessage, // using message as a placeholder
          orderId: orderData.order_id,
          signature: "cashfree_verified" // no signature needed for Cashfree backend verification
        });
      }
    });

  } catch (error) {
    console.error("Token Payment Error:", error);
    if (onError) onError(error.message || "Failed to initialize payment. Please try again.");
  }
};

export const initializeVaultPayment = async (amount, user, onSuccess, onError) => {
  try {
    const cashfree = await getCashfreeInstance();

    const createOrder = httpsCallable(functions, 'createOrder');
    const { data: orderData } = await createOrder({
      amount: amount,
      receipt: 'vault_topup',
      client_id: user.uid,
      phone: user.phone || '9999999999'
    });

    const checkoutOptions = {
      paymentSessionId: orderData.payment_session_id,
      redirectTarget: "_self"
    };

    cashfree.checkout(checkoutOptions).then(async (result) => {
      if (result.error) {
        if (onError) onError(result.error.message || 'Payment closed or failed.');
        return;
      }
      if (result.paymentDetails) {
        const verifyVaultPayment = httpsCallable(functions, 'verifyVaultPayment');
        await verifyVaultPayment({
          order_id: orderData.order_id,
          amount_paid: amount
        });
        
        if (onSuccess) onSuccess();
      }
    });

  } catch (error) {
    console.error("Vault Payment Error:", error);
    if (onError) onError(error.message || "Failed to initialize vault payment. Please try again.");
  }
};

export const payViaWallet = async (invoiceId, onSuccess, onError) => {
  try {
    const payInvoiceViaWallet = httpsCallable(functions, 'payInvoiceViaWallet');
    const { data } = await payInvoiceViaWallet({ invoice_id: invoiceId });
    
    if (data.success && onSuccess) {
      onSuccess(data);
    }
  } catch (error) {
    console.error("Wallet Payment Error:", error);
    if (onError) onError(error.message || "Failed to pay via wallet.");
  }
};