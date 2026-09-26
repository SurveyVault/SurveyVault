import { functions } from './firebase';
import { httpsCallable } from 'firebase/functions';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

// Utility to load Cashfree script dynamically
export const loadCashfreeScript = () => {
  return new Promise((resolve) => {
    if (window.Cashfree) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    
    let isHandled = false;
    const timeout = setTimeout(() => {
      if (!isHandled) {
        isHandled = true;
        resolve(false);
      }
    }, 10000); // 10s timeout

    script.onload = () => {
      if (!isHandled) {
        isHandled = true;
        clearTimeout(timeout);
        resolve(true);
      }
    };
    script.onerror = () => {
      if (!isHandled) {
        isHandled = true;
        clearTimeout(timeout);
        resolve(false);
      }
    };
    document.body.appendChild(script);
  });
};

const getCashfreeInstance = async (mode = null) => {
  const isLoaded = await loadCashfreeScript();
  if (!isLoaded) {
    throw new Error('Cashfree SDK failed to load. Are you online?');
  }
  if (mode) {
    return window.Cashfree({ mode });
  }
  const appId = import.meta.env.CASHFREE_APP_ID || import.meta.env.VITE_CASHFREE_APP_ID || "12930774796114f6be179a4a3a17703921";
  const isProd = appId && !appId.startsWith("TEST");
  return window.Cashfree({
    mode: isProd ? "production" : "sandbox"
  });
};

// Helper to manually close Cashfree modal if it hangs after returning to app
const cleanupCashfreeModal = () => {
  try {
    document.querySelectorAll('iframe').forEach(iframe => {
      if (iframe.src && iframe.src.includes('cashfree.com')) {
        let el = iframe;
        while(el.parentElement && el.parentElement !== document.body) {
           el = el.parentElement;
        }
        if (el !== document.body) el.remove();
        else iframe.remove();
      }
    });
    document.querySelectorAll('[id^="cf-checkout"], [id^="cashfree-"]').forEach(el => el.remove());
  } catch(e) { /* ignore */ }
};

// Background listener to verify payment when app resumes (for UPI intents)
const setupPaymentMonitor = async (verifyPayload, onSuccessCallback, verifyFunctionName = 'verifyPayment') => {
  let isComplete = false;
  let appListener = null;

  const checkPayment = async (attempts = 0) => {
    if (isComplete) return;
    try {
      const verifyFunc = httpsCallable(functions, verifyFunctionName);
      const result = await verifyFunc(verifyPayload);
      
      if (result.data && result.data.success) {
        isComplete = true;
        if (appListener) appListener.remove();
        cleanupCashfreeModal();
        onSuccessCallback(result.data);
      }
    } catch (err) {
      if (attempts < 3) {
        // Retry a few times in case Cashfree backend takes a moment to update
        setTimeout(() => checkPayment(attempts + 1), 2000);
      }
    }
  };

  try {
    appListener = await App.addListener('appStateChange', async ({ isActive }) => {
      if (isActive && !isComplete) {
        checkPayment(0);
      }
    });
  } catch(e) {
    // App plugin might not be available on pure web
  }

  return {
    markComplete: () => {
      isComplete = true;
      if (appListener) appListener.remove();
    },
    isComplete: () => isComplete,
    checkPayment
  };
};

export const initializePayment = async (invoice, user, onSuccess, onError) => {
  let monitor = null;
  try {
    const isAdvance = invoice.invoice_type === 'advance' || invoice.payment_stage === 'token';
    const amountToPay = (isAdvance && (invoice.advance_paid || 0) === 0)
      ? (invoice.token_amount || invoice.balance_due || 0)
      : (invoice.balance_due || 0);

    const createOrder = httpsCallable(functions, 'createOrder');
    
    let safePhone = (user.phone || '9999999999').replace(/\\D/g, '');
    if (safePhone.startsWith('91') && safePhone.length > 10) safePhone = safePhone.substring(2);
    if (!safePhone || safePhone.length < 10) safePhone = '9999999999';

    const { data: orderData } = await createOrder({
      amount: amountToPay,
      receipt: invoice.id || invoice.invoice_id,
      client_id: user.uid,
      phone: safePhone,
      return_url: `https://thesurveyvault.com/payment-status?order_id={order_id}&type=invoice&id=${invoice.id || invoice.invoice_id}&amount=${amountToPay}`
    });

    monitor = await setupPaymentMonitor({
      order_id: orderData.order_id,
      invoice_id: invoice.id || invoice.invoice_id,
      client_id: user.uid,
      amount_paid: amountToPay
    }, () => {
      if (onSuccess) onSuccess();
    });

    const isMobile = Capacitor.isNativePlatform() || window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const cashfree = await getCashfreeInstance(orderData.environment);
    
    const checkoutOptions = {
      paymentSessionId: orderData.payment_session_id,
      redirectTarget: isMobile ? "_self" : "_modal"
    };

    cashfree.checkout(checkoutOptions).then(async (result) => {
      if (result.error) {
        monitor.markComplete();
        if (onError) onError(result.error.message || 'Payment closed or failed.');
        return;
      }
      if (result.paymentDetails && !monitor.isComplete()) {
        monitor.markComplete();
        const verifyPayment = httpsCallable(functions, 'verifyPayment');
        await verifyPayment({
          order_id: orderData.order_id,
          invoice_id: invoice.id || invoice.invoice_id,
          client_id: user.uid,
          amount_paid: amountToPay
        });
        cleanupCashfreeModal();
        if (onSuccess) onSuccess();
      }
    });

  } catch (error) {
    if (monitor) monitor.markComplete();
    if (onError) onError(error.message || "Failed to initialize payment. Please try again.");
  }
};

