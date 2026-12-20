import { useState, useRef, useEffect } from 'react';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { collection, addDoc, query, where, onSnapshot, serverTimestamp, deleteDoc, doc } from 'firebase/firestore';
import { storage, db } from '../../services/firebase';
import { createNotification } from '../../services/notificationService';
import { fileMetadata } from '../../services/storageMetadata';
import { compressImageFile } from '../../utils/compressImage';

export const DOCUMENT_CATEGORIES = [
  { id: 'site_plan_dwg',  label: 'SITE PLAN / TOPO PLAN / LAYOUT PLAN (DWG)',      accepts: '.dwg,.dxf',                                                           badge: 'SITE PLAN',    color: 'blue'   },
  { id: 'site_plan_pdf',  label: 'SITE PLAN / TOPO PLAN / LAYOUT PLAN (PDF)',       accepts: '.pdf',                                                                 badge: 'SITE PLAN',    color: 'blue'   },
  { id: 'ownership',      label: 'OWNERSHIP DOCUMENTS',                              accepts: '.pdf,.doc,.docx,.jpg,.jpeg,.png',                                       badge: 'OWNERSHIP',    color: 'purple' },
  { id: 'main_doc',       label: 'MAIN DOCUMENT',                                    accepts: '.pdf,.doc,.docx,.jpg,.jpeg,.png',                                       badge: 'MAIN DOC',     color: 'slate'  },
  { id: 'link_doc',       label: 'LINK DOCUMENT',                                    accepts: '.pdf,.doc,.docx,.jpg,.jpeg,.png',                                       badge: 'LINK DOC',     color: 'slate'  },
  { id: 'encumbrance',    label: 'ENCUMBRANCE CERTIFICATE [FORM-15]',                accepts: '.pdf,.jpg,.jpeg,.png',                                                  badge: 'EC FORM-15',   color: 'orange' },
  { id: 'market_value',   label: 'MARKET VALUE CERTIFICATE',                         accepts: '.pdf,.jpg,.jpeg,.png',                                                  badge: 'MV CERT',      color: 'green'  },
  { id: 'lcc',            label: 'LAND CONVERSION CERTIFICATE (LCC)',                accepts: '.pdf,.jpg,.jpeg,.png',                                                  badge: 'LCC',          color: 'teal'   },
  { id: 'indemnity',      label: 'INDEMNITY BOND',                                   accepts: '.pdf,.jpg,.jpeg,.png',                                                  badge: 'INDEMNITY',    color: 'red'    },
  { id: 'road_widening',  label: 'ROAD WIDENING UNDERTAKING',                        accepts: '.pdf,.jpg,.jpeg,.png',                                                  badge: 'ROAD WIDE.',   color: 'amber'  },
  { id: 'noc_defense',    label: 'NOC FROM DEFENSE AUTHORITY',                       accepts: '.pdf,.jpg,.jpeg,.png',                                                  badge: 'NOC DEFENSE',  color: 'indigo' },
  { id: 'noc_airport',    label: 'NOC FROM AIRPORT AUTHORITY',                       accepts: '.pdf,.jpg,.jpeg,.png',                                                  badge: 'NOC AIRPORT',  color: 'cyan'   },
  { id: 'other',          label: 'OTHER DOCUMENT (INCLUDING VIDEO)',                  accepts: '.pdf,.doc,.docx,.jpg,.jpeg,.png,video/mp4,video/quicktime',             badge: 'OTHER',        color: 'slate'  },
];

