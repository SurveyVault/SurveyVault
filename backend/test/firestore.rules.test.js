'use strict';
const { test, before, after } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField } = require('firebase/firestore');

let testEnv;

const CLIENT_ID = 'client1';
const CLIENT_PHONE = '5555555555';
const CLIENT_EMAIL = `91${CLIENT_PHONE}@bls.surveyvault.app`;
const ADMIN_ID = 'admin1';
const SUBADMIN_ID = 'subadmin1';
const SUBADMIN_PHONE = '5555555562';
const SUBADMIN_EMAIL = `91${SUBADMIN_PHONE}@bls.surveyvault.app`;
const OTHER_CLIENT_ID = 'client2';
const OTHER_CLIENT_PHONE = '5555555565';
const OTHER_CLIENT_EMAIL = `91${OTHER_CLIENT_PHONE}@bls.surveyvault.app`;

const PUBLIC_SETTING_IDS = [
  'subscriptions',
  'service_request_form',
  'service_categories',
  'payment',
  'request_statuses',
  'referrals',
  'globalUpdates',
];

before(async () => {
  const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-surveyvault-rules',
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', ADMIN_ID), {
      name: 'Admin',
      role: 'admin',
      status: 'active',
    });
    await setDoc(doc(db, 'users', CLIENT_ID), {
      name: 'Client',
      phone: CLIENT_PHONE,
      role: 'client',
      status: 'pending',
      vault_balance: 0,
      wallet_balance: 0,
      pin_hash: 'legacy-client-hash',
      whatsapp_consent: false,
      whatsapp_opted_out: false,
      assigned_subadmins: [SUBADMIN_ID, 'phone_' + SUBADMIN_PHONE],
    });
    await setDoc(doc(db, 'users', SUBADMIN_ID), {
      name: 'Sub Admin',
      phone: SUBADMIN_PHONE,
      role: 'subadmin',
      status: 'active',
    });
    await setDoc(doc(db, 'users', 'subadmin2'), {
      name: 'Unassigned Sub Admin',
      phone: '5555555572',
      role: 'subadmin',
      status: 'active',
    });
    await setDoc(doc(db, 'users', 'scoped-client'), {
      name: 'Scoped Client',
      phone: '5555555570',
      role: 'client',
      status: 'active',
      assigned_subadmins: [SUBADMIN_ID],
    });
    await setDoc(doc(db, 'users', OTHER_CLIENT_ID), {
      name: 'Other Client',
      phone: OTHER_CLIENT_PHONE,
      role: 'client',
      status: 'active',
      vault_balance: 0,
      wallet_balance: 0,
      totalPointsBalance: 0,
    });
    // Admin-created profile whose owner may claim a referral once.
    await setDoc(doc(db, 'users', 'claim-uid'), {
      name: 'Claim Client',
      phone: '5555555563',
      role: 'client',
      status: 'active',
      created_by: 'admin',
      referredBy: '',
      hasTriggeredReferralReward: false,
    });
    await setDoc(doc(db, 'users', 'claim-self-uid'), {
      name: 'Claim Self',
      phone: '5555555564',
      role: 'client',
      status: 'active',
      created_by: 'admin',
      referredBy: '',
    });
    // Profiles used for auth_users self-write tests.
    await setDoc(doc(db, 'users', 'auth-new-uid'), {
      name: 'Auth New',
      phone: '5555555566',
      role: 'client',
      status: 'pending',
    });
    await setDoc(doc(db, 'users', 'auth-bad-uid'), {
      name: 'Auth Bad',
      phone: '5555555567',
      role: 'client',
      status: 'pending',
    });
    // Owner-only credential documents.
    await setDoc(doc(db, 'users', CLIENT_ID, 'private', 'credentials'), {
      pin_hash: 'secret-client-hash',
    });
    await setDoc(doc(db, 'users', OTHER_CLIENT_ID, 'private', 'credentials'), {
      pin_hash: 'secret-other-hash',
    });
    await setDoc(doc(db, 'settings', 'whatsapp'), {
      mockMode: true,
      accountBlockedTemplateId: 'tpl1',
    });
    await setDoc(doc(db, 'settings', 'email_settings'), { enabled: true });
    await setDoc(doc(db, 'settings', 'email_quota_warning'), { enabled: true });
    await setDoc(doc(db, 'settings', 'wa_birthday'), { enabled: true });
    await setDoc(doc(db, 'settings', 'admin_schedule'), {
      events: [{ title: 'Private admin review', date: '2026-11-20' }],
    });
    await setDoc(doc(db, 'settings', 'contact_roles'), { roles: ['Site Engineer'] });
    await setDoc(doc(db, 'settings', 'wallet'), { discount_percentage: 5 });
    for (const settingId of PUBLIC_SETTING_IDS) {
      await setDoc(doc(db, 'settings', settingId), { enabled: true });
    }
    await setDoc(doc(db, 'settings', 'counters'), {
      invoiceCount_2026: 1,
      requestCount_2026: 1,
    });
    await setDoc(doc(db, 'service_requests', 'request1'), {
      request_id: 'REQ-26-001',
      client_id: CLIENT_ID,
      clientId: CLIENT_ID,
      client_name: 'Client',
      clientName: 'Client',
      phone: CLIENT_PHONE,
      service_type: 'Land Survey',
      message: 'Initial message',
      status: 'pending',
      token_paid: false,
      file_access_granted: false,
      assigned_subadmin_id: '',
      created_at: new Date(),
    });
    await setDoc(doc(db, 'notifications', 'notification1'), {
      userId: CLIENT_ID,
      title: 'Existing notification',
      message: 'Existing message',
      type: 'general',
      read: false,
      createdAt: new Date(),
    });
    await setDoc(doc(db, 'notifications', 'subadmin-notification'), {
      userId: SUBADMIN_ID,
      createdBy: SUBADMIN_ID,
      title: 'Subadmin notification',
      message: 'Created by this subadmin',
      type: 'general',
      read: false,
      createdAt: new Date(),
    });
    await setDoc(doc(db, 'notifications', 'user-id-notification'), {
      user_id: CLIENT_ID,
      title: 'Snake case recipient',
      message: 'Body',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'staff-recipient-notification'), {
      userId: ADMIN_ID,
      createdBy: SUBADMIN_ID,
      title: 'Staff recipient',
      message: 'Body',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'scoped-notification'), {
      userId: 'scoped-client',
      createdBy: SUBADMIN_ID,
      title: 'Scoped notification',
      message: 'Body',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'unassigned-recipient-notification'), {
      userId: OTHER_CLIENT_ID,
      createdBy: SUBADMIN_ID,
      title: 'Unassigned recipient',
      message: 'Body',
      read: false,
    });
    await setDoc(doc(db, 'service_requests', 'request-scoped'), {
      client_id: CLIENT_ID,
      clientId: CLIENT_ID,
      status: 'pending',
      assigned_subadmin_id: '',
      admin_notes: '',
      expected_completion_date: '',
    });
    await setDoc(doc(db, 'service_requests', 'request-other'), {
      client_id: OTHER_CLIENT_ID,
      clientId: OTHER_CLIENT_ID,
      status: 'pending',
      assigned_subadmin_id: '',
    });
    await setDoc(doc(db, 'service_requests', 'request-stale-assignment'), {
      client_id: OTHER_CLIENT_ID,
      clientId: OTHER_CLIENT_ID,
      status: 'pending',
      assigned_subadmin_id: SUBADMIN_ID,
    });
    await setDoc(doc(db, 'files', 'owned-file'), {
      client_id: CLIENT_ID,
      uploaded_by: 'client',
      uploadedBy: 'client',
      uploaded_by_uid: CLIENT_ID,
      status: 'approved',
      category: 'ownership',
      url: 'https://example.test/owned.pdf',
    });
    await setDoc(doc(db, 'files', 'scoped-file'), {
      client_id: CLIENT_ID,
      uploaded_by: 'subadmin',
      status: 'pending_approval',
      uploaded_by_uid: SUBADMIN_ID,
      category: 'ownership',
      url: 'https://example.test/scoped.pdf',
    });
    await setDoc(doc(db, 'files', 'admin-file'), {
      client_id: CLIENT_ID,
      uploaded_by: 'admin',
      uploadedBy: 'admin',
      uploaded_by_uid: ADMIN_ID,
      status: 'approved',
      category: 'ownership',
      url: 'https://example.test/admin.pdf',
    });
    await setDoc(doc(db, 'auth_users', CLIENT_PHONE), {
      phone: CLIENT_PHONE,
      email: CLIENT_EMAIL,
      uid: CLIENT_ID,
      has_pin: true,
      role: 'client',
      status: 'active',
    });
    // Admin-created temporary profile used to test the migration path.
    await setDoc(doc(db, 'users', 'phone_5555555599'), {
      name: 'Temp Client',
      phone: '5555555599',
      role: 'client',
      status: 'new',
      vault_balance: 100,
      wallet_balance: 50,
      totalPointsBalance: 10,
    });
  });
});

