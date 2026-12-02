'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { enqueuePaymentNotifications } = require('./paymentProcessors');
const { isTrustedExpertInvoice, roundMoney } = require('./paymentValidation');
const { updateServiceRequests, activateSubscription } = require('./paymentProcessors');

const { HttpsError } = functions.https;

if (!admin.apps.length) {
  admin.initializeApp();
}

async function _handler(data, context, deps = {}) {
  if (!context.auth) {
    throw new HttpsError('unauthenticated', 'User must be logged in.');
  }

  const db = deps.db || admin.firestore();
  const callerSnap = await db.collection('users').doc(context.auth.uid).get();
  if (!callerSnap.exists || callerSnap.data().role !== 'admin') {
    throw new HttpsError('permission-denied', 'Only admins can update invoice status.');
  }

  const payload = data || {};
  const invoiceId = payload.invoice_id;
  const paid = roundMoney(payload.amount_paid);
  const paymentType = payload.payment_type || 'manual';
  const note = payload.note || '';

  if (!invoiceId) {
    throw new HttpsError('invalid-argument', 'invoice_id is required.');
  }
  if (!Number.isFinite(paid) || paid <= 0) {
    throw new HttpsError('invalid-argument', 'A valid positive amount_paid is required.');
  }

  try {
    const result = await db.runTransaction(async (transaction) => {
      const invoiceRef = db.collection('invoices').doc(invoiceId);
      const invoiceDoc = await transaction.get(invoiceRef);
      if (!invoiceDoc.exists) {
        throw new HttpsError('not-found', 'Invoice not found.');
      }

      const inv = invoiceDoc.data();
      const clientId = inv.client_id;
      if (!clientId) {
        throw new HttpsError('failed-precondition', 'Invoice is missing its client.');
      }

      const balanceDue = roundMoney(inv.balance_due || 0);
      if (balanceDue <= 0) {
        throw new HttpsError('failed-precondition', 'This invoice is already fully paid.');
      }
      if (paid > balanceDue) {
        throw new HttpsError(
          'failed-precondition',
          `Amount exceeds the outstanding balance of Rs.${balanceDue}.`
        );
      }

      const updatedAdvancePaid = roundMoney((inv.advance_paid || 0) + paid);
      const newBalanceDue = roundMoney(Math.max(0, roundMoney(inv.total_amount) - updatedAdvancePaid));
      const invoiceFullyPaid = newBalanceDue <= 0;
      const isTokenInvoice = inv.payment_stage === 'token' || inv.invoice_type === 'advance';
      const newInvoiceStatus = invoiceFullyPaid ? 'paid' : 'partial';
      const newClientStatus = (invoiceFullyPaid && !isTokenInvoice) ? 'active' : 'in-progress';

      const invoiceUpdate = {
        advance_paid: updatedAdvancePaid,
        balance_due: newBalanceDue,
        status: newInvoiceStatus,
        payment_mode: 'manual',
        payment_type: paymentType,
        paid_amount: updatedAdvancePaid,
        paid_at: FieldValue.serverTimestamp(),
        settlement_verified: true,
        settlement_source: 'admin_manual',
        settlement_verified_at: FieldValue.serverTimestamp(),
        settlement_verified_by: context.auth.uid,
        updated_at: FieldValue.serverTimestamp(),
      };
      if (invoiceFullyPaid) {
        invoiceUpdate.invoice_type = 'final';
        invoiceUpdate.payment_stage = 'final';
      }
      if (note) invoiceUpdate.admin_note = note;

      transaction.update(invoiceRef, invoiceUpdate);

      const userRef = db.collection('users').doc(clientId);
      const userSnap = await transaction.get(userRef);
      if (userSnap.exists) {
        const userUpdate = {
          status: newClientStatus,
          updated_at: FieldValue.serverTimestamp(),
        };
        if (invoiceFullyPaid && isTrustedExpertInvoice(inv)) {
          userUpdate.expert_access_granted = true;
        }
        transaction.update(userRef, userUpdate);
      }

      return { inv, clientId, invoiceFullyPaid, isTokenInvoice, newInvoiceStatus, newClientStatus };
    });

    if (result.invoiceFullyPaid) {
      if (result.isTokenInvoice) {
        await updateServiceRequests(db, result.inv, { tokenPaid: true });
      } else {
        await updateServiceRequests(db, result.inv, { fileAccess: true, complete: true });
        await activateSubscription(db, result.inv);
      }
    }

    let notifTitle = 'Payment Confirmed';
    let notifMsg = `Payment of Rs.${paid} confirmed.`;
    if (result.invoiceFullyPaid && !result.isTokenInvoice) {
      notifTitle = 'Payment Confirmed - Account Active';
      notifMsg = 'Full payment confirmed. Your account is now active and survey documents are accessible.';
    } else {
      notifTitle = 'Advance Payment Confirmed';
      notifMsg = `Payment of Rs.${paid} confirmed. Your request is in progress.`;
    }

    await enqueuePaymentNotifications(db, {
      idempotencyBase: `manual-payment:${invoiceId}:${paid}`,
      clientId: result.clientId,
      clientTitle: notifTitle,
      clientMessage: notifMsg,
      type: 'payment_received',
      link: '/client/invoice',
      adminTitle: 'Manual Payment Confirmed',
      adminMessage: `Admin confirmed Rs.${paid} for Invoice ${invoiceId}.`,
    }, deps);

    await db.collection('activity_logs').add({
      user_id: result.clientId,
      action: 'payment_manual_override',
      metadata: {
        invoice_id: invoiceId,
        amount_paid: paid,
        payment_type: paymentType,
        new_status: result.newClientStatus,
        admin_uid: context.auth.uid,
        note,
      },
      created_at: FieldValue.serverTimestamp(),
    });

    return {
      success: true,
      newInvoiceStatus: result.newInvoiceStatus,
      newClientStatus: result.newClientStatus,
      advance_paid: roundMoney(result.inv.advance_paid || 0) + paid,
      balance_due: roundMoney(Math.max(0, roundMoney(result.inv.total_amount) - roundMoney(result.inv.advance_paid || 0) - paid)),
    };
  } catch (error) {
    console.error('updateInvoiceStatus error:', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', error.message || 'Update failed.');
  }
}

exports.updateInvoiceStatus = (data, context) => _handler(data, context);
exports._handler = _handler;
