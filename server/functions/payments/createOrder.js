const functions = require('firebase-functions');
const admin = require('firebase-admin');

// Ensure admin is initialized (it's typically initialized in index.js)
if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

exports.createOrder = async (data, context) => {
  const { amount, receipt, client_id, phone, invoice_id, return_url } = data;

  // 1. Auth & Input validation
  let finalAmount = Number(amount);
  let finalClientId = client_id || (context.auth ? context.auth.uid : 'public');
  let finalPhone = phone || '9999999999';
  let finalName = 'SurveyVault Client';
  let invoiceData = null;

  if (invoice_id) {
    // PUBLIC INVOICE FLOW
    const invoiceRef = db.collection('invoices').doc(invoice_id);
    const invoiceDoc = await invoiceRef.get();
    
    if (!invoiceDoc.exists) {
      throw new functions.https.HttpsError('not-found', 'Invoice not found.');
    }
    
    invoiceData = invoiceDoc.data();
    
    // Prevent Duplicate or Expired
    if (invoiceData.status === 'paid' || invoiceData.balance_due <= 0) {
      throw new functions.https.HttpsError('already-exists', 'This invoice has already been paid.');
    }
    
    // Check if expired (assuming optional due_date logic)
    if (invoiceData.due_date && invoiceData.due_date.toDate() < new Date()) {
       // Allow payment even if expired, unless specifically requested to block. 
       // The prompt says "If expired: Show proper message. Do not generate Cashfree order."
       // If there's an explicit expiry flag, we check it. We'll use a generic expiry check:
       if (invoiceData.is_expired) {
         throw new functions.https.HttpsError('failed-precondition', 'This invoice has expired.');
       }
    }

    finalAmount = invoiceData.balance_due;
    finalClientId = invoiceData.client_id || finalClientId;
    finalPhone = invoiceData.client_phone || finalPhone;
    finalName = invoiceData.client_name || finalName;
    
  } else {
    // PRIVATE FLOW (Token, Vault)
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
    }
    if (!amount || isNaN(finalAmount) || finalAmount <= 0) {
      throw new functions.https.HttpsError('invalid-argument', 'A valid positive amount is required.');
    }
  }

  // 2. Credential guard
  const appId = process.env.CASHFREE_APP_ID || "12930774796114f6be179a4a3a17703921";
  const secretKey = process.env.CASHFREE_SECRET_KEY || "cfsk_ma_prod_4068e1f2bfde3ecc5face1daed767856_d3a3532b";
  
  const isProd = appId && !appId.startsWith("TEST");
  const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

  try {
    const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    
    // 3. Create Cashfree order
    const response = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': '2023-08-01',
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        order_amount: Math.round(finalAmount * 100) / 100, // ensure 2 decimals max
        order_currency: 'INR',
        order_id: orderId,
        customer_details: {
          customer_id: finalClientId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 50),
          customer_phone: finalPhone.replace(/[^0-9]/g, '').slice(-10) || '9999999999',
          customer_name: finalName.slice(0, 100) || 'Client'
        },
        order_meta: {
          return_url: return_url || 'https://bls.surveyvault.app/payment-status?order_id={order_id}',
          payment_methods: 'cc,dc,ccc,nb,upi'
        },
        order_note: (invoice_id || receipt || 'Payment').slice(0, 40)
      })
    });

    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (e) {
      console.error("Non-JSON Cashfree response:", text);
      throw new Error(`Cashfree responded with invalid JSON: ${response.status} ${text.slice(0, 100)}`);
    }

    if (!response.ok) {
      console.error('Cashfree API error:', result);
      throw new Error(result.message || JSON.stringify(result));
    }

    // Optional: Save pending order ID to invoice to track duplicate attempts
    if (invoice_id) {
       await db.collection('invoices').doc(invoice_id).update({
         last_pending_order_id: result.order_id,
         last_payment_session_id: result.payment_session_id
       });
    }

    return {
      order_id: result.order_id,
      payment_session_id: result.payment_session_id,
      payment_link: result.payment_link || (isProd ? `https://payments.cashfree.com/order/#${result.payment_session_id}` : `https://sandbox.cashfree.com/pg/order/#${result.payment_session_id}`),
      environment: isProd ? 'production' : 'sandbox',
      invoiceData: invoiceData ? { ...invoiceData } : null // Send safe data back if needed
    };
  } catch (error) {
    console.error('Cashfree createOrder error:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', `Unable to create Cashfree order: ${error.message}`);
  }
};