export const initializeTokenPayment = async (amount, user, onSuccess, onError) => {
  let monitor = null;
  try {
    const createOrder = httpsCallable(functions, 'createOrder');

    let safePhone = (user.phone || '9999999999').replace(/\\D/g, '');
    if (safePhone.startsWith('91') && safePhone.length > 10) safePhone = safePhone.substring(2);
    if (!safePhone || safePhone.length < 10) safePhone = '9999999999';

    const { data: orderData } = await createOrder({
      amount: amount,
      receipt: 'token_payment',
      client_id: user.uid,
      phone: safePhone,
      return_url: `https://thesurveyvault.com/payment-status?order_id={order_id}&type=token`
    });

    monitor = await setupPaymentMonitor({
      order_id: orderData.order_id,
      client_id: user.uid,
      is_token: true
    }, (resultData) => {
      onSuccess({
        paymentId: resultData.payment_id || "payment_verified",
        orderId: orderData.order_id,
        signature: "cashfree_verified"
      });
    });

    const isMobile = Capacitor.isNativePlatform() || window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const cashfree = await getCashfreeInstance(orderData.environment);
    
    const checkoutOptions = {
      paymentSessionId: orderData.payment_session_id,
      redirectTarget: isMobile ? "_self" : "_modal"
    };

    cashfree.checkout(checkoutOptions).then(async (result) => {
      if (result.error) {
        monitor.markComplete();
        if (onError) onError(result.error.message || 'Payment closed or failed.');
        return;
      }
      if (result.paymentDetails && !monitor.isComplete()) {
        monitor.markComplete();
        const verifyPayment = httpsCallable(functions, 'verifyPayment');
        await verifyPayment({
          order_id: orderData.order_id,
          client_id: user.uid,
          is_token: true
        });
        cleanupCashfreeModal();
        onSuccess({
          paymentId: result.paymentDetails.paymentMessage, 
          orderId: orderData.order_id,
          signature: "cashfree_verified" 
        });
      }
    });

  } catch (error) {
    if (monitor) monitor.markComplete();
    if (onError) onError(error.message || "Failed to initialize payment. Please try again.");
  }
};

export const initializeVaultPayment = async (amount, user, onSuccess, onError) => {
  let monitor = null;
  try {
    const createOrder = httpsCallable(functions, 'createOrder');

    let safePhone = (user.phone || '9999999999').replace(/\\D/g, '');
    if (safePhone.startsWith('91') && safePhone.length > 10) safePhone = safePhone.substring(2);
    if (!safePhone || safePhone.length < 10) safePhone = '9999999999';

    const { data: orderData } = await createOrder({
      amount: amount,
      receipt: 'vault_topup',
      client_id: user.uid,
      phone: safePhone,
      return_url: `https://thesurveyvault.com/payment-status?order_id={order_id}&type=vault&amount=${amount}`
    });

    monitor = await setupPaymentMonitor({
      order_id: orderData.order_id,
      amount_paid: amount
    }, () => {
      if (onSuccess) onSuccess();
    }, 'verifyVaultPayment');

    const isMobile = Capacitor.isNativePlatform() || window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const cashfree = await getCashfreeInstance(orderData.environment);
    
    const checkoutOptions = {
      paymentSessionId: orderData.payment_session_id,
      redirectTarget: isMobile ? "_self" : "_modal"
    };

    cashfree.checkout(checkoutOptions).then(async (result) => {
      if (result.error) {
        monitor.markComplete();
        if (onError) onError(result.error.message || 'Payment closed or failed.');
        return;
      }
      if (result.paymentDetails && !monitor.isComplete()) {
        monitor.markComplete();
        const verifyVaultPayment = httpsCallable(functions, 'verifyVaultPayment');
        await verifyVaultPayment({
          order_id: orderData.order_id,
          amount_paid: amount
        });
        cleanupCashfreeModal();
        if (onSuccess) onSuccess();
      }
    });

  } catch (error) {
    if (monitor) monitor.markComplete();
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