test('owner cannot change email directly through client rules', async () => {
  const db = clientDb();
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { email: 'new-client@example.com' }));
  await assertSucceeds(updateDoc(doc(db, 'users', CLIENT_ID), { name: 'Client' }));
});

test('clients cannot read or write identifier proof and OTP rate limit records', async () => {
  const db = clientDb();
  await assertFails(getDoc(doc(db, 'identifier_change_proofs', 'proof-1')));
  await assertFails(setDoc(doc(db, 'identifier_change_proofs', 'proof-2'), { consumed: true }));
  await assertFails(getDoc(doc(db, 'otp_rate_limits', 'key-1')));
  await assertFails(setDoc(doc(db, 'otp_rate_limits', 'key-2'), { count: 1 }));
});

after(async () => {
  await testEnv?.cleanup();
});

function clientDb() {
  return testEnv.authenticatedContext(CLIENT_ID, { email: CLIENT_EMAIL }).firestore();
}

function clientDbFor(uid, phone) {
  return testEnv.authenticatedContext(uid, {
    email: `91${phone}@bls.surveyvault.app`,
  }).firestore();
}

function adminDb() {
  return testEnv.authenticatedContext(ADMIN_ID, { email: 'admin@example.com' }).firestore();
}

function subAdminDb() {
  return testEnv.authenticatedContext(SUBADMIN_ID, { email: SUBADMIN_EMAIL }).firestore();
}

function unassignedSubAdminDb() {
  return testEnv.authenticatedContext('subadmin2', { email: '915555555572@bls.surveyvault.app' }).firestore();
}

