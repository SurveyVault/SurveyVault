'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { buildInvoiceNumber } = require('./invoiceNumber');

const { HttpsError } = functions.https;

if (!admin.apps.length) {
  admin.initializeApp();
}

const DEFAULT_PACKAGES = [
  { id: 'nri_property_management', title: 'NRI Property Management', amount: 5000 },
  { id: 'monthly_land_monitoring', title: 'Monthly Land Monitoring', amount: 2500 },
  { id: 'land_cleaning_maintenance', title: 'Land Cleaning & Maintenance', amount: 3000 },
];

function toPositiveNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function resolvePackage(packages, subscription) {
  const packageId = subscription.package_id || subscription.packageId || '';
  const serviceName = subscription.service_name || subscription.serviceName || '';

  return packages.find((pkg) => pkg.id === packageId) ||
    packages.find((pkg) => pkg.title === serviceName) ||
    null;
}

function findExistingInvoice(db, subscriptionId, clientId) {
  return db.collection('invoices')
    .where('subscription_id', '==', subscriptionId)
    .limit(10)
    .get()
    .then((snap) => snap.docs
      .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
      .find((invoice) => invoice.client_id === clientId && invoice.status !== 'cancelled') || null);
}

exports.createSubscriptionInvoice = async (data, context) => {
  if (!context.auth) {
    throw new HttpsError('unauthenticated', 'User must be logged in.');
  }

  const payload = data || {};
  const subscriptionId = payload.subscription_id;
  if (!subscriptionId || typeof subscriptionId !== 'string' || subscriptionId.includes('/')) {
    throw new HttpsError('invalid-argument', 'A valid subscription_id is required.');
  }

  const db = admin.firestore();
  const subscriptionRef = db.collection('subscriptions').doc(subscriptionId);
  const subscriptionSnap = await subscriptionRef.get();

  if (!subscriptionSnap.exists) {
    throw new HttpsError('not-found', 'Subscription not found.');
  }

  const subscription = subscriptionSnap.data();
  if (subscription.client_id !== context.auth.uid) {
    throw new HttpsError('permission-denied', 'You cannot create an invoice for this subscription.');
  }
  if (subscription.status === 'cancelled') {
    throw new HttpsError('failed-precondition', 'This subscription has been cancelled.');
  }

  const existing = await findExistingInvoice(db, subscriptionId, context.auth.uid);
  if (existing) {
    return {
      invoice_id: existing.id,
      invoice_number: existing.invoice_id || '',
      invoice: existing,
      already_exists: true,
      already_paid: existing.status === 'paid' || Number(existing.balance_due || 0) <= 0,
    };
  }

  const settingsSnap = await db.collection('settings').doc('subscriptions').get();
  const settings = settingsSnap.exists ? settingsSnap.data() : {};
  const packages = Array.isArray(settings.packages) && settings.packages.length > 0
    ? settings.packages
    : DEFAULT_PACKAGES;

  const pkg = resolvePackage(packages, subscription);
  if (!pkg) {
    throw new HttpsError('failed-precondition', 'Subscription package is no longer available.');
  }

  const billingCycle = subscription.billing_cycle === 'yearly' ? 'yearly' : 'monthly';
  const baseAmount = billingCycle === 'yearly'
    ? (toPositiveNumber(pkg.yearly_amount) || toPositiveNumber(pkg.amount) * 12)
    : toPositiveNumber(pkg.amount);

  if (!baseAmount) {
    throw new HttpsError('failed-precondition', 'Subscription package pricing is invalid.');
  }

  const gstPercent = Math.max(0, Number(settings.gst_percent) || 0);
  const halfGst = gstPercent / 2;
  const cgstAmount = Math.round(baseAmount * (halfGst / 100));
  const sgstAmount = Math.round(baseAmount * (halfGst / 100));
  const totalAmount = baseAmount + cgstAmount + sgstAmount;

  const invoiceRef = db.collection('invoices').doc(`sub_initial_${subscriptionId}`);
  const counterRef = db.collection('settings').doc('counters');
  const clientId = context.auth.uid;

  try {
    const result = await db.runTransaction(async (transaction) => {
      const existingDoc = await transaction.get(invoiceRef);
      if (existingDoc.exists) {
        return { ref: invoiceRef, invoice: existingDoc.data(), created: false };
      }

      const freshSubscriptionSnap = await transaction.get(subscriptionRef);
      if (!freshSubscriptionSnap.exists) {
        throw new HttpsError('not-found', 'Subscription not found.');
      }
      const freshSubscription = freshSubscriptionSnap.data();
      if (freshSubscription.client_id !== clientId) {
        throw new HttpsError('permission-denied', 'You cannot create an invoice for this subscription.');
      }

      const counterSnap = await transaction.get(counterRef);
      const { counterKey, count, invoiceNumber } = buildInvoiceNumber(counterSnap);

      const nextBillingDate = freshSubscription.next_billing_date || null;
      const nextBillingText = nextBillingDate && typeof nextBillingDate.toDate === 'function'
        ? nextBillingDate.toDate().toLocaleDateString('en-IN')
        : '';

      const invoice = {
        invoice_id: invoiceNumber,
        client_id: clientId,
        client_name: freshSubscription.client_name || 'Unknown Client',
        client_phone: freshSubscription.client_phone || '',
        client_address: freshSubscription.land_details || '',
        subscription_id: subscriptionId,
        items: [{
          id: Date.now(),
          description: `Subscription Package: ${pkg.title || freshSubscription.service_name || 'Subscription'} (${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'})`,
          hsn: '9983',
          qty: 1,
          rate: baseAmount,
          per: billingCycle === 'yearly' ? 'Year' : 'Month',
        }],
        invoice_type: 'final',
        payment_stage: 'full',
        taxable_amount: baseAmount,
        cgst_percent: halfGst,
        sgst_percent: halfGst,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        round_off: 0,
        total_amount: totalAmount,
        balance_due: totalAmount,
        advance_paid: 0,
        paid_amount: 0,
        payment_status: 'pending',
        status: 'pending',
        notes: `Initial subscription payment for ${pkg.title || freshSubscription.service_name || 'subscription'}${nextBillingText ? `. Next billing will be on ${nextBillingText}.` : '.'}`,
        source: 'subscription',
        created_by: 'backend',
        settlement_verified: false,
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      };

      transaction.set(invoiceRef, invoice);
      transaction.set(counterRef, { [counterKey]: count }, { merge: true });
      transaction.update(subscriptionRef, {
        package_id: pkg.id || freshSubscription.package_id || '',
        amount: baseAmount,
        billing_cycle: billingCycle,
        status: freshSubscription.status === 'active' ? 'active' : 'pending_payment',
        updated_at: FieldValue.serverTimestamp(),
      });

      return { ref: invoiceRef, invoice, created: true };
    });

    return {
      invoice_id: result.ref.id,
      invoice_number: result.invoice.invoice_id || '',
      invoice: { id: result.ref.id, ...result.invoice },
      already_exists: !result.created,
      already_paid: false,
    };
  } catch (error) {
    console.error('createSubscriptionInvoice error:', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', `Unable to create subscription invoice: ${error.message || error}`);
  }
};
