import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';

const serviceAccountPath = './vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json';

async function migrate() {
  if (!fs.existsSync(serviceAccountPath)) {
    console.error('Error: Please place your serviceAccountKey.json in the same directory as this script.');
    return;
  }

  const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

  initializeApp({
    credential: cert(serviceAccount)
  });

  const db = getFirestore();
  console.log('--- Starting ID Migration ---');

  // 1. Migrate Users
  const usersRef = db.collection('users');
  const usersSnap = await usersRef.get();
  
  let clientSeq = 0;
  let adminSeq = 0;
  let subadminSeq = 0;

  console.log('Migrating Users...');
  for (const doc of usersSnap.docs) {
    const data = doc.data();
    let newClientId = '';
    
    if (data.role === 'admin') {
      adminSeq++;
      newClientId = `ADM-${String(adminSeq).padStart(3, '0')}`;
    } else if (data.role === 'subadmin') {
      subadminSeq++;
      newClientId = `SUB-${String(subadminSeq).padStart(3, '0')}`;
    } else {
      clientSeq++;
      newClientId = `BLS-${String(clientSeq).padStart(4, '0')}`;
    }

    await doc.ref.update({ client_id: newClientId });
  }
  console.log(`Migrated ${usersSnap.size} users. Max Client: ${clientSeq}, Admin: ${adminSeq}, Subadmin: ${subadminSeq}`);

  // 2. Migrate Requests
  const requestsRef = db.collection('service_requests');
  // Order by created_at ascending to maintain chronological sequence
  const reqSnap = await requestsRef.orderBy('created_at', 'asc').get();
  
  const reqCounters = {};
  const reqIdMap = {}; // old_id -> new_id

  console.log('Migrating Requests...');
  for (const doc of reqSnap.docs) {
    const data = doc.data();
    const oldId = data.request_id || doc.id;
    
    // Get year
    let fullYear = new Date().getFullYear();
    if (data.created_at) {
      fullYear = data.created_at.toDate().getFullYear();
    }
    const shortYear = String(fullYear).slice(-2);
    
    if (!reqCounters[fullYear]) reqCounters[fullYear] = 0;
    reqCounters[fullYear]++;
    
    const newReqId = `REQ-${shortYear}-${String(reqCounters[fullYear]).padStart(3, '0')}`;
    reqIdMap[oldId] = newReqId;
    
    await doc.ref.update({ request_id: newReqId });
  }
  console.log(`Migrated ${reqSnap.size} requests. Counter states:`, reqCounters);

  // 3. Migrate Invoices
  const invoicesRef = db.collection('invoices');
  const invSnap = await invoicesRef.orderBy('created_at', 'asc').get();
  
  const invCounters = {};

  console.log('Migrating Invoices...');
  for (const doc of invSnap.docs) {
    const data = doc.data();
    const oldReqId = data.request_id;
    
    // Get year
    let fullYear = new Date().getFullYear();
    if (data.created_at) {
      fullYear = data.created_at.toDate().getFullYear();
    }
    const shortYear = String(fullYear).slice(-2);
    
    if (!invCounters[fullYear]) invCounters[fullYear] = 0;
    invCounters[fullYear]++;
    
    const newInvId = `INV-${shortYear}-${String(invCounters[fullYear]).padStart(3, '0')}`;
    
    const updateData = { invoice_id: newInvId };
    
    // Update request_id if it's mapped
    if (oldReqId && reqIdMap[oldReqId]) {
      updateData.request_id = reqIdMap[oldReqId];
    }
    
    await doc.ref.update(updateData);
  }
  console.log(`Migrated ${invSnap.size} invoices. Counter states:`, invCounters);

  // 4. Update Files request_ids
  const filesRef = db.collection('files');
  const filesSnap = await filesRef.get();
  
  let filesUpdated = 0;
  for (const doc of filesSnap.docs) {
    const data = doc.data();
    if (data.request_id && reqIdMap[data.request_id]) {
      await doc.ref.update({ request_id: reqIdMap[data.request_id] });
      filesUpdated++;
    }
  }
  console.log(`Migrated ${filesUpdated} files with new request_ids.`);

  // 5. Update Counters in Settings
  console.log('Updating Counter Settings...');
  const countersRef = db.collection('settings').doc('counters');
  
  const updates = {
    client_seq_new: clientSeq,
    admin_seq: adminSeq,
    subadmin_seq: subadminSeq
  };
  
  for (const year in reqCounters) {
    updates[`requestCount_${year}`] = reqCounters[year];
  }
  
  for (const year in invCounters) {
    updates[`invoiceCount_${year}`] = invCounters[year];
  }
  
  await countersRef.set(updates, { merge: true });
  console.log('Counters updated successfully.');

  console.log('--- Migration Complete ---');
}

migrate().catch(console.error);
