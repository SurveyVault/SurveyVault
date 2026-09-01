const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify } = require('../utils/notify');


/**
 * updateInvoiceStatus – Callable Cloud Function
 * Allows admin to manually update invoice payment status
 * (e.g., offline / cash payments).
 *
 * Payload:
 *   invoice_id    {string}
 *   client_id     {string}
 *   payment_type  {'advance'|'final'|'manual'}
 *   amount_paid   {number}
 *   note          {string} optional
 */
exports.updateInvoiceStatus = async (data, context) => {
  // Auth guard: only admins
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
  }

  const callerRef = admin.firestore().collection('users').doc(context.auth.uid);
  const callerSnap = await callerRef.get();
  if (!callerSnap.exists || callerSnap.data().role !== 'admin') {
    throw new functions.https.HttpsError('permission-denied', 'Only admins can update invoice status.');
  }

  const { invoice_id, client_id, payment_type, amount_paid, note } = data;

  if (!invoice_id || !client_id) {
    throw new functions.https.HttpsError('invalid-argument', 'invoice_id and client_id are required.');
  }

  const paid = Number(amount_paid) || 0;

  try {
    const invoiceRef = admin.firestore().collection('invoices').doc(invoice_id);
    const invoiceDoc = await invoiceRef.get();

    if (!invoiceDoc.exists) {
      throw new functions.https.HttpsError('not-found', 'Invoice not found.');
    }

    const inv = invoiceDoc.data();
    const updatedAdvancePaid = (inv.advance_paid || 0) + paid;
    const newBalanceDue = Math.max(0, inv.total_amount - updatedAdvancePaid);
    
    // Check if this is a token payment invoice (total_amount might be 0)
    const isTokenInvoice = inv.payment_stage === 'token' || inv.invoice_type === 'advance';
    const invoiceFullyPaid = newBalanceDue <= 0;
    const newInvoiceStatus = invoiceFullyPaid ? 'paid' : (updatedAdvancePaid > 0 ? 'partial' : 'pending');

    // Client status: advance payment → in-progress, full payment → active
    // Client becomes active ONLY if the invoice is fully paid AND it's not a token/advance invoice
    const newClientStatus = (invoiceFullyPaid && !isTokenInvoice) ? 'active' : 'in-progress';

    const invoiceUpdate = {
      advance_paid: updatedAdvancePaid,
      balance_due: newBalanceDue,
      status: newInvoiceStatus,
      payment_mode: 'manual',
      payment_type: payment_type || 'manual',
      paid_amount: updatedAdvancePaid,
      updated_at: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (invoiceFullyPaid) {
      invoiceUpdate.invoice_type = 'final';
      invoiceUpdate.payment_stage = 'final';
    }

    if (note) invoiceUpdate.admin_note = note;

    await invoiceRef.update(invoiceUpdate);

    // Update client status
    await admin.firestore().collection('users').doc(client_id).update({
      status: newClientStatus,
      updated_at: admin.firestore.FieldValue.serverTimestamp(),
    });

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

    // Create notification for client
    let notifTitle = 'Payment Confirmed';
    let notifMsg = `✅ Payment of ₹${paid.toLocaleString('en-IN')} confirmed.`;

    if (invoiceFullyPaid && !isTokenInvoice) {
      notifTitle = 'Payment Confirmed – Account Active';
      notifMsg = '✅ Full payment confirmed! Your account is now ACTIVE and survey documents are accessible.';
    } else {
      notifTitle = 'Advance Payment Confirmed';
      notifMsg = `✅ Payment of ₹${paid.toLocaleString('en-IN')} confirmed. Your request is in-progress.`;
    }

    const db = admin.firestore();
    await notify(db, {
      userIds: [client_id],
      title: notifTitle,
      message: notifMsg,
      type: 'payment_received',
      link: '/payments',
      sendEmail: true
    });

    // Activity log
    await admin.firestore().collection('activity_logs').add({
      user_id: client_id,
      action: 'payment_manual_override',
      metadata: {
        invoice_id,
        amount_paid: paid,
        payment_type: payment_type || 'manual',
        new_status: newClientStatus,
        admin_uid: context.auth.uid,
        note: note || '',
      },
      created_at: admin.firestore.FieldValue.serverTimestamp(),
    });

    return {
      success: true,
      newInvoiceStatus,
      newClientStatus,
      advance_paid: updatedAdvancePaid,
      balance_due: newBalanceDue,
    };
  } catch (error) {
    console.error('updateInvoiceStatus error:', error);
    throw new functions.https.HttpsError('internal', error.message || 'Update failed.');
  }
};
