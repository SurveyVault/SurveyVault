export function buildAllocationPayload(kind, idempotencyKey) {
  return {
    kind,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  };
}
