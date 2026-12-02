'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { notify, notifyAdmins } = require('../../utils/notify');
const { notificationId, mailId } = require('../../notifications/notificationIds');

function makeDb({ users = {}, notifications = {}, mail = {} } = {}) {
  const docs = new Map();
  for (const [uid, data] of Object.entries(users)) docs.set(`users/${uid}`, data);
  for (const [id, data] of Object.entries(notifications)) docs.set(`notifications/${id}`, data);
  for (const [id, data] of Object.entries(mail)) docs.set(`mail/${id}`, data);

  const writes = [];
  const transactionSizes = [];
  const generated = { notifications: 0, mail: 0, users: 0 };
  let transactionCount = 0;

  function makeRef(collectionName, id) {
    const docId = id || `generated-${collectionName}-${++generated[collectionName]}`;
    return { collectionName, id: docId, path: `${collectionName}/${docId}` };
  }

  function collection(name) {
    return {
      doc: (id) => {
        const ref = makeRef(name, id);
        return {
          ...ref,
          get: async () => ({
            exists: docs.has(ref.path),
            data: () => docs.get(ref.path),
          }),
          set: async (data) => {
            docs.set(ref.path, data);
            writes.push({ ref, data, kind: 'direct' });
          },
          update: async (data) => {
            docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
            writes.push({ ref, data, kind: 'direct-update' });
          },
        };
      },
      where: (field, operator, value) => ({
        get: async () => ({
          docs: Object.keys(users)
            .filter((uid) => users[uid][field] === value)
            .map((uid) => ({ id: uid })),
        }),
      }),
    };
  }

  return {
    docs,
    writes,
    transactionSizes,
    get transactionCount() {
      return transactionCount;
    },
    collection,
    runTransaction: async (callback) => {
      transactionCount += 1;
      const pending = [];
      let setCount = 0;
      const tx = {
        get: async (ref) => ({
          exists: docs.has(ref.path),
          data: () => docs.get(ref.path),
        }),
        set: (ref, data) => {
          setCount += 1;
          pending.push(() => {
            docs.set(ref.path, data);
            writes.push({ ref, data, kind: 'transaction' });
          });
        },
        update: (ref, data) => {
          pending.push(() => {
            docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
            writes.push({ ref, data, kind: 'transaction-update' });
          });
        },
      };
      const result = await callback(tx);
      for (const apply of pending) apply();
      transactionSizes.push(setCount);
      return result;
    },
  };
}

function notificationDocs(db) {
  return [...db.docs.entries()].filter(([path]) => path.startsWith('notifications/'));
}

function mailDocs(db) {
  return [...db.docs.entries()].filter(([path]) => path.startsWith('mail/'));
}

