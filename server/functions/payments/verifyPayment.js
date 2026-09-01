const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { notify, notifyAdmins } = require('../utils/notify');

// Ensure admin is initialized
if (!admin.apps.length) {
  admin.initializeApp();
}


exports.verifyPayment = async (data, context) => {
  const db = admin.firestore();
  const {
    order_id,
    invoice_id,
    client_id,
    payment_type,
    amount_paid,
    is_token
  } = data;

  // If public invoice verification, bypass context.auth, but require invoice_id
  if (!context.auth && !invoice_id) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
  }

  const appId = process.env.CASHFREE_APP_ID || "12930774796114f6be179a4a3a17703921";
  const secretKey = process.env.CASHFREE_SECRET_KEY || "cfsk_ma_prod_4068e1f2bfde3ecc5face1daed767856_d3a3532b";
  
  const isProd = appId && !appId.startsWith("TEST");
  const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

  try {
    // 1. Fetch order from Cashfree API to verify status
    const response = await fetch(`${baseUrl}/orders/${order_id}`, {
      method: 'GET',
      headers: {
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': '2023-08-01',
        'Accept': 'application/json'
      }
    });

    const orderData = await response.json();

    if (!response.ok || orderData.order_status !== 'PAID') {
      console.error('Cashfree Verification Failed. Status:', orderData.order_status);
      throw new functions.https.HttpsError('invalid-argument', 'Payment is not marked as PAID in Cashfree.');
    }

    if (is_token) {
      return { success: true };
    }

    // 2. Process invoice and status updates
    const invoiceRef = admin.firestore().collection('invoices').doc(invoice_id);
    const invoiceDoc = await invoiceRef.get();
    if (!invoiceDoc.exists) throw new Error('Invoice not found');
    const inv = invoiceDoc.data();

    // Prevent duplicate processing
    if (inv.status === 'paid' && inv.balance_due === 0) {
       return { success: true, message: 'Already processed' };
    }

    // Amount paid must match the order amount verified from Cashfree
    const paid = Number(orderData.order_amount) || Number(amount_paid) || 0;
    const updatedAdvancePaid = (inv.advance_paid || 0) + paid;
    const newBalanceDue = Math.max(0, inv.total_amount - updatedAdvancePaid);
    
    // Check if this is a token payment invoice (total_amount might be 0)
    const isTokenInvoice = inv.payment_stage === 'token' || inv.invoice_type === 'advance';
    const invoiceFullyPaid = newBalanceDue <= 0;
    const newInvoiceStatus = invoiceFullyPaid ? 'paid' : 'partial';

    // Admin audit trail details
    const paymentAudit = {
       order_id: order_id,
       payment_session_id: inv.last_payment_session_id || 'N/A',
       transaction_id: orderData.cf_payment_id || 'N/A',
       payment_mode: 'cashfree',
       gateway_response: orderData.order_status,
       timestamp: FieldValue.serverTimestamp()
    };

    const finalClientId = client_id || inv.client_id;
    // Client becomes active if the invoice is fully paid
    const newClientStatus = invoiceFullyPaid ? 'active' : 'in-progress';

    const updateData = {
      advance_paid: updatedAdvancePaid,
      balance_due: newBalanceDue,
      status: newInvoiceStatus,
      payment_mode: 'cashfree',
      cashfree_order_id: order_id,
      payment_type: payment_type || (invoiceFullyPaid ? 'full' : 'advance'),
      paid_amount: updatedAdvancePaid,
      last_payment_audit: paymentAudit,
      paid_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp()
    };

    if (invoiceFullyPaid) {
      updateData.invoice_type = 'final';
      updateData.payment_stage = 'final';
    }

    await invoiceRef.update(updateData);

    // Update User
    if (finalClientId && !finalClientId.startsWith('CUSTOM_')) {
      const userRef = admin.firestore().collection('users').doc(finalClientId);
      const isCallExpertsToken = inv.payment_stage === 'token' && inv.items && inv.items[0] && inv.items[0].description.includes('call_experts');
      
      const userUpdateData = { status: newClientStatus };
      if (isCallExpertsToken) {
        userUpdateData.expert_access_granted = true;
      }
      
      await userRef.update(userUpdateData);

      // Grant file access on the request if fully paid (but not for token invoices)
      if (invoiceFullyPaid && inv.request_id && !isTokenInvoice) {
        const reqQuery = await admin.firestore().collection('service_requests').where('request_id', '==', inv.request_id).get();
        if (!reqQuery.empty) {
          const batch = admin.firestore().batch();
          reqQuery.forEach(docSnap => {
            batch.update(docSnap.ref, { file_access_granted: true });
          });
          await batch.commit();
        }
      }

      if (invoiceFullyPaid) {
        const reqIdsToComplete = inv.request_ids ? [...inv.request_ids] : [];
        if (inv.request_id && !reqIdsToComplete.includes(inv.request_id)) reqIdsToComplete.push(inv.request_id);
        
        if (reqIdsToComplete.length > 0) {
          const batch = admin.firestore().batch();
          for (const rid of reqIdsToComplete) {
            batch.update(admin.firestore().collection('service_requests').doc(rid), { status: 'completed' });
          }
          await batch.commit();
        }
      }

      let notifTitle = 'Payment Received';
      let notifMsg = `✅ Payment of ₹${paid.toLocaleString('en-IN')} received.`;

      if (invoiceFullyPaid) {
        notifTitle = 'Payment Received – Account Active';
        notifMsg = '✅ Full payment received! Your account is now ACTIVE and survey documents are accessible.';
      } else {
        notifTitle = 'Advance Payment Received';
        notifMsg = `✅ Advance payment of ₹${paid.toLocaleString('en-IN')} received. Your request is in-progress.`;
      }

      // Notify Client (Push + Email)
      await notify(db, {
        userIds: [finalClientId],
        title: notifTitle,
        message: notifMsg,
        type: 'payment_success',
        link: '/payments',
        sendEmail: true
      });
      
      // Notify Admins
      await notifyAdmins(db, {
        title: 'Payment Received',
        message: `Payment of ₹${paid.toLocaleString('en-IN')} received for Invoice ${invoice_id}.`,
        type: 'payment_success',
        link: '/admin/payments'
      });
    }

    return { success: true, newStatus: newClientStatus, newInvoiceStatus };
  } catch (error) {
    console.error('verifyPayment error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', `Backend error: ${error.message || error}`);
  }
};