const BADGE_COLORS = {
  blue:    'bg-blue-100 text-blue-700 border-blue-200',
  purple:  'bg-purple-100 text-purple-700 border-purple-200',
  slate:   'bg-slate-100 text-slate-700 border-slate-200',
  orange:  'bg-orange-100 text-orange-700 border-orange-200',
  green:   'bg-green-100 text-green-700 border-green-200',
  teal:    'bg-teal-100 text-teal-700 border-teal-200',
  red:     'bg-red-100 text-red-700 border-red-200',
  amber:   'bg-amber-100 text-amber-700 border-amber-200',
  indigo:  'bg-indigo-100 text-indigo-700 border-indigo-200',
  cyan:    'bg-cyan-100 text-cyan-700 border-cyan-200',
  emerald: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function friendlyMimeType(raw) {
  if (!raw) return '';
  const map = {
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
  };
  if (map[raw]) return map[raw];
  // Extension-like: pdf → PDF Document
  const ext = raw.split('/').pop()?.split('.').pop()?.toUpperCase();
  return ext ? `${ext} File` : raw;
}

/**
 * DocumentManager
 * Props:
 *   clientId  {string}  – Firestore uid of the client
 *   readOnly  {boolean} – hide upload button (default: false)
 *   isAdmin   {boolean} – admin mode: shows all files, can delete anything (default: false)
 *   currentUserId {string} – UID of the currently logged-in user (for delete permission check)
 */
export default function DocumentManager({ clientId, readOnly = false, isAdmin = false, currentUserId }) {
  const [files, setFiles]         = useState([]);
  const [uploading, setUploading] = useState({});
  const fileInputRef              = useRef(null);
  const [activeCategory, setActiveCategory] = useState(null);

  useEffect(() => {
    if (!clientId) return;
    const q = query(collection(db, 'files'), where('client_id', '==', clientId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setFiles(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsubscribe();
  }, [clientId]);

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file || !activeCategory) return;
    e.target.value = null;

    const prepared = await compressImageFile(file);
    const ext      = (prepared.name || file.name).split('.').pop().toLowerCase();
    const catId    = activeCategory;

    setUploading(prev => ({ ...prev, [catId]: { progress: 0, file: prepared.name } }));

    try {
      // Timestamp-prefixed filename prevents overwrites
      const safeName   = `${Date.now()}_${prepared.name}`;
      const storageRef = ref(storage, `clients/${clientId}/${catId}_${safeName}`);
      
      let uploadData = prepared;
      try {
        if (prepared.arrayBuffer) {
          uploadData = await prepared.arrayBuffer();
        } else {
          uploadData = new Blob([prepared], { type: prepared.type || 'application/octet-stream' });
        }
      } catch (e) {
        console.warn('Fallback file conversion failed', e);
      }

      const task       = uploadBytesResumable(storageRef, uploadData, {
        contentType: prepared.type || 'application/octet-stream',
        ...fileMetadata(clientId, isAdmin ? 'admin' : 'client', currentUserId || clientId),
      });

      task.on('state_changed',
        (snap) => {
          const progress = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
          setUploading(prev => ({ ...prev, [catId]: { ...prev[catId], progress } }));
        },
        (error) => {
          console.error(error);
          setUploading(prev => { const n = { ...prev }; delete n[catId]; return n; });
          alert('Upload failed: ' + error.message);
        },
        async () => {
          try {
            const url = await getDownloadURL(task.snapshot.ref);

            // Determine version number for this category
            const catFiles     = files.filter(f => f.category === catId);
            const versionNumber = catFiles.length + 1;

            await addDoc(collection(db, 'files'), {
              client_id:        clientId,
              category:         catId,
              url,
              file_name:        prepared.name,
              file_type:        ext,
              mime_type:        prepared.type || '',
              size:             prepared.size,
              timestamp:        serverTimestamp(),
              storage_path:     task.snapshot.ref.fullPath,
              // ── Ownership fields (BUG FIX) ──────────────────────────────
              uploaded_by:      isAdmin ? 'admin' : 'client',
              uploadedBy:       isAdmin ? 'admin' : 'client',   // legacy compat
              uploaded_by_uid:  currentUserId || clientId,
              // ── Version tracking ─────────────────────────────────────────
              version_number:   versionNumber,
            });

            await createNotification({ template: 'client_document_uploaded', category: catId });
          } finally {
            setUploading(prev => { const n = { ...prev }; delete n[catId]; return n; });
          }
        }
      );
    } catch (err) {
      console.error(err);
      setUploading(prev => { const n = { ...prev }; delete n[catId]; return n; });
    }
  };

  /**
   * Delete permission logic:
   *   Admin     → can delete anything
   *   Client    → can only delete their OWN uploads (uploaded_by === 'client')
   */
  const canDelete = (file) => {
    if (isAdmin) return true;
    // Client cannot delete admin-uploaded files
    const uploader = file.uploaded_by || file.uploadedBy;
    return uploader !== 'admin';
  };

  const handleDelete = async (fileDoc) => {
    if (!canDelete(fileDoc)) {
      alert('You cannot delete files uploaded by the admin.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this document?')) return;
    try {
      if (fileDoc.storage_path) {
        await deleteObject(ref(storage, fileDoc.storage_path));
      }
      await deleteDoc(doc(db, 'files', fileDoc.id));
    } catch (err) {
      console.error('Delete error:', err);
      alert('Could not delete file. It may have already been removed.');
    }
  };

  return (
    <div className="space-y-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        className="hidden"
        accept={activeCategory ? DOCUMENT_CATEGORIES.find(c => c.id === activeCategory)?.accepts : '*'}
      />

      {(() => {
        const activeCategories = [...DOCUMENT_CATEGORIES];
        const uploadedCatIds = [...new Set(files.map(f => f.category))];
        
        uploadedCatIds.forEach(catId => {
           if (!activeCategories.find(c => c.id === catId)) {
              activeCategories.push({ id: catId, label: catId, accepts: '*' });
           }
        });
        return activeCategories;
      })().map(category => {
        const categoryFiles = files
          .filter(f => f.category === category.id)
          .sort((a, b) => {
            const tA = a.timestamp?.toMillis ? a.timestamp.toMillis() : 0;
            const tB = b.timestamp?.toMillis ? b.timestamp.toMillis() : 0;
            return tA - tB; // oldest → lowest version number
          });
        const isUploading    = uploading[category.id];
        const badgeClass     = category.color ? BADGE_COLORS[category.color] : BADGE_COLORS.slate;

        if (categoryFiles.length === 0 && readOnly) return null;

        return (
          <div key={category.id}
            className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            {/* Category header row */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2 py-0.5 text-[10px] font-bold rounded border uppercase tracking-wide ${badgeClass}`}>
                  {category.badge}
                </span>
                <h4 className="text-xs font-semibold text-slate-700 leading-tight">
                  {category.label}
                </h4>
              </div>
              {!readOnly && (
                <button
                  onClick={() => {
                    setActiveCategory(category.id);
                    setTimeout(() => fileInputRef.current?.click(), 0);
                  }}
                  disabled={!!isUploading}
                  className="shrink-0 px-3 py-1.5 bg-amber-50 text-amber-600 hover:bg-amber-100 border border-amber-200 font-semibold text-[11px] rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  Upload
                </button>
              )}
            </div>

            {/* File list summary */}
            {categoryFiles.length > 0 ? (
              <div className="mt-3 p-3 bg-slate-50 border border-slate-100 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-800">{categoryFiles.length} File{categoryFiles.length !== 1 ? 's' : ''} Uploaded</p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-[11px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Latest Version: V{Math.max(...categoryFiles.map((f, i) => f.version_number || i + 1))}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Last Updated: {categoryFiles[categoryFiles.length - 1]?.timestamp?.toDate ? categoryFiles[categoryFiles.length - 1].timestamp.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Just now'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic mt-3">No document uploaded yet</p>
            )}

            {/* Upload progress */}
            {isUploading && (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full transition-all"
                    style={{ width: `${isUploading.progress}%` }} />
                </div>
                <span className="text-xs font-medium text-blue-600">{isUploading.progress}%</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
