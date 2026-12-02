'use strict';

const admin = require('firebase-admin');
const { notify } = require('./notify');
const {
  assertReferralEligible,
  isVerifiedSettlement,
  referralRewardDocId,
  roundMoney,
} = require('../payments/paymentValidation');

const DEFAULT_EXPIRY_MONTHS = 3;
const REFERRAL_PERCENT = 10;

async function findReferrer(db, referredBy) {
  if (!referredBy) return null;

  let snap = await db.collection('users').where('referralCode', '==', referredBy).limit(1).get();
  if (snap.empty) {
    snap = await db.collection('users').where('phone', '==', referredBy).limit(1).get();
  }
  return snap.empty ? null : snap.docs[0];
}

async function findPendingReferral(db, refereeId) {
  const snap = await db.collection('referrals')
    .where('refereeId', '==', refereeId)
    .where('status', '==', 'pending')
    .limit(1)
    .get();
  return snap.empty ? null : snap.docs[0];
}

/**
 * Grants the one-time referral reward for a referee's first verified payment.
 * Safe to call from triggers repeatedly: a deterministic guard document ensures
 * points can only ever be granted once per referee, even under concurrent runs.
 */
async function handleReferralReward(clientId, requestId, invoiceData = null) {
  if (!clientId || !invoiceData || !isVerifiedSettlement(invoiceData)) {
    return { rewarded: false, reason: 'unverified-settlement' };
  }

  const db = admin.firestore();
  const userRef = db.collection('users').doc(clientId);
  const userDoc = await userRef.get();
  if (!userDoc.exists) return { rewarded: false, reason: 'missing-user' };

  const userData = userDoc.data();
  if (!userData.referredBy || userData.hasTriggeredReferralReward) {
    return { rewarded: false, reason: 'not-eligible' };
  }

  const referrerDoc = await findReferrer(db, userData.referredBy);
  if (!referrerDoc) return { rewarded: false, reason: 'missing-referrer' };

  try {
    assertReferralEligible({
      invoice: invoiceData,
      refereeId: clientId,
      referrerId: referrerDoc.id,
    });
  } catch (error) {
    return { rewarded: false, reason: error.message };
  }

  const amountPaid = roundMoney(invoiceData.paid_amount || invoiceData.total_amount || 0);
  const points = Math.max(0, Math.floor(amountPaid * (REFERRAL_PERCENT / 100)));
  if (points <= 0) return { rewarded: false, reason: 'zero-points' };

  const settingsDoc = await db.collection('settings').doc('referrals').get();
  const settings = settingsDoc.exists ? settingsDoc.data() : {};
  const expiryMonths = Number(settings.expiryDurationMonths) > 0
    ? Number(settings.expiryDurationMonths)
    : DEFAULT_EXPIRY_MONTHS;

  const expiresAt = new Date();
  expiresAt.setMonth(expiresAt.getMonth() + expiryMonths);

  const rewardRef = db.collection('referral_rewards').doc(referralRewardDocId(clientId));
  const pointsRef = db.collection('point_transactions').doc(`referral_points_${clientId}`);
  const pendingReferralDoc = await findPendingReferral(db, clientId);
  const referralRef = pendingReferralDoc
    ? pendingReferralDoc.ref
    : db.collection('referrals').doc(`referee_${clientId}`);
  const referrerRef = referrerDoc.ref;

  const granted = await db.runTransaction(async (transaction) => {
    const [rewardSnap, freshUserSnap, freshReferrerSnap, referralSnap] = await Promise.all([
      transaction.get(rewardRef),
      transaction.get(userRef),
      transaction.get(referrerRef),
      transaction.get(referralRef),
    ]);

    if (rewardSnap.exists) return false;
    if (!freshUserSnap.exists || !freshReferrerSnap.exists) return false;

    const freshUser = freshUserSnap.data();
    if (freshUser.hasTriggeredReferralReward) return false;
    if (referrerRef.id === clientId) return false;

    transaction.set(rewardRef, {
      refereeId: clientId,
      referrerId: referrerRef.id,
      invoice_id: invoiceData.invoice_id || '',
      invoice_doc_id: invoiceData.id || '',
      amount_paid: amountPaid,
      points,
      status: 'granted',
      created_at: admin.firestore.FieldValue.serverTimestamp(),
    });

    transaction.update(referrerRef, {
      totalPointsBalance: admin.firestore.FieldValue.increment(points),
    });

    transaction.set(pointsRef, {
      userId: referrerRef.id,
      type: 'earned',
      amount: points,
      originalAmount: points,
      expiresAt: admin.firestore.Timestamp.fromDate(expiresAt),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      description: `Referral reward for ${freshUser.name || 'a referred customer'}'s first verified payment.`,
      refereeId: clientId,
      invoiceId: invoiceData.invoice_id || '',
    });

    transaction.update(userRef, { hasTriggeredReferralReward: true });

    const referralData = {
      referrerId: referrerRef.id,
      refereeId: clientId,
      refereeName: freshUser.name || '',
      pointsGranted: points,
      status: 'completed',
      completedAt: admin.firestore.FieldValue.serverTimestamp(),
      requestId: requestId || null,
      invoiceId: invoiceData.invoice_id || '',
    };

    if (referralSnap.exists) {
      transaction.update(referralRef, {
        ...referralData,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } else {
      transaction.set(referralRef, {
        ...referralData,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    return true;
  });

  if (!granted) return { rewarded: false, reason: 'already-granted' };

  try {
    await notify(db, {
      userIds: [referrerRef.id],
      title: 'Referral Reward Earned',
      message: `You earned ${points} points because your friend made their first verified payment.`,
      type: 'referral_reward',
      link: '/client/referrals',
    });
  } catch (error) {
    console.error('Referral notification error:', error);
  }

  return { rewarded: true, points, referrerId: referrerRef.id };
}

module.exports = { handleReferralReward };
