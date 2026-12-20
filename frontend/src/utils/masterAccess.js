const MASTER_IDS = new Set(['ADM-001', 'MASTER-ADMIN']);
const MASTER_PHONES = new Set(['9494466849']);

function last10(phone) {
  return String(phone || '').replace(/\D/g, '').slice(-10);
}

export function isMasterAdmin(user) {
  if (!user) return false;
  if (user.role === 'subadmin' || user.role === 'client') return false;
  if (user.role === 'master_admin') return true;
  if (MASTER_IDS.has(String(user.client_id || ''))) return true;
  if (MASTER_PHONES.has(last10(user.phone))) return true;
  return false;
}