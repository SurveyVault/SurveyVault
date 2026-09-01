const admin = require('firebase-admin');
const { notify } = require('./notify');

async function handleReferralReward(clientId, requestId, invoiceData = null) {
  const db = admin.firestore();
  const userRef = db.collection('users').doc(clientId);
  const userDoc = await userRef.get();
  
  if (!userDoc.exists) return;
  const userData = userDoc.data();
  
  const isSubscription = invoiceData && Boolean(invoiceData.subscription_id);
  
  if (userData.referredBy) {
    if (!isSubscription && userData.hasTriggeredReferralReward) return;
    
    // Check if referrer exists (referredBy is their referralCode, which is their phone)
    let referrersSnapshot = await db.collection('users').where('referralCode', '==', userData.referredBy).limit(1).get();
    
    if (referrersSnapshot.empty) {
      referrersSnapshot = await db.collection('users').where('phone', '==', userData.referredBy).limit(1).get();
    }
    
    if (referrersSnapshot.empty) return;
    
    const referrerDoc = referrersSnapshot.docs[0];
    const referrerRef = referrerDoc.ref;
    
    // Get referral settings
    const settingsDoc = await db.collection('settings').doc('referrals').get();
    const settings = settingsDoc.exists ? settingsDoc.data() : null;
    
    let points = 0;
    if (isSubscription) {
      const amountPaid = Number(invoiceData.paid_amount) || Number(invoiceData.total_amount) || 0;
      points = Math.floor(amountPaid * 0.10);
    } else {
      points = settings && settings.pointsPerReferral ? settings.pointsPerReferral : 0;
    }
    
    const expiryMonths = settings && settings.expiryDurationMonths ? settings.expiryDurationMonths : 3;
    
    if (points > 0) {
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + expiryMonths);
      
      const batch = db.batch();
      
      // Update referrer balance
      batch.update(referrerRef, {
        totalPointsBalance: admin.firestore.FieldValue.increment(points)
      });
      
      // Create transaction
      const txRef = db.collection('point_transactions').doc();
      batch.set(txRef, {
        userId: referrerDoc.id,
        type: 'earned',
        amount: points,
        originalAmount: points,
        expiresAt: admin.firestore.Timestamp.fromDate(expiresAt),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        description: isSubscription 
          ? `Referral reward (10%) for ${userData.name || 'user'}'s subscription payment.`
          : `Referral reward for ${userData.name || 'new user'} completing their first service.`
      });
      
      if (!isSubscription) {
        // Update user flag
        batch.update(userRef, {
          hasTriggeredReferralReward: true
        });
      }
      
      // Find existing pending referral or create new
      const existingRefSnap = await db.collection('referrals')
        .where('refereeId', '==', clientId)
        .where('status', '==', 'pending')
        .limit(1)
        .get();
        
      if (!existingRefSnap.empty && !isSubscription) {
        batch.update(existingRefSnap.docs[0].ref, {
          pointsGranted: points,
          status: 'completed',
          completedAt: admin.firestore.FieldValue.serverTimestamp(),
          requestId
        });
      } else {
        const referralRef = db.collection('referrals').doc();
        batch.set(referralRef, {
          referrerId: referrerDoc.id,
          refereeId: clientId,
          pointsGranted: points,
          status: 'completed',
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          completedAt: admin.firestore.FieldValue.serverTimestamp(),
          requestId: requestId || (invoiceData ? invoiceData.invoice_id : null),
          isSubscriptionReward: isSubscription || false
        });
      }
      
      await batch.commit();
      
      // Notify referrer
      await notify(db, {
        userIds: [referrerDoc.id],
        title: 'Referral Reward Earned! 🎉',
        message: `You earned ${points} points because your friend completed a service request.`,
        type: 'referral_reward',
        link: '/client/referrals'
      });
    }
  }
}

module.exports = { handleReferralReward };