function otherClientDb() {
  return testEnv.authenticatedContext(OTHER_CLIENT_ID, { email: OTHER_CLIENT_EMAIL }).firestore();
}

function guestDb() {
  return testEnv.unauthenticatedContext().firestore();
}

test('owner may create their own client profile without WhatsApp consent fields', async () => {
  const db = clientDbFor('new-client', '5555555556');
  await assertSucceeds(setDoc(doc(db, 'users', 'new-client'), {
    name: 'New Client',
    uid: 'new-client',
    phone: '5555555556',
    role: 'client',
    status: 'pending',
    vault_balance: 0,
    totalPointsBalance: 0,
  }));
});

test('owner cannot create a profile with WhatsApp consent or opt-out fields', async () => {
  const consentDb = clientDbFor('new-client-consent', '5555555557');
  await assertFails(setDoc(doc(consentDb, 'users', 'new-client-consent'), {
    name: 'New Client',
    phone: '5555555557',
    role: 'client',
    status: 'pending',
    vault_balance: 0,
    totalPointsBalance: 0,
    whatsapp_consent: true,
  }));

  const optOutDb = clientDbFor('new-client-optout', '5555555558');
  await assertFails(setDoc(doc(optOutDb, 'users', 'new-client-optout'), {
    name: 'New Client',
    phone: '5555555558',
    role: 'client',
    status: 'pending',
    vault_balance: 0,
    totalPointsBalance: 0,
    whatsapp_opted_out: false,
  }));
});

test('owner may update ordinary profile fields', async () => {
  const db = clientDb();
  await assertSucceeds(updateDoc(doc(db, 'users', CLIENT_ID), { name: 'Updated Client' }));
});

test('owner cannot set consent, opt-out, or opt-in audit fields', async () => {
  const db = clientDb();
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { whatsapp_consent: true }));
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { whatsapp_opted_out: true }));
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { whatsapp_opt_out_at: new Date() }));
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), {
    whatsapp_opt_in_requested_at: new Date(),
  }));
});

test('owner cannot bypass consent rules by changing privileged profile fields', async () => {
  const db = clientDb();
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), {
    status: 'active',
    whatsapp_consent: true,
  }));
});

test('admin may update WhatsApp consent fields', async () => {
  const db = adminDb();
  await assertSucceeds(updateDoc(doc(db, 'users', CLIENT_ID), {
    whatsapp_consent: true,
    whatsapp_opted_out: false,
    whatsapp_consent_source: 'admin',
  }));
});

test('guest may read only explicitly approved public settings', async () => {
  const db = guestDb();
  for (const settingId of PUBLIC_SETTING_IDS) {
    await assertSucceeds(getDoc(doc(db, 'settings', settingId)));
  }
  for (const settingId of [
    'whatsapp',
    'email_settings',
    'email_quota_warning',
    'wa_birthday',
    'admin_schedule',
    'wallet',
    'contact_roles',
    'counters',
  ]) {
    await assertFails(getDoc(doc(db, 'settings', settingId)));
  }
});

test('admin may read all private settings', async () => {
  const db = adminDb();
  for (const settingId of [
    'whatsapp',
    'email_settings',
    'admin_schedule',
    'wallet',
    'contact_roles',
    'counters',
  ]) {
    await assertSucceeds(getDoc(doc(db, 'settings', settingId)));
  }
});

test('authenticated client reads public configuration and wallet only', async () => {
  const db = clientDb();
  for (const settingId of PUBLIC_SETTING_IDS) {
    await assertSucceeds(getDoc(doc(db, 'settings', settingId)));
  }
  await assertSucceeds(getDoc(doc(db, 'settings', 'wallet')));
  for (const settingId of ['whatsapp', 'admin_schedule', 'contact_roles', 'counters']) {
    await assertFails(getDoc(doc(db, 'settings', settingId)));
  }
});

test('clients cannot write settings or counters', async () => {
  const db = clientDb();
  await assertFails(setDoc(doc(db, 'settings', 'publicConfigOverride'), { evil: true }));
  await assertFails(updateDoc(doc(db, 'settings', 'subscriptions'), { enabled: false }));
  await assertFails(updateDoc(doc(db, 'settings', 'counters'), { invoiceCount_2026: 999 }));
});

test('admin client cannot write counters directly', async () => {
  await assertFails(updateDoc(doc(adminDb(), 'settings', 'counters'), { invoiceCount_2026: 999 }));
});

test('guest may read the auth_users login lookup document', async () => {
  const db = guestDb();
  await assertSucceeds(getDoc(doc(db, 'auth_users', CLIENT_PHONE)));
});

test('owner cannot create a profile with an inflated vault balance', async () => {
  const db = clientDbFor('attacker-uid', '5555555598');
  await assertFails(setDoc(doc(db, 'users', 'attacker-uid'), {
    name: 'Attacker',
    phone: '5555555598',
    role: 'client',
    status: 'active',
    vault_balance: 999999,
    wallet_balance: 999999,
    totalPointsBalance: 999999,
  }));
});

