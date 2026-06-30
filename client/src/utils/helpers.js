export const formatCurrency = (amount) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0);

export const formatDate = (ts) => {
  if (!ts) return '—';
  const date = ts?.toDate ? ts.toDate() : new Date(ts);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * Resolves various timestamp formats from Firestore into a comparable numeric value (milliseconds).
 * Falls back to Date.now() to prevent items from disappearing while serverTimestamp is pending.
 */
export const resolveTimestamp = (doc) => {
  if (!doc) return 0;
  const ts = doc.created_at || doc.createdAt || doc.updated_at || doc.updatedAt || doc.timestamp;
  if (!ts) return Date.now();
  if (ts.toMillis) return ts.toMillis();
  if (ts.seconds) return ts.seconds * 1000;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'number') return ts;
  return Date.now();
};

export const getStatusConfig = (status) => {
  const map = {
    active:        { label: 'Active',       labelTe: 'యాక్టివ్',      color: 'text-emerald-400', bg: 'bg-emerald-400/10', border: 'border-emerald-400/20', dot: 'bg-emerald-400' },
    'in-progress': { label: 'In Progress',  labelTe: 'జరుగుతోంది',    color: 'text-blue-400',    bg: 'bg-blue-400/10',    border: 'border-blue-400/20',    dot: 'bg-blue-400' },
    inactive:      { label: 'Inactive',     labelTe: 'నిష్క్రియ',      color: 'text-amber-400',   bg: 'bg-amber-400/10',   border: 'border-amber-400/20',   dot: 'bg-amber-400' },
    blocked:       { label: 'Blocked',      labelTe: 'నిరోధించబడింది', color: 'text-red-400',     bg: 'bg-red-400/10',     border: 'border-red-400/20',     dot: 'bg-red-400' },
    new:           { label: 'New',          labelTe: 'కొత్త',           color: 'text-slate-400',   bg: 'bg-slate-400/10',   border: 'border-slate-400/20',   dot: 'bg-slate-400' },
  };
  return map[status] || map['new'];
};

export const FILE_TYPE_CONFIG = {
  pdf:  { color: 'text-red-600',    bg: 'bg-red-100',    icon: '📄', label: 'PDF Document' },
  dwg:  { color: 'text-blue-600',   bg: 'bg-blue-100',   icon: '📐', label: 'DWG File' },
  dxf:  { color: 'text-cyan-600',   bg: 'bg-cyan-100',   icon: '📏', label: 'DXF File' },
  csv:  { color: 'text-green-600',  bg: 'bg-green-100',  icon: '📊', label: 'CSV File' },
  kml:  { color: 'text-amber-600',  bg: 'bg-amber-100',  icon: '🗺️', label: 'KML File' },
  docx: { color: 'text-indigo-600', bg: 'bg-indigo-100', icon: '📝', label: 'Word Document' },
  jpg:  { color: 'text-pink-600',   bg: 'bg-pink-100',   icon: '🖼️', label: 'JPEG Image' },
  jpeg: { color: 'text-pink-600',   bg: 'bg-pink-100',   icon: '🖼️', label: 'JPEG Image' },
  png:  { color: 'text-pink-600',   bg: 'bg-pink-100',   icon: '🖼️', label: 'PNG Image' },
  mp4:  { color: 'text-violet-600', bg: 'bg-violet-100', icon: '🎬', label: 'MP4 Video' },
};

/**
 * Convert raw MIME type or file extension to a user-friendly label.
 * e.g. "application/pdf" → "PDF Document"
 */
export const friendlyMimeType = (raw) => {
  if (!raw) return 'File';
  const mimeMap = {
    'application/pdf': 'PDF Document',
    'application/msword': 'Word Document',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word Document',
    'text/csv': 'CSV File',
    'application/octet-stream': 'Binary File',
    'image/png': 'PNG Image',
    'image/jpeg': 'JPEG Image',
    'image/jpg': 'JPEG Image',
    'video/mp4': 'MP4 Video',
    'video/quicktime': 'MOV Video',
    'image/gif': 'GIF Image',
    'image/webp': 'WebP Image',
  };
  if (mimeMap[raw]) return mimeMap[raw];
  // Try extension approach (e.g. "pdf" → look up FILE_TYPE_CONFIG)
  const ext = raw.split('/').pop()?.split('.').pop()?.toLowerCase();
  if (ext && FILE_TYPE_CONFIG[ext]) return FILE_TYPE_CONFIG[ext].label;
  return ext ? `${ext.toUpperCase()} File` : 'File';
};