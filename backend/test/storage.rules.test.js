'use strict';

const { test, before, after } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const { doc, setDoc } = require('firebase/firestore');

let testEnv;

const CLIENT_ID = 'client1';
const CLIENT_PHONE = '5555555555';
const OTHER_CLIENT_ID = 'client2';
const OTHER_CLIENT_PHONE = '5555555565';
const ADMIN_ID = 'admin1';
const SUBADMIN_ID = 'subadmin1';
const SUBADMIN_PHONE = '5555555562';
const UNASSIGNED_SUBADMIN_ID = 'subadmin2';
const UNASSIGNED_SUBADMIN_PHONE = '5555555563';
const REQUEST_ID = 'request1';
const SUBSCRIPTION_ID = 'subscription1';

function clientContext(uid = CLIENT_ID, phone = CLIENT_PHONE) {
  return testEnv.authenticatedContext(uid, { email: `91${phone}@bls.surveyvault.app` });
}

function staffContext(uid, phone) {
  return testEnv.authenticatedContext(uid, { email: `91${phone}@bls.surveyvault.app` });
}

before(async () => {
  const firestoreRules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.join(__dirname, '..', 'storage.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-surveyvault-rules',
    firestore: {
      rules: firestoreRules,
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: storageRules,
      host: '127.0.0.1',
      port: 9199,
    },
  });

  await testEnv.clearStorage();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', ADMIN_ID), { role: 'admin', status: 'active' });
    await setDoc(doc(db, 'users', SUBADMIN_ID), {
      role: 'subadmin',
      status: 'active',
      phone: SUBADMIN_PHONE,
    });
    await setDoc(doc(db, 'users', UNASSIGNED_SUBADMIN_ID), {
      role: 'subadmin',
      status: 'active',
      phone: UNASSIGNED_SUBADMIN_PHONE,
    });
    await setDoc(doc(db, 'users', CLIENT_ID), {
      role: 'client',
      status: 'active',
      phone: CLIENT_PHONE,
      assigned_subadmins: [SUBADMIN_ID, `phone_${SUBADMIN_PHONE}`],
    });
    await setDoc(doc(db, 'users', OTHER_CLIENT_ID), {
      role: 'client',
      status: 'active',
      phone: OTHER_CLIENT_PHONE,
    });
    await setDoc(doc(db, 'service_requests', REQUEST_ID), {
      client_id: CLIENT_ID,
      status: 'in_progress',
    });
    await setDoc(doc(db, 'subscriptions', SUBSCRIPTION_ID), {
      client_id: CLIENT_ID,
      status: 'active',
    });

    const storage = context.storage();
    await storage.ref(`clients/${CLIENT_ID}/admin.pdf`).put(new Uint8Array([1]), {
      customMetadata: {
        uploaded_by: 'admin',
        uploaded_by_uid: ADMIN_ID,
        client_id: CLIENT_ID,
      },
    });
    await storage.ref(`service_requests/${CLIENT_ID}/staff.pdf`).put(new Uint8Array([1]), {
      customMetadata: {
        uploaded_by: 'subadmin',
        uploaded_by_uid: SUBADMIN_ID,
        client_id: CLIENT_ID,
      },
    });
  });
});

after(async () => {
  await testEnv?.cleanup();
});

test('client can upload, read and delete an object they own', async () => {
  const storage = clientContext().storage();
  const objectRef = storage.ref(`clients/${CLIENT_ID}/client-owned.pdf`);
  const metadata = {
    customMetadata: {
      uploaded_by: 'client',
      uploaded_by_uid: CLIENT_ID,
      client_id: CLIENT_ID,
    },
  };

  await assertSucceeds(objectRef.put(new Uint8Array([1, 2, 3]), metadata));
  await assertSucceeds(objectRef.getDownloadURL());
  await assertSucceeds(objectRef.delete());
});

test('client cannot delete a staff-owned object in their own folder', async () => {
  const storage = clientContext().storage();
  const objectRef = storage.ref(`clients/${CLIENT_ID}/admin.pdf`);

  await assertSucceeds(objectRef.getDownloadURL());
  await assertFails(objectRef.delete());
});

test('client cannot delete a subadmin-owned service request object', async () => {
  const storage = clientContext().storage();
  const objectRef = storage.ref(`service_requests/${CLIENT_ID}/staff.pdf`);

  await assertFails(objectRef.delete());
});

test('client cannot upload an object without ownership metadata', async () => {
  const storage = clientContext().storage();
  const objectRef = storage.ref(`clients/${CLIENT_ID}/unowned.pdf`);

  await assertFails(objectRef.put(new Uint8Array([1]), { contentType: 'application/pdf' }));
});

test('another client cannot read a client folder', async () => {
  const storage = clientContext(OTHER_CLIENT_ID, OTHER_CLIENT_PHONE).storage();
  const objectRef = storage.ref(`clients/${CLIENT_ID}/admin.pdf`);

  await assertFails(objectRef.getDownloadURL());
});

test('assigned subadmin can access internal chat files and unassigned subadmin cannot', async () => {
  const assignedStorage = staffContext(SUBADMIN_ID, SUBADMIN_PHONE).storage();
  const unassignedStorage = staffContext(UNASSIGNED_SUBADMIN_ID, UNASSIGNED_SUBADMIN_PHONE).storage();
  const objectRef = assignedStorage.ref(`internal_chats/${REQUEST_ID}/assigned.txt`);

  await assertSucceeds(objectRef.put(new Uint8Array([1])));
  await assertSucceeds(objectRef.getDownloadURL());
  await assertFails(unassignedStorage.ref(`internal_chats/${REQUEST_ID}/assigned.txt`).getDownloadURL());
});

test('subscription chat files are limited to subscription participants', async () => {
  const clientStorage = clientContext().storage();
  const otherClientStorage = clientContext(OTHER_CLIENT_ID, OTHER_CLIENT_PHONE).storage();
  const objectRef = clientStorage.ref(`subscription_chats/${SUBSCRIPTION_ID}/client.txt`);

  await assertSucceeds(objectRef.put(new Uint8Array([1])));
  await assertSucceeds(objectRef.getDownloadURL());
  await assertFails(otherClientStorage.ref(`subscription_chats/${SUBSCRIPTION_ID}/client.txt`).getDownloadURL());
});