test('owner may migrate an admin-created profile while preserving balances', async () => {
  const db = clientDbFor('migrated-uid', '5555555599');
  await assertSucceeds(setDoc(doc(db, 'users', 'migrated-uid'), {
    name: 'Temp Client',
    uid: 'migrated-uid',
    phone: '5555555599',
    role: 'client',
    status: 'new',
    vault_balance: 100,
    wallet_balance: 50,
    totalPointsBalance: 10,
  }));
});

test('owner cannot inflate balances while migrating an admin-created profile', async () => {
  const db = clientDbFor('migrated-uid-2', '5555555599');
  await assertFails(setDoc(doc(db, 'users', 'migrated-uid-2'), {
    name: 'Temp Client',
    phone: '5555555599',
    role: 'client',
    status: 'new',
    vault_balance: 100000,
    wallet_balance: 50,
    totalPointsBalance: 10,
  }));
});

test('owner cannot escalate role or status while migrating an admin-created profile', async () => {
  const db = clientDbFor('migrated-uid-3', '5555555599');
  await assertFails(setDoc(doc(db, 'users', 'migrated-uid-3'), {
    name: 'Temp Client',
    phone: '5555555599',
    role: 'admin',
    status: 'new',
    vault_balance: 100,
    wallet_balance: 50,
    totalPointsBalance: 10,
  }));
});

// â”€â”€ Financial / entitlement fields â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

test('owner cannot self-inflate points, savings, referral fields or expert access', async () => {
  const db = clientDb();
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { totalPointsBalance: 999999 }));
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { total_wallet_savings: 999999 }));
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { expert_access_granted: true }));
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { referralCode: 'HACKED' }));
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { hasTriggeredReferralReward: true }));
});

test('admin may adjust points and grant expert access', async () => {
  const db = adminDb();
  await assertSucceeds(updateDoc(doc(db, 'users', OTHER_CLIENT_ID), { totalPointsBalance: 100 }));
  await assertSucceeds(updateDoc(doc(db, 'users', OTHER_CLIENT_ID), { expert_access_granted: true }));
});

// â”€â”€ PIN hash location â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

test('owner cannot overwrite pin_hash on the broadly readable user document', async () => {
  const db = clientDb();
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { pin_hash: 'attacker-hash' }));
});

test('owner may remove a legacy pin_hash from the user document', async () => {
  const db = clientDb();
  await assertSucceeds(updateDoc(doc(db, 'users', CLIENT_ID), { pin_hash: deleteField() }));
});

test('owner may read their own private credential document', async () => {
  const db = clientDb();
  await assertSucceeds(getDoc(doc(db, 'users', CLIENT_ID, 'private', 'credentials')));
});

test('other clients and subadmins cannot read another user credential document', async () => {
  await assertFails(getDoc(doc(otherClientDb(), 'users', CLIENT_ID, 'private', 'credentials')));
  await assertFails(getDoc(doc(subAdminDb(), 'users', CLIENT_ID, 'private', 'credentials')));
});

// â”€â”€ Referral claim path â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

test('owner of an admin-created profile may claim a referral once', async () => {
  const db = clientDbFor('claim-uid', '5555555563');
  await assertSucceeds(updateDoc(doc(db, 'users', 'claim-uid'), { referredBy: 'FRIEND' }));
  await assertFails(updateDoc(doc(db, 'users', 'claim-uid'), { referredBy: 'OTHER' }));
});

test('owner may not claim a referral that resolves to themselves', async () => {
  const db = clientDbFor('claim-self-uid', '5555555564');
  await assertFails(updateDoc(doc(db, 'users', 'claim-self-uid'), { referredBy: '5555555564' }));
});

test('owner of a normal profile may not set referredBy', async () => {
  const db = clientDb();
  await assertFails(updateDoc(doc(db, 'users', CLIENT_ID), { referredBy: 'FRIEND' }));
});

// â”€â”€ auth_users self-write â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

test('owner may create their own auth_users lookup with matching role/status', async () => {
  const db = clientDbFor('auth-new-uid', '5555555566');
  await assertSucceeds(setDoc(doc(db, 'auth_users', '5555555566'), {
    phone: '5555555566',
    email: '915555555566@bls.surveyvault.app',
    uid: 'auth-new-uid',
    has_pin: true,
    role: 'client',
    status: 'pending',
  }));
});

test('owner cannot self-approve or self-promote via auth_users create', async () => {
  const db = clientDbFor('auth-bad-uid', '5555555567');
  await assertFails(setDoc(doc(db, 'auth_users', '5555555567'), {
    phone: '5555555567',
    email: '915555555567@bls.surveyvault.app',
    uid: 'auth-bad-uid',
    has_pin: true,
    role: 'client',
    status: 'active',
  }));
  await assertFails(setDoc(doc(db, 'auth_users', '5555555567'), {
    phone: '5555555567',
    email: '915555555567@bls.surveyvault.app',
    uid: 'auth-bad-uid',
    has_pin: true,
    role: 'admin',
    status: 'pending',
  }));
});

test('owner may set has_pin but not status or role on auth_users update', async () => {
  const db = clientDb();
  await assertSucceeds(updateDoc(doc(db, 'auth_users', CLIENT_PHONE), { has_pin: false }));
  await assertFails(updateDoc(doc(db, 'auth_users', CLIENT_PHONE), { status: 'blocked' }));
  await assertFails(updateDoc(doc(db, 'auth_users', CLIENT_PHONE), { role: 'admin' }));
});

