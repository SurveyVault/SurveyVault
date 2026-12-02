const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { resolveGiftCharge } = require('./giftPricing');

async function processRedemption(db, uid, payload = {}, timestamp = () => admin.firestore.FieldValue.serverTimestamp()) {
  const { type, amount, gift } = payload;

  if (!type) {
    throw new Error('INVALID_ARGUMENT:Redemption type is required.');
  }

  return db.runTransaction(async (t) => {
    const userRef = db.collection('users').doc(uid);
    const userDoc = await t.get(userRef);

    if (!userDoc.exists) {
      throw new Error('NOT_FOUND:User not found.');
    }

    const userData = userDoc.data();
    const currentPoints = userData.totalPointsBalance || 0;

    if (type === 'cash') {
      const pts = parseInt(amount);
      if (isNaN(pts) || pts <= 0) throw new Error('INVALID_ARGUMENT:Invalid points amount.');
      if (currentPoints < pts) throw new Error('FAILED_PRECONDITION:Insufficient points.');

      const confSnap = await t.get(db.collection('settings').doc('referrals'));
      const config = confSnap.exists ? confSnap.data() : {};
      const conversionRate = Number(config.conversionRateToCash) || 1;
      const cashValue = pts * conversionRate;

      t.update(userRef, {
        totalPointsBalance: currentPoints - pts,
        vault_balance: (userData.vault_balance || 0) + cashValue,
      });

      const ptTxRef = db.collection('point_transactions').doc();
      t.set(ptTxRef, {
        userId: uid,
        type: 'redeemed',
        amount: pts,
        createdAt: timestamp(),
        description: `Converted ${pts} points to ₹${cashValue} cash`,
      });

      const wtTxRef = db.collection('wallet_transactions').doc();
      t.set(wtTxRef, {
        user_id: uid,
        transaction_type: 'Wallet Credit',
        original_amount: cashValue,
        final_amount: cashValue,
        status: 'success',
        created_at: timestamp(),
        notes: `Converted ${pts} referral points.`,
      });

      return { success: true, message: `Successfully converted ${pts} points to ₹${cashValue}!` };
    }

    if (type === 'gift') {
      if (!gift || !gift.name) throw new Error('INVALID_ARGUMENT:Invalid gift.');

      const confSnap = await t.get(db.collection('settings').doc('referrals'));
      const config = confSnap.exists ? confSnap.data() : {};
      const { pointsRequired: reqPts, name: giftName } = resolveGiftCharge(gift, config.gifts);

      if (currentPoints < reqPts) throw new Error('FAILED_PRECONDITION:Insufficient points.');

      t.update(userRef, {
        totalPointsBalance: currentPoints - reqPts,
      });

      const ptTxRef = db.collection('point_transactions').doc();
      t.set(ptTxRef, {
        userId: uid,
        type: 'redeemed',
        amount: reqPts,
        createdAt: timestamp(),
        description: `Redeemed gift: ${giftName}`,
      });

      const grRef = db.collection('gift_requests').doc();
      t.set(grRef, {
        userId: uid,
        userName: userData.name || 'Unknown',
        userPhone: userData.phone || 'Unknown',
        giftName,
        pointsUsed: reqPts,
        status: 'pending',
        createdAt: timestamp(),
      });

      return { success: true, message: 'Gift request submitted successfully!' };
    }

    throw new Error('INVALID_ARGUMENT:Invalid redemption type.');
  });
}

exports._processRedemption = processRedemption;

exports.redeemPoints = functions.region('asia-south1').https.onRequest(async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: { message: 'Unauthenticated', status: 'UNAUTHENTICATED' } });
    }

    const idToken = authHeader.split('Bearer ')[1];
    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(idToken);
    } catch (authErr) {
      return res.status(401).json({ error: { message: 'Invalid auth token', status: 'UNAUTHENTICATED' } });
    }

    const uid = decodedToken.uid;
    const payload = req.body.data || req.body;
    const db = admin.firestore();
    const result = await processRedemption(db, uid, payload);

    return res.status(200).json({ result });
  } catch (error) {
    console.error('Error redeeming points:', error);
    const [code, msg] = (error.message || '').includes(':')
      ? error.message.split(':')
      : ['INTERNAL', error.message || 'An internal error occurred.'];
    return res.status(500).json({ error: { message: msg, status: code } });
  }
});