describe('notify canonical writer behavior', () => {
  test('uses versioned SHA-256 ids instead of interpolating the key', async () => {
    const db = makeDb();
    const result = await notify(db, {
      userIds: ['client1'],
      title: 'Title',
      message: 'Message',
      idempotencyKey: 'file-approved-file1',
    });

    const expected = notificationId('file-approved-file1', 'client1');
    assert.match(expected, /^n1_[0-9a-f]{64}$/);
    assert.equal(db.writes[0].ref.id, expected);
    assert.equal(result.notificationIds[0], expected);
  });

  test('hash-based ids distinguish keys that sanitize to the same value', async () => {
    const first = makeDb();
    const second = makeDb();
    await notify(first, {
      userIds: ['client1'], title: 'T', message: 'M', idempotencyKey: 'a/b',
    });
    await notify(second, {
      userIds: ['client1'], title: 'T', message: 'M', idempotencyKey: 'a b',
    });

    assert.notEqual(first.writes[0].ref.id, second.writes[0].ref.id);
    assert.equal(notificationId('a/b', 'client1'), notificationId('a/b', 'client1'));
    assert.notEqual(notificationId('a/b', 'client1'), notificationId('a/b', 'client2'));
  });

  test('writes the canonical notification schema', async () => {
    const db = makeDb();
    await notify(db, {
      userIds: ['client1'],
      title: 'Title',
      message: 'Message',
      type: 'system',
      link: '/client/dashboard',
    });

    const data = db.writes[0].data;
    const { createdAt, created_at, ...rest } = data;
    assert.deepEqual(rest, {
      userId: 'client1',
      title: 'Title',
      message: 'Message',
      type: 'system',
      link: '/client/dashboard',
      read: false,
      is_read: false,
      createdBy: 'system',
    });
    assert.ok(createdAt);
    assert.ok(created_at);
  });

  test('falls back to / for invalid links', async () => {
    const db = makeDb();
    await notify(db, {
      userIds: ['client1'],
      title: 'Title',
      message: 'Message',
      link: '/vault',
      idempotencyKey: 'legacy-link',
    });
    assert.equal(db.writes[0].data.link, '/');
  });

  test('repeated calls skip existing notifications and do not overwrite read state', async () => {
    const db = makeDb({ users: { client1: { email: 'client@example.com' } } });
    const params = {
      userIds: ['client1'],
      title: 'Title',
      message: 'Message',
      link: '/client/invoice',
      sendEmail: true,
      idempotencyKey: 'invoice-created-INV-1',
    };

    const first = await notify(db, params);
    assert.equal(first.written, 1);
    assert.equal(first.mailWritten, 1);
    const notifId = notificationId('invoice-created-INV-1', 'client1');
    const mailIdValue = mailId('invoice-created-INV-1', 'client1');
    await db.collection('notifications').doc(notifId).update({ read: true, is_read: true });

    const transactionWritesBefore = db.writes.filter((entry) => entry.kind === 'transaction').length;
    const second = await notify(db, params);

    assert.equal(second.written, 0);
    assert.equal(second.skipped, 1);
    assert.equal(second.mailWritten, 0);
    assert.equal(notificationDocs(db).length, 1);
    assert.equal(mailDocs(db).length, 1);
    assert.equal(db.writes.filter((entry) => entry.kind === 'transaction').length, transactionWritesBefore);
    assert.equal(db.docs.get(`notifications/${notifId}`).read, true);
    assert.equal(db.docs.get(`notifications/${notifId}`).is_read, true);
    assert.ok(db.docs.has(`mail/${mailIdValue}`));
  });

  test('escapes generated fallback email html', async () => {
    const db = makeDb({ users: { client1: { email: 'client@example.com' } } });
    await notify(db, {
      userIds: ['client1'],
      title: '<script>title</script>',
      message: 'A & B "quoted"',
      link: '/client/vault?x=1&y="<b>"',
      sendEmail: true,
      idempotencyKey: 'escape-fallback',
    });

    const html = mailDocs(db)[0][1].message.html;
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /A &amp; B &quot;quoted&quot;/);
    assert.match(html, /&lt;b&gt;/);
  });

  test('chunks recipients into transactions of at most 100', async () => {
    const db = makeDb();
    const userIds = Array.from({ length: 250 }, (_, index) => `client${index}`);
    const result = await notify(db, { userIds, title: 'T', message: 'M' });

    assert.equal(result.written, 250);
    assert.equal(db.transactionCount, 3);
    assert.deepEqual(db.transactionSizes, [100, 100, 50]);
    assert.equal(notificationDocs(db).length, 250);
  });

  test('notifyAdmins chunks admins and forces email delivery', async () => {
    const users = {};
    for (let index = 0; index < 205; index += 1) {
      users[`admin${index}`] = { role: 'admin', email: `admin${index}@example.com` };
    }
    const db = makeDb({ users });
    const result = await notifyAdmins(db, { title: 'Admin', message: 'Notice' });

    assert.equal(result.written, 205);
    assert.equal(result.mailWritten, 205);
    assert.equal(db.transactionCount, 3);
    assert.deepEqual(db.transactionSizes, [200, 200, 10]);
  });
});
