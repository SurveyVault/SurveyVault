const functions = require('firebase-functions');
const admin = require('firebase-admin');

exports.expirePoints = functions.region('asia-south1').pubsub.schedule('every 24 hours').onRun(async (context) => {
  const db = admin.firestore();
  const now = admin.firestore.Timestamp.now();

  try {
    // Find earned transactions that have passed their expiry date and haven't been marked as expired yet
    const snapshot = await db.collection('point_transactions')
      .where('type', '==', 'earned')
      .where('expiresAt', '<', now)
      .get();

    if (snapshot.empty) {
      console.log('No points to expire today.');
      return null;
    }

    // Filter in memory for those not already marked expired
    const toExpire = snapshot.docs.filter(doc => doc.data().status !== 'expired');
    
    if (toExpire.length === 0) return null;

    console.log(`Processing ${toExpire.length} point transactions for expiry.`);

    // Group by user to batch balance deductions
    const userMap = {};
    toExpire.forEach(doc => {
      const data = doc.data();
      const userId = data.userId;
      if (!userMap[userId]) {
        userMap[userId] = { txDocs: [], totalToDeduct: 0 };
      }
      userMap[userId].txDocs.push(doc);
      // If we added a remainingAmount logic later, we'd use it here, but for now we just use the original amount
      // or amount depending on what's available
      userMap[userId].totalToDeduct += (data.amount || 0);
    });

    for (const [userId, { txDocs, totalToDeduct }] of Object.entries(userMap)) {
      await db.runTransaction(async (t) => {
        const userRef = db.collection('users').doc(userId);
        const userDoc = await t.get(userRef);
        
        if (!userDoc.exists) return;
        
        const currentBalance = userDoc.data().totalPointsBalance || 0;
        
        if (currentBalance > 0) {
          // Calculate actual deduction (can't go below 0)
          const actualDeduction = Math.min(currentBalance, totalToDeduct);
          
          t.update(userRef, {
            totalPointsBalance: currentBalance - actualDeduction
          });

          // Record the expiration as a new transaction for the ledger
          const expireTxRef = db.collection('point_transactions').doc();
          t.set(expireTxRef, {
            userId: userId,
            type: 'expired',
            amount: actualDeduction,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            description: `Points expired automatically after validity period`
          });
        }

        // Mark the original transactions as expired so we don't process them again
        for (const txDoc of txDocs) {
          t.update(txDoc.ref, {
            status: 'expired'
          });
        }
      });
    }

    console.log('Points expiry completed successfully.');
  } catch (error) {
    console.error('Error expiring points:', error);
  }
  
  return null;
});