test('auth_users create requires the document phone to match the lookup key', async () => {
  const db = clientDbFor('auth-mismatch-uid', '5555555568');
  await assertFails(setDoc(doc(db, 'auth_users', '5555555568'), {
    phone: '5555555569',
    email: '915555555568@bls.surveyvault.app',
    uid: 'auth-mismatch-uid',
    has_pin: true,
    role: 'client',
    status: 'pending',
  }));
});

test('owner cannot change auth_users email or phone through client rules', async () => {
  const db = clientDb();
  await assertFails(updateDoc(doc(db, 'auth_users', CLIENT_PHONE), { email: 'changed@example.com' }));
  await assertFails(updateDoc(doc(db, 'auth_users', CLIENT_PHONE), { phone: '5555555599' }));
});

// â”€â”€ Wallet ledger â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

test('client cannot forge a wallet transaction', async () => {
  const db = clientDb();
  await assertFails(setDoc(doc(db, 'wallet_transactions', 'forged-tx'), {
    user_id: CLIENT_ID,
    transaction_type: 'Wallet Credit',
    final_amount: 100000,
    status: 'success',
  }));
});

test('admin may append a wallet transaction', async () => {
  const db = adminDb();
  await assertSucceeds(setDoc(doc(db, 'wallet_transactions', 'admin-tx'), {
    user_id: CLIENT_ID,
    transaction_type: 'Wallet Credit',
    final_amount: 100,
    status: 'success',
  }));
});

test('clients cannot create notification documents directly', async () => {
  const payload = {
    userId: OTHER_CLIENT_ID,
    title: 'Injected',
    message: 'Injected push',
    type: 'system',
    read: false,
    createdAt: new Date(),
  };
  await assertFails(setDoc(doc(clientDb(), 'notifications', 'client-forged'), payload));
  await assertFails(setDoc(doc(adminDb(), 'notifications', 'admin-client-forged'), payload));
});

test('trusted backend creation produces a readable notification', async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'notifications', 'backend-created'), {
      userId: CLIENT_ID,
      title: 'Backend notification',
      message: 'Created with Admin SDK',
      type: 'general',
      read: false,
      createdAt: new Date(),
    });
  });
  await assertSucceeds(getDoc(doc(clientDb(), 'notifications', 'backend-created')));
});

test('notification owner may read but other clients may not', async () => {
  await assertSucceeds(getDoc(doc(clientDb(), 'notifications', 'notification1')));
  await assertFails(getDoc(doc(otherClientDb(), 'notifications', 'notification1')));
});

test('notification owner may update only read flags', async () => {
  const db = clientDb();
  await assertSucceeds(updateDoc(doc(db, 'notifications', 'notification1'), { read: true }));
  await assertFails(updateDoc(doc(db, 'notifications', 'notification1'), {
    title: 'Injected by client',
  }));
  await assertFails(updateDoc(doc(db, 'notifications', 'notification1'), {
    message: 'Injected by client',
  }));
  await assertFails(updateDoc(doc(db, 'notifications', 'notification1'), {
    userId: OTHER_CLIENT_ID,
  }));
});

test('admin may update notification content through client rules', async () => {
  await assertSucceeds(updateDoc(doc(adminDb(), 'notifications', 'notification1'), {
    title: 'Staff updated title',
    message: 'Staff updated message',
  }));
});

test('subadmin cannot read or delete arbitrary notifications', async () => {
  await assertFails(getDoc(doc(subAdminDb(), 'notifications', 'notification1')));
  await assertFails(deleteDoc(doc(subAdminDb(), 'notifications', 'notification1')));
  await assertFails(updateDoc(doc(subAdminDb(), 'notifications', 'notification1'), {
    read: true,
  }));
});

test('subadmin may read and set read flags only on notifications they created', async () => {
  await assertSucceeds(getDoc(doc(subAdminDb(), 'notifications', 'subadmin-notification')));
  await assertSucceeds(updateDoc(doc(subAdminDb(), 'notifications', 'subadmin-notification'), {
    read: true,
  }));
  await assertFails(deleteDoc(doc(unassignedSubAdminDb(), 'notifications', 'subadmin-notification')));
});

test('customer may update only customer-owned request fields', async () => {
  await assertSucceeds(updateDoc(doc(clientDb(), 'service_requests', 'request1'), {
    client_name: 'Updated Client',
    clientName: 'Updated Client',
    message: 'Updated customer message',
    applicationDetails: { note: 'updated' },
    locationDetails: { city: 'Bengaluru' },
    attachments: [],
    updated_at: new Date().toISOString(),
  }));
});

test('customer cannot change staff-controlled request fields', async () => {
  const db = clientDb();
  const ref = doc(db, 'service_requests', 'request1');
  await assertFails(updateDoc(ref, { status: 'completed' }));
  await assertFails(updateDoc(ref, { token_paid: true }));
  await assertFails(updateDoc(ref, { file_access_granted: true }));
  await assertFails(updateDoc(ref, { assigned_subadmin_id: SUBADMIN_ID }));
  await assertFails(updateDoc(ref, { admin_notes: 'self-approved' }));
  await assertFails(updateDoc(ref, { expected_completion_date: '2026-12-01' }));
  await assertFails(updateDoc(ref, { client_id: OTHER_CLIENT_ID }));
  await assertFails(updateDoc(ref, {
    message: 'Looks harmless',
    status: 'completed',
  }));
});

