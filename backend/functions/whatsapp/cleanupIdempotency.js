const functions = require('firebase-functions');
const admin = require('firebase-admin');

// Dedup window is 5 minutes; delete records older than 6 hours to give a
// generous buffer while keeping the collection from growing indefinitely.
const TTL_MS = 6 * 60 * 60 * 1000;
// Firestore batch limit
const BATCH_SIZE = 500;

async function cleanupHandler(db) {
  db = db || admin.firestore();
  const cutoff = admin.firestore.Timestamp.fromDate(new Date(Date.now() - TTL_MS));

  const snapshot = await db
    .collection('whatsapp_idempotency')
    .where('createdAt', '<', cutoff)
    .limit(BATCH_SIZE)
    .get();

  if (snapshot.empty) {
    console.log('[WA Cleanup] No expired idempotency records found.');
    return null;
  }

  const batch = db.batch();
  snapshot.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();

  console.log(`[WA Cleanup] Deleted ${snapshot.size} expired idempotency records.`);
  return null;
}

exports.cleanupWhatsappIdempotency = functions
  .region('asia-south1')
  .pubsub
  .schedule('every 24 hours')
  .onRun(cleanupHandler);

// Named export for unit tests
exports._cleanupHandler = cleanupHandler;
