'use strict';
/**
 * Unit tests for cleanupWhatsappIdempotency scheduled function.
 * Run with: node --test whatsapp/__tests__/cleanupIdempotency.test.js
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({ projectId: 'test-project' });
}

const { _cleanupHandler } = require('../cleanupIdempotency');

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Build a Firestore stub for the cleanup handler.
 * docs: array of { id, createdAt } — createdAt is a Timestamp-like { toDate() }.
 * batchDeleted: mutable array to capture which doc IDs were deleted.
 */
function makeCleanupDb(docs = [], batchDeleted = []) {
  let queryResult = { docs, empty: docs.length === 0, size: docs.length };

  const batchObj = {
    delete: (ref) => { batchDeleted.push(ref._id); },
    commit: async () => {},
  };

  return {
    collection: () => ({
      where: () => ({
        limit: () => ({
          get: async () => queryResult,
        }),
      }),
    }),
    batch: () => batchObj,
  };
}

/**
 * Build a mock Firestore DocumentReference with a delete-trackable _id.
 */
function makeDocRef(id) {
  return { _id: id };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('cleanupWhatsappIdempotency — _cleanupHandler', () => {
  test('does nothing and returns null when no expired records exist', async () => {
    const batchDeleted = [];
    const db = makeCleanupDb([], batchDeleted);

    const result = await _cleanupHandler(db);
    assert.equal(result, null);
    assert.equal(batchDeleted.length, 0, 'No deletes should occur when collection is empty');
  });

  test('deletes all expired documents in the batch', async () => {
    const batchDeleted = [];
    const docs = [
      { id: 'old-key-1', ref: makeDocRef('old-key-1') },
      { id: 'old-key-2', ref: makeDocRef('old-key-2') },
      { id: 'old-key-3', ref: makeDocRef('old-key-3') },
    ];
    const db = makeCleanupDb(docs, batchDeleted);

    await _cleanupHandler(db);
    assert.equal(batchDeleted.length, 3, 'All three expired docs should be deleted');
    assert.deepEqual(batchDeleted.sort(), ['old-key-1', 'old-key-2', 'old-key-3']);
  });

  test('returns null after a successful batch delete', async () => {
    const docs = [{ id: 'k1', ref: makeDocRef('k1') }];
    const db = makeCleanupDb(docs, []);
    const result = await _cleanupHandler(db);
    assert.equal(result, null);
  });
});
