'use strict';

const SEQUENTIAL_ID_KINDS = {
  client: { counterKey: 'client_seq_new', prefix: 'BLS', pad: 4, yearly: false },
  admin: { counterKey: 'admin_seq', prefix: 'ADM', pad: 3, yearly: false },
  subadmin: { counterKey: 'subadmin_seq', prefix: 'SUB', pad: 3, yearly: false },
  invoice: { counterKey: 'invoiceCount', prefix: 'INV', pad: 3, yearly: true },
  request: { counterKey: 'requestCount', prefix: 'REQ', pad: 3, yearly: true },
};

function buildSequentialId(kind, counterSnap, now = new Date()) {
  const config = SEQUENTIAL_ID_KINDS[kind];
  if (!config) {
    throw new Error(`Unknown sequential id kind: ${kind}`);
  }

  const year = now.getFullYear();
  const shortYear = String(year).slice(-2);
  const counterKey = config.yearly ? `${config.counterKey}_${year}` : config.counterKey;
  const current = counterSnap && counterSnap.exists
    ? Number(counterSnap.data()[counterKey] || 0)
    : 0;
  const count = (Number.isFinite(current) && current > 0 ? current : 0) + 1;
  const yearPart = config.yearly ? `${shortYear}-` : '';

  return {
    counterKey,
    count,
    id: `${config.prefix}-${yearPart}${String(count).padStart(config.pad, '0')}`,
  };
}

function buildInvoiceNumber(counterSnap, now = new Date()) {
  const result = buildSequentialId('invoice', counterSnap, now);
  return {
    counterKey: result.counterKey,
    count: result.count,
    invoiceNumber: result.id,
  };
}

module.exports = {
  SEQUENTIAL_ID_KINDS,
  buildSequentialId,
  buildInvoiceNumber,
};