test('customer cannot create a request with privileged workflow fields', async () => {
  const db = clientDb();
  const base = {
    request_id: 'REQ-26-002',
    client_id: CLIENT_ID,
    clientId: CLIENT_ID,
    client_name: 'Client',
    service_type: 'Land Survey',
    status: 'pending',
    created_at: new Date(),
  };
  await assertSucceeds(setDoc(doc(db, 'service_requests', 'valid-customer-create'), base));
  await assertFails(setDoc(doc(db, 'service_requests', 'paid-customer-create'), {
    ...base,
    token_paid: true,
  }));
  await assertFails(setDoc(doc(db, 'service_requests', 'access-customer-create'), {
    ...base,
    file_access_granted: true,
  }));
  await assertFails(setDoc(doc(db, 'service_requests', 'completed-customer-create'), {
    ...base,
    status: 'completed',
  }));
  await assertFails(setDoc(doc(db, 'service_requests', 'self-assigned-customer-create'), {
    ...base,
    assigned_subadmin_id: CLIENT_ID,
  }));
});

test('assigned subadmin and admin may update allowed workflow fields', async () => {
  const workflowUpdate = {
    status: 'contacted',
    admin_notes: 'Assigned and paid',
    expected_completion_date: '2026-12-01',
    updated_at: new Date().toISOString(),
  };
  await assertSucceeds(updateDoc(doc(subAdminDb(), 'service_requests', 'request1'), workflowUpdate));
  await assertFails(updateDoc(doc(subAdminDb(), 'service_requests', 'request1'), {
    assigned_subadmin_id: SUBADMIN_ID,
  }));
  await assertSucceeds(updateDoc(doc(adminDb(), 'service_requests', 'request1'), {
    ...workflowUpdate,
    status: 'completed',
    assigned_subadmin_id: '',
    token_paid: true,
    file_access_granted: true,
  }));
});

test('client may create a file for their own client id with client metadata', async () => {
  await assertSucceeds(setDoc(doc(clientDb(), 'files', 'client-file-own'), {
    client_id: CLIENT_ID,
    request_id: 'request1',
    category: 'ownership',
    url: 'https://example.test/own.pdf',
    file_name: 'own.pdf',
    file_type: 'pdf',
    mime_type: 'application/pdf',
    size: 10,
    timestamp: new Date(),
    storage_path: 'files/client-file-own',
    uploaded_by: 'client',
    uploadedBy: 'client',
    uploaded_by_uid: CLIENT_ID,
    version_number: 1,
    visibility: 'client_visible',
    status: 'approved',
  }));
});

test('client may create a file using a validated migration client id', async () => {
  const db = clientDbFor('migration-file-uid', '5555555571');
  await assertSucceeds(setDoc(doc(db, 'files', 'client-file-migration'), {
    client_id: 'phone_5555555571',
    category: 'main_doc',
    url: 'https://example.test/migration.pdf',
    uploaded_by: 'client',
    uploaded_by_uid: 'migration-file-uid',
    status: 'approved',
  }));
});

test('assigned subadmin may create a pending approval file for their client', async () => {
  await assertSucceeds(setDoc(doc(subAdminDb(), 'files', 'subadmin-file-own'), {
    client_id: CLIENT_ID,
    category: 'site_plan_pdf',
    url: 'https://example.test/subadmin.pdf',
    uploaded_by: 'subadmin',
    uploaded_by_uid: SUBADMIN_ID,
    status: 'pending_approval',
    visibility: 'admin_only',
  }));
});

test('admin may create an approved file with admin ownership fields', async () => {
  await assertSucceeds(setDoc(doc(adminDb(), 'files', 'admin-file-own'), {
    client_id: CLIENT_ID,
    category: 'ownership',
    url: 'https://example.test/admin.pdf',
    uploaded_by: 'admin',
    uploadedBy: 'admin',
    uploaded_by_uid: ADMIN_ID,
    uploaded_by_name: 'Admin',
    status: 'approved',
  }));
});

test('client cannot forge file client_id, uploader, status or extra fields', async () => {
  const db = clientDb();
  const base = {
    client_id: CLIENT_ID,
    category: 'ownership',
    url: 'https://example.test/forged.pdf',
    uploaded_by: 'client',
    uploaded_by_uid: CLIENT_ID,
    status: 'approved',
  };
  await assertFails(setDoc(doc(db, 'files', 'forged-client-id'), {
    ...base,
    client_id: OTHER_CLIENT_ID,
  }));
  await assertFails(setDoc(doc(db, 'files', 'forged-migration-client-id'), {
    ...base,
    client_id: 'phone_5555555599',
  }));
  await assertFails(setDoc(doc(db, 'files', 'forged-uploaded-by'), {
    ...base,
    uploaded_by: 'admin',
  }));
  await assertFails(setDoc(doc(db, 'files', 'forged-uploaded-by-legacy'), {
    ...base,
    uploadedBy: 'admin',
  }));
  await assertFails(setDoc(doc(db, 'files', 'forged-status'), {
    ...base,
    status: 'pending_approval',
  }));
  await assertFails(setDoc(doc(db, 'files', 'forged-uploader-uid'), {
    ...base,
    uploaded_by_uid: OTHER_CLIENT_ID,
  }));
  await assertFails(setDoc(doc(db, 'files', 'forged-extra-field'), {
    ...base,
    is_admin: true,
  }));
});

