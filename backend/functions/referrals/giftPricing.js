'use strict';

/**
 * Resolve the authoritative cost of a gift redemption.
 *
 * The client must never be trusted to supply `pointsRequired`: it is display
 * data and can be tampered with. The cost is always taken from the
 * admin-configured catalogue (`settings/referrals.gifts`).
 *
 * Behaviour:
 *  - A gift matching a configured gift (by id or name) is charged the
 *    server-configured `pointsRequired`.
 *  - An unrecognised gift is only allowed when no catalogue is configured, in
 *    which case it is a "Custom Request" costing 0 points and is reviewed by an
 *    admin via the gift_requests queue.
 *  - An unrecognised gift while a catalogue exists is rejected, so a client
 *    cannot claim a real gift for free by inventing a new name.
 *
 * @param {{ id?: string, name?: string }} gift
 * @param {Array<{ id?: string, name?: string, pointsRequired?: number|string }>} gifts
 * @returns {{ pointsRequired: number, name: string }}
 */
function resolveGiftCharge(gift, gifts) {
  if (!gift || !gift.name) {
    throw new Error('INVALID_ARGUMENT:Invalid gift.');
  }

  const catalogue = Array.isArray(gifts) ? gifts : [];
  const configured = catalogue.find((g) =>
    (gift.id && String(g.id) === String(gift.id)) ||
    (gift.name && String(g.name) === String(gift.name))
  );

  if (configured) {
    const pointsRequired = parseInt(configured.pointsRequired, 10);
    if (!Number.isFinite(pointsRequired) || pointsRequired < 0) {
      throw new Error('FAILED_PRECONDITION:Gift is misconfigured.');
    }
    return {
      pointsRequired,
      name: configured.name || gift.name,
    };
  }

  if (catalogue.length > 0) {
    throw new Error('INVALID_ARGUMENT:Unknown gift.');
  }

  return { pointsRequired: 0, name: gift.name };
}

module.exports = { resolveGiftCharge };
