const functions = require('firebase-functions');
const admin = require('firebase-admin');
const crypto = require('crypto');

// Ensure admin is initialized
if (!admin.apps.length) {
  admin.initializeApp();
}

const { verifyPayment } = require('./verifyPayment');
const { verifyVaultPayment } = require('./verifyVaultPayment');

exports.cashfreeWebhook = functions.region('asia-south1').https.onRequest(async (req, res) => {
  try {
    const rawBody = req.rawBody; // stringified body
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    const secretKey = process.env.CASHFREE_SECRET_KEY || "cfsk_ma_prod_4068e1f2bfde3ecc5face1daed767856_d3a3532b";

    // 1. Verify Signature
    if (signature && timestamp) {
      const generatedSignature = crypto
        .createHmac('sha256', secretKey)
        .update(timestamp + rawBody.toString())
        .digest('base64');
      
      if (generatedSignature !== signature) {
        console.error('Webhook signature mismatch', { expected: generatedSignature, received: signature });
        return res.status(401).send('Invalid signature');
      }
    }

    const payload = req.body;
    
    // We only care about SUCCESS payments for now
    if (payload.type === 'PAYMENT_SUCCESS_WEBHOOK') {
      const orderData = payload.data.order;
      const orderId = orderData.order_id;
      
      // Fetch full order details securely from Cashfree API
      const appId = process.env.CASHFREE_APP_ID || "12930774796114f6be179a4a3a17703921";
      const isProd = appId && !appId.startsWith("TEST");
      const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
      const response = await fetch(`${baseUrl}/orders/${orderId}`, {
        method: 'GET',
        headers: {
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01',
          'Accept': 'application/json'
        }
      });
      
      const fullOrder = await response.json();
      if (!response.ok || fullOrder.order_status !== 'PAID') {
        return res.status(400).send('Order not PAID in Cashfree');
      }

      const orderNote = fullOrder.order_note || '';
      const amountPaid = fullOrder.order_amount;
      const customerId = fullOrder.customer_details?.customer_id;
      
      console.log(`Processing Webhook for Order: ${orderId}, Note: ${orderNote}`);

      // We need a dummy context to bypass authentication checks in our internal functions
      const dummyContext = {
        auth: { uid: customerId }
      };

      if (orderNote === 'vault_topup') {
        // Vault top-up
        await verifyVaultPayment({
          order_id: orderId,
          amount_paid: amountPaid
        }, dummyContext);
      } else {
        // Invoice / Token payment (since Token payments now create an invoice)
        // Check if invoice exists
        const invoiceId = orderNote.slice(0, 40); // createOrder truncates to 40 chars
        const invoiceDoc = await admin.firestore().collection('invoices').doc(invoiceId).get();
        
        if (invoiceDoc.exists) {
           await verifyPayment({
             order_id: orderId,
             invoice_id: invoiceId,
             client_id: customerId,
             amount_paid: amountPaid
           }, dummyContext);

           // If it's a token payment (pending service request), we must update the service request status too
           const invData = invoiceDoc.data();
           if (invData.request_id && invData.payment_status === 'pending') {
              const srQuery = await admin.firestore().collection('service_requests').where('request_id', '==', invData.request_id).get();
              if (!srQuery.empty) {
                 const reqDoc = srQuery.docs[0];
                 await reqDoc.ref.update({ status: 'pending' }); // Move from pending_payment to pending
                 
                 // If this was an expert consultation booking, grant access
                 if (reqDoc.data().service_type === 'call_experts' || reqDoc.data().serviceType === 'call_experts') {
                     await admin.firestore().collection('users').doc(customerId).update({ expert_access_granted: true });
                 }
              }
           }
        } else {
          console.log(`Webhook: Order Note ${orderNote} did not match an invoice.`);
        }
      }
    }

    res.status(200).send('OK');
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).send('Internal Server Error');
  }
});
