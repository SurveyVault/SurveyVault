'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler } = require('../onFileCreate');

function makeDb({ users = {}, admins = [], failRead = null } = {}) {
  const reads = [];
  return {
    reads,
    collection(name) {
      assert.equal(name, 'users');
      return {
        doc: (id) => ({
          get: async () => {
            reads.push(id);
            if (failRead === id) throw new Error('firestore unavailable');
            const data = users[id];
            return { exists: data !== undefined, data: () => data };
          },
        }),
        where: (field, operator, value) => {
          assert.equal(field, 'role');
          assert.equal(operator, '==');
          assert.equal(value, 'admin');
          return { get: async () => ({ docs: admins.map((id) => ({ id })) }) };
        },
      };
    },
  };
}

function snap(data) {
  return { id: 'file1', data: () => data };
}

function context(fileId = 'file1') {
  return { params: { fileId } };
}

function capture() {
  const calls = [];
  return {
    calls,
    notify: async (db, params) => calls.push(params),
    notifyAdmins: async (db, params, deps) => calls.push(params),
  };
}

describe('onFileCreate authoritative upload behavior', () => {
  test('pending approval notifies admins only with a deterministic key', async () => {
    const sink = capture();
    const db = makeDb({
      users: { client1: { role: 'client' }, admin1: { role: 'admin' } },
      admins: ['admin1', 'admin2'],
    });
    await _handler(snap({
      client_id: 'client1',
      status: 'pending_approval',
      category: 'ownership',
      uploaded_by: 'admin',
      uploaded_by_uid: 'admin1',
    }), context(), { db, ...sink });

    assert.equal(sink.calls.length, 1);
    assert.equal(sink.calls[0].type, 'file_pending_approval');
    assert.equal(sink.calls[0].createdBy, 'system');
    assert.equal(sink.calls[0].idempotencyKey, 'file-pending-approval-file1');
    assert.deepEqual(sink.calls[0].userIds, undefined);
  });

  test('pending approval with no admins produces no notification', async () => {
    const sink = capture();
    await _handler(snap({
      client_id: 'client1',
      status: 'pending_approval',
      uploaded_by: 'admin',
      uploadedBy: 'admin',
      uploaded_by_uid: 'admin1',
    }), context(), {
      db: makeDb({ users: { client1: { role: 'client' }, admin1: { role: 'admin' } }, admins: [] }),
      notify: async () => { throw new Error('should not notify'); },
      notifyAdmins: async () => ({ written: 0 }),
    });
    assert.equal(sink.calls.length, 0);
  });

  test('approved admin upload with a verified uid notifies the client once', async () => {
    const sink = capture();
    await _handler(snap({
      client_id: 'client1',
      status: 'approved',
      category: 'site_plan_pdf',
      uploaded_by: 'admin',
      uploaded_by_uid: 'admin1',
    }), context(), {
      db: makeDb({ users: { client1: { role: 'client' }, admin1: { role: 'admin' } } }),
      ...sink,
    });

    assert.equal(sink.calls.length, 1);
    assert.deepEqual(sink.calls[0].userIds, ['client1']);
    assert.equal(sink.calls[0].createdBy, 'system');
    assert.equal(sink.calls[0].idempotencyKey, 'file-approved-file1');
    assert.match(sink.calls[0].message, /site_plan_pdf/);
  });

  test('assigned subadmin upload notifies the client through either assignment field', async () => {
    for (const clientData of [
      { role: 'client', assigned_subadmins: ['sub1'] },
      { role: 'client', assigned_subadmin_id: 'sub1' },
    ]) {
      const sink = capture();
      await _handler(snap({
        client_id: 'client1',
        status: 'approved',
        uploaded_by: 'subadmin',
        uploaded_by_uid: 'sub1',
      }), context(), {
        db: makeDb({ users: { client1: clientData, sub1: { role: 'subadmin' } } }),
        ...sink,
      });
      assert.equal(sink.calls.length, 1);
    }
  });

  test('unassigned subadmin upload does not notify the client', async () => {
    const sink = capture();
    await _handler(snap({
      client_id: 'client1',
      status: 'approved',
      uploaded_by: 'subadmin',
      uploaded_by_uid: 'sub1',
    }), context(), {
      db: makeDb({ users: { client1: { role: 'client' }, sub1: { role: 'subadmin' } } }),
      ...sink,
    });
    assert.equal(sink.calls.length, 0);
  });

  test('forged client_id values do not produce notifications', async () => {
    for (const clientId of ['missing', 'admin1', '../../admin', 'CUSTOM_public']) {
      const sink = capture();
      await _handler(snap({
        client_id: clientId,
        status: 'approved',
        uploaded_by: 'admin',
        uploaded_by_uid: 'admin1',
      }), context(), {
        db: makeDb({ users: { admin1: { role: 'admin' }, client1: { role: 'client' } } }),
        ...sink,
      });
      assert.equal(sink.calls.length, 0, clientId);
    }
  });

  test('forged uploader role strings are rejected against the authoritative user doc', async () => {
    const sink = capture();
    await _handler(snap({
      client_id: 'client1',
      status: 'approved',
      uploaded_by: 'admin',
      uploaded_by_uid: 'client1',
    }), context(), {
      db: makeDb({ users: { client1: { role: 'client' } } }),
      ...sink,
    });
    assert.equal(sink.calls.length, 0);

    const mismatchSink = capture();
    await _handler(snap({
      client_id: 'client1',
      status: 'approved',
      uploaded_by: 'client',
      uploadedBy: 'admin',
      uploaded_by_uid: 'admin1',
    }), context(), {
      db: makeDb({ users: { client1: { role: 'client' }, admin1: { role: 'admin' } } }),
      ...mismatchSink,
    });
    assert.equal(mismatchSink.calls.length, 0);
  });

  test('forged pending approval payloads do not notify admins', async () => {
    for (const payload of [
      { uploaded_by: 'client', uploadedBy: 'client', uploaded_by_uid: 'client1' },
      { uploaded_by: 'admin', uploadedBy: 'client', uploaded_by_uid: 'admin1' },
      { uploaded_by: 'subadmin', uploaded_by_uid: 'sub1' },
      { uploaded_by: 'admin', uploadedBy: 'admin', uploaded_by_uid: 'client1' },
      { uploaded_by: 'admin', uploadedBy: 'admin' },
    ]) {
      const sink = capture();
      await _handler(snap({
        client_id: 'client1',
        status: 'pending_approval',
        category: 'other',
        ...payload,
      }), context(), {
        db: makeDb({
          users: {
            client1: { role: 'client' },
            admin1: { role: 'admin' },
            sub1: { role: 'subadmin' },
          },
          admins: ['admin1'],
        }),
        ...sink,
      });
      assert.equal(sink.calls.length, 0, JSON.stringify(payload));
    }
  });

  test('arbitrary category payloads are reduced to a safe label', async () => {
    const sink = capture();
    await _handler(snap({
      client_id: 'client1',
      status: 'approved',
      category: '<script>alert(1)</script>',
      uploaded_by: 'admin',
      uploaded_by_uid: 'admin1',
    }), context(), {
      db: makeDb({ users: { client1: { role: 'client' }, admin1: { role: 'admin' } } }),
      ...sink,
    });
    assert.equal(sink.calls.length, 1);
    assert.doesNotMatch(sink.calls[0].message, /script/);
    assert.match(sink.calls[0].message, /\(Document\)/);
  });

  test('wrong status and client self-uploads produce no notification', async () => {
    for (const data of [
      { status: 'uploaded', uploaded_by: 'admin', uploaded_by_uid: 'admin1' },
      { status: 'approved', uploaded_by: 'client', uploaded_by_uid: 'client1' },
      { status: 'approved', uploaded_by: 'admin' },
    ]) {
      const sink = capture();
      await _handler(snap({ client_id: 'client1', ...data }), context(), {
        db: makeDb({ users: { client1: { role: 'client' }, admin1: { role: 'admin' } } }),
        ...sink,
      });
      assert.equal(sink.calls.length, 0, JSON.stringify(data));
    }
  });

  test('Firestore and notify failures propagate', async () => {
    const db = makeDb({ users: { client1: { role: 'client' } }, failRead: 'client1' });
    await assert.rejects(
      () => _handler(snap({ client_id: 'client1', status: 'approved' }), context(), {
        db,
        notify: async () => {},
      }),
      /firestore unavailable/,
    );

    await assert.rejects(
      () => _handler(snap({
        client_id: 'client1',
        status: 'approved',
        uploaded_by: 'admin',
        uploaded_by_uid: 'admin1',
      }), context(), {
        db: makeDb({ users: { client1: { role: 'client' }, admin1: { role: 'admin' } } }),
        notify: async () => { throw new Error('notify down'); },
      }),
      /notify down/,
    );
  });
});
