const functions = require('firebase-functions');
const admin = require('firebase-admin');

exports.redeemPoints = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
  }

  const { type, amount, gift } = data;
  const uid = context.auth.uid;
  const db = admin.firestore();

  if (!type) {
    throw new functions.https.HttpsError('invalid-argument', 'Redemption type is required.');
  }

  try {
    return await db.runTransaction(async (t) => {
      const userRef = db.collection('users').doc(uid);
      const userDoc = await t.get(userRef);
      
      if (!userDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'User not found.');
      }
      
      const userData = userDoc.data();
      const currentPoints = userData.totalPointsBalance || 0;
      
      if (type === 'cash') {
        const pts = parseInt(amount);
        if (isNaN(pts) || pts <= 0) throw new functions.https.HttpsError('invalid-argument', 'Invalid points amount.');
        if (currentPoints < pts) throw new functions.https.HttpsError('failed-precondition', 'Insufficient points.');

        const confSnap = await t.get(db.collection('settings').doc('referrals'));
        const config = confSnap.exists ? confSnap.data() : {};
        const conversionRate = config.conversionRateToCash || 1;
        const cashValue = pts * conversionRate;

        // Deduct points, add wallet balance
        t.update(userRef, {
          totalPointsBalance: currentPoints - pts,
          vault_balance: (userData.vault_balance || 0) + cashValue
        });

        // Record point transaction
        const ptTxRef = db.collection('point_transactions').doc();
        t.set(ptTxRef, {
          userId: uid,
          type: 'redeemed',
          amount: pts,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          description: `Converted ${pts} points to ₹${cashValue} cash`
        });

        // Record wallet transaction
        const wtTxRef = db.collection('wallet_transactions').doc();
        t.set(wtTxRef, {
          user_id: uid,
          transaction_type: 'Wallet Credit',
          original_amount: cashValue,
          final_amount: cashValue,
          status: 'success',
          created_at: admin.firestore.FieldValue.serverTimestamp(),
          notes: `Converted ${pts} referral points.`
        });

        return { success: true, message: `Successfully converted ${pts} points to ₹${cashValue}!` };

      } else if (type === 'gift') {
        if (!gift || !gift.name) throw new functions.https.HttpsError('invalid-argument', 'Invalid gift.');
        const reqPts = parseInt(gift.pointsRequired || 0);
        
        if (currentPoints < reqPts) throw new functions.https.HttpsError('failed-precondition', 'Insufficient points.');

        // Deduct points
        t.update(userRef, {
          totalPointsBalance: currentPoints - reqPts
        });

        const ptTxRef = db.collection('point_transactions').doc();
        t.set(ptTxRef, {
          userId: uid,
          type: 'redeemed',
          amount: reqPts,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          description: `Redeemed gift: ${gift.name}`
        });

        const grRef = db.collection('gift_requests').doc();
        t.set(grRef, {
          userId: uid,
          userName: userData.name || 'Unknown',
          userPhone: userData.phone || 'Unknown',
          giftName: gift.name,
          pointsUsed: reqPts,
          status: 'pending',
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        return { success: true, message: 'Gift request submitted successfully!' };
      } else {
        throw new functions.https.HttpsError('invalid-argument', 'Invalid redemption type.');
      }
    });
  } catch (error) {
    console.error('Error redeeming points:', error);
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', 'An internal error occurred.');
  }
};
