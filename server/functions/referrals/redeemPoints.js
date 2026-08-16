const functions = require('firebase-functions');
const admin = require('firebase-admin');

/**
 * redeemPoints — Callable function for converting referral points to cash or gifts.
 * 
 * Wrapped as onRequest with manual CORS + auth token verification to avoid
 * GCP IAM blocking preflight OPTIONS requests on Gen1 onCall functions.
 */
exports.redeemPoints = functions.region('asia-south1').https.onRequest(async (req, res) => {
  // Handle CORS preflight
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
    // Verify Firebase Auth token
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
    
    // onCall wraps data in { data: ... }
    const payload = req.body.data || req.body;
    const { type, amount, gift } = payload;
    const db = admin.firestore();

    if (!type) {
      return res.status(400).json({ error: { message: 'Redemption type is required.', status: 'INVALID_ARGUMENT' } });
    }

    const result = await db.runTransaction(async (t) => {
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
        if (!gift || !gift.name) throw new Error('INVALID_ARGUMENT:Invalid gift.');
        const reqPts = parseInt(gift.pointsRequired || 0);
        
        if (currentPoints < reqPts) throw new Error('FAILED_PRECONDITION:Insufficient points.');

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
        throw new Error('INVALID_ARGUMENT:Invalid redemption type.');
      }
    });

    // Return in onCall-compatible format
    return res.status(200).json({ result });

  } catch (error) {
    console.error('Error redeeming points:', error);
    const [code, msg] = (error.message || '').includes(':') 
      ? error.message.split(':') 
      : ['INTERNAL', error.message || 'An internal error occurred.'];
    return res.status(500).json({ error: { message: msg, status: code } });
  }
});