test('category cannot bypass file ownership and field whitelist validation', async () => {
  const db = clientDb();
  const base = {
    client_id: CLIENT_ID,
    url: 'https://example.test/category.pdf',
    uploaded_by: 'client',
    uploaded_by_uid: CLIENT_ID,
    status: 'approved',
  };
  await assertFails(setDoc(doc(db, 'files', 'bad-category-type'), {
    ...base,
    category: { role: 'admin' },
  }));
  await assertFails(setDoc(doc(db, 'files', 'bad-category-ownership'), {
    ...base,
    category: 'admin_only',
    uploaded_by: 'admin',
    uploadedBy: 'admin',
  }));
  await assertFails(setDoc(doc(db, 'files', 'bad-category-extra-field'), {
    ...base,
    category: 'other',
    can_approve: true,
  }));
  await assertSucceeds(setDoc(doc(db, 'files', 'valid-category'), {
    ...base,
    category: 'other',
  }));
});

test('subadmin cannot create files outside assignment or with forged metadata', async () => {
  const db = subAdminDb();
  const base = {
    client_id: CLIENT_ID,
    category: 'ownership',
    url: 'https://example.test/subadmin-forged.pdf',
    uploaded_by: 'subadmin',
    uploaded_by_uid: SUBADMIN_ID,
    status: 'pending_approval',
  };
  await assertFails(setDoc(doc(db, 'files', 'subadmin-other-client'), {
    ...base,
    client_id: OTHER_CLIENT_ID,
  }));
  await assertFails(setDoc(doc(db, 'files', 'subadmin-client-uploader'), {
    ...base,
    uploaded_by: 'client',
    status: 'approved',
  }));
  await assertFails(setDoc(doc(db, 'files', 'subadmin-legacy-uploader'), {
    ...base,
    uploadedBy: 'admin',
  }));
  await assertFails(setDoc(doc(db, 'files', 'subadmin-approved-status'), {
    ...base,
    status: 'approved',
  }));
  await assertFails(setDoc(doc(db, 'files', 'subadmin-other-uploader-uid'), {
    ...base,
    uploaded_by_uid: CLIENT_ID,
  }));
});

test('admin cannot create a file with mismatched uploader fields or status', async () => {
  const db = adminDb();
  const base = {
    client_id: CLIENT_ID,
    category: 'ownership',
    url: 'https://example.test/admin-forged.pdf',
    uploaded_by: 'admin',
    uploadedBy: 'admin',
    status: 'approved',
  };
  await assertFails(setDoc(doc(db, 'files', 'admin-missing-legacy-uploader'), {
    client_id: CLIENT_ID,
    uploaded_by: 'admin',
    status: 'approved',
  }));
  await assertFails(setDoc(doc(db, 'files', 'admin-forged-legacy-uploader'), {
    ...base,
    uploadedBy: 'subadmin',
  }));
  await assertFails(setDoc(doc(db, 'files', 'admin-forged-uploader'), {
    ...base,
    uploaded_by: 'client',
  }));
  await assertFails(setDoc(doc(db, 'files', 'admin-forged-status'), {
    ...base,
    status: 'pending_approval',
  }));
});

test('admin may update any file field', async () => {
  await assertSucceeds(updateDoc(doc(adminDb(), 'files', 'admin-file'), {
    visibility: 'admin_only',
    status: 'rejected',
    uploaded_by: 'admin',
  }));
});

test('assigned subadmin may update only narrow file workflow fields', async () => {
  const ref = doc(subAdminDb(), 'files', 'scoped-file');
  await assertSucceeds(updateDoc(ref, {
    status: 'rejected',
    rejection_reason: 'blurry',
    updated_at: new Date().toISOString(),
  }));
  await assertFails(updateDoc(ref, { client_id: OTHER_CLIENT_ID }));
  await assertFails(updateDoc(ref, { url: 'https://evil.test/file.pdf' }));
  await assertFails(updateDoc(ref, { uploaded_by: 'admin' }));
  await assertFails(updateDoc(ref, { visibility: 'admin_only' }));
});

test('unassigned subadmin and clients cannot update files', async () => {
  await assertFails(updateDoc(doc(unassignedSubAdminDb(), 'files', 'scoped-file'), {
    status: 'approved',
  }));
  await assertFails(updateDoc(doc(clientDb(), 'files', 'owned-file'), {
    status: 'approved',
  }));
  await assertFails(updateDoc(doc(otherClientDb(), 'files', 'owned-file'), {
    status: 'approved',
  }));
});

test('assigned subadmin cannot change request ownership, assignment or entitlements', async () => {
  const ref = doc(subAdminDb(), 'service_requests', 'request-scoped');
  await assertSucceeds(updateDoc(ref, {
    status: 'contacted',
    admin_notes: 'Followed up',
    expected_completion_date: '2026-12-01',
    updated_at: new Date().toISOString(),
  }));
  await assertFails(updateDoc(ref, { client_id: OTHER_CLIENT_ID }));
  await assertFails(updateDoc(ref, { clientId: OTHER_CLIENT_ID }));
  await assertFails(updateDoc(ref, { assigned_subadmin_id: SUBADMIN_ID }));
  await assertFails(updateDoc(ref, { assigned_to: SUBADMIN_ID }));
  await assertFails(updateDoc(ref, { token_paid: true }));
  await assertFails(updateDoc(ref, { file_access_granted: true }));
  await assertFails(updateDoc(ref, {
    status: 'contacted',
    assigned_to: SUBADMIN_ID,
  }));
});

test('subadmin cannot update requests for unassigned clients', async () => {
  await assertFails(updateDoc(doc(subAdminDb(), 'service_requests', 'request-other'), {
    status: 'contacted',
  }));
  await assertFails(updateDoc(doc(subAdminDb(), 'service_requests', 'request-scoped'), {
    status: 'contacted',
    client_id: OTHER_CLIENT_ID,
  }));
});

test('stale service request assignment does not grant subadmin access', async () => {
  await assertSucceeds(getDoc(doc(subAdminDb(), 'service_requests', 'request1')));
  await assertFails(getDoc(doc(subAdminDb(), 'service_requests', 'request-stale-assignment')));
  await assertFails(updateDoc(doc(subAdminDb(), 'service_requests', 'request-stale-assignment'), {
    status: 'contacted',
  }));
  await assertSucceeds(getDoc(doc(adminDb(), 'service_requests', 'request-stale-assignment')));
});

test('notification recipient is immutable for admin, client and subadmin', async () => {
  await assertFails(updateDoc(doc(adminDb(), 'notifications', 'notification1'), {
    userId: OTHER_CLIENT_ID,
  }));
  await assertFails(updateDoc(doc(adminDb(), 'notifications', 'notification1'), {
    user_id: OTHER_CLIENT_ID,
  }));
  await assertFails(updateDoc(doc(clientDb(), 'notifications', 'notification1'), {
    userId: OTHER_CLIENT_ID,
  }));
  await assertFails(updateDoc(doc(clientDb(), 'notifications', 'user-id-notification'), {
    user_id: OTHER_CLIENT_ID,
  }));
  await assertFails(updateDoc(doc(subAdminDb(), 'notifications', 'subadmin-notification'), {
    userId: CLIENT_ID,
  }));
  await assertFails(updateDoc(doc(subAdminDb(), 'notifications', 'subadmin-notification'), {
    user_id: CLIENT_ID,
  }));
});

test('admin may change notification content but not other fields', async () => {
  await assertSucceeds(updateDoc(doc(adminDb(), 'notifications', 'notification1'), {
    title: 'Staff title',
    message: 'Staff message',
    read: true,
  }));
  await assertFails(updateDoc(doc(adminDb(), 'notifications', 'notification1'), {
    createdBy: ADMIN_ID,
  }));
  await assertFails(updateDoc(doc(adminDb(), 'notifications', 'notification1'), {
    isSystem: true,
  }));
});

test('notification deletion is scoped to recipients, admins and owning subadmins', async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'notifications', 'deletable-client-notification'), {
      userId: CLIENT_ID,
      title: 'Deletable',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'deletable-client-protected'), {
      userId: CLIENT_ID,
      title: 'Protected',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'deletable-admin-target'), {
      userId: CLIENT_ID,
      createdBy: ADMIN_ID,
      title: 'Admin target',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'deletable-subadmin-notification'), {
      userId: SUBADMIN_ID,
      createdBy: SUBADMIN_ID,
      title: 'Subadmin deletable',
      read: false,
    });
    await setDoc(doc(db, 'notifications', 'deletable-subadmin-blocked'), {
      userId: OTHER_CLIENT_ID,
      createdBy: ADMIN_ID,
      title: 'Subadmin blocked',
      read: false,
    });
  });

  await assertSucceeds(deleteDoc(doc(clientDb(), 'notifications', 'deletable-client-notification')));
  await assertFails(deleteDoc(doc(otherClientDb(), 'notifications', 'deletable-client-protected')));
  await assertSucceeds(deleteDoc(doc(adminDb(), 'notifications', 'deletable-admin-target')));
  await assertSucceeds(deleteDoc(doc(subAdminDb(), 'notifications', 'deletable-subadmin-notification')));
  await assertFails(deleteDoc(doc(subAdminDb(), 'notifications', 'deletable-subadmin-blocked')));
});

test('subadmin createdBy access is revoked when client assignment is removed', async () => {
  const ref = doc(subAdminDb(), 'notifications', 'scoped-notification');
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(updateDoc(ref, { read: true }));
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'users', 'scoped-client'), {
      assigned_subadmins: [],
    });
  });
  await assertFails(getDoc(ref));
  await assertFails(updateDoc(ref, { read: false }));
});

test('subadmin cannot access createdBy notifications for unassigned clients', async () => {
  await assertFails(getDoc(doc(subAdminDb(), 'notifications', 'unassigned-recipient-notification')));
  await assertFails(updateDoc(doc(subAdminDb(), 'notifications', 'unassigned-recipient-notification'), {
    read: true,
  }));
});

test('subadmin retains createdBy access for staff recipients', async () => {
  await assertSucceeds(getDoc(doc(subAdminDb(), 'notifications', 'staff-recipient-notification')));
  await assertSucceeds(updateDoc(doc(subAdminDb(), 'notifications', 'staff-recipient-notification'), {
    read: true,
  }));
});

