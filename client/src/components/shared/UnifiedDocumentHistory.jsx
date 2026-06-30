import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, deleteDoc, doc } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import { db, storage } from '../../services/firebase';
import { friendlyMimeType } from '../../utils/helpers';

function formatBytes(bytes) {
  if (!bytes) return null;
  if (bytes < 1024)    return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

/**
 * UnifiedDocumentHistory
 * Shows all files for a client in chronological timeline order.
 * isAdmin prop: if true, admin can delete any file.
 */
export default function UnifiedDocumentHistory({ clientId, isAdmin = false }) {
  const [files, setFiles]     = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientId) return;
    const q = query(
      collection(db, 'files'),
      where('client_id', '==', clientId)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const tA = a.timestamp?.toMillis ? a.timestamp.toMillis() : 0;
          const tB = b.timestamp?.toMillis ? b.timestamp.toMillis() : 0;
          return tB - tA;
        });
      setFiles(docs);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [clientId]);

  const handleDelete = async (file) => {
    if (!window.confirm('Delete this file permanently?')) return;
    try {
      if (file.storage_path) {
        await deleteObject(ref(storage, file.storage_path));
      }
      await deleteDoc(doc(db, 'files', file.id));
    } catch (err) {
      console.error('Delete error:', err);
      alert('Could not delete file.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-3 mt-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-16 bg-slate-100 rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50 mt-4">
        <div className="text-3xl mb-2">📂</div>
        <p className="text-slate-500 font-medium">No documents have been uploaded yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 mt-4">
      {files.map((file) => {
        const uploader    = file.uploaded_by || file.uploadedBy || 'client';
        const isAdminFile = uploader === 'admin';

        // Color theme per uploader
        const theme = isAdminFile
          ? {
              bg:         'bg-blue-50',
              border:     'border-blue-100',
              iconBg:     'bg-blue-100',
              iconText:   'text-blue-600',
              link:       'text-blue-700 hover:text-blue-900',
              badgeBg:    'bg-blue-100',
              badgeText:  'text-blue-800',
              badgeBorder:'border-blue-200',
              label:      'ADMIN UPLOAD',
            }
          : {
              bg:         'bg-emerald-50',
              border:     'border-emerald-100',
              iconBg:     'bg-emerald-100',
              iconText:   'text-emerald-600',
              link:       'text-emerald-700 hover:text-emerald-900',
              badgeBg:    'bg-emerald-100',
              badgeText:  'text-emerald-800',
              badgeBorder:'border-emerald-200',
              label:      'CLIENT UPLOAD',
            };

        const typeLabel = friendlyMimeType(file.file_type || file.mime_type);
        const sizeLabel = formatBytes(file.size);

        return (
          <div key={file.id}
            className={`p-4 rounded-xl border ${theme.bg} ${theme.border} flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all hover:shadow-sm group`}>

            <div className="flex items-start gap-3">
              {/* Uploader icon */}
              <div className={`w-9 h-9 rounded-full ${theme.iconBg} flex items-center justify-center shrink-0 mt-0.5`}>
                {isAdminFile ? (
                  <svg className={`w-4 h-4 ${theme.iconText}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                ) : (
                  <svg className={`w-4 h-4 ${theme.iconText}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                )}
              </div>

              <div className="min-w-0">
                <a href={file.url} target="_blank" rel="noopener noreferrer"
                  className={`font-semibold text-sm hover:underline truncate block ${theme.link}`}>
                  {file.file_name}
                </a>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {/* Uploader badge */}
                  <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}>
                    {theme.label}
                  </span>
                  {/* Type — friendly, not raw MIME */}
                  <span className="text-[10px] text-slate-500 font-medium">{typeLabel}</span>
                  {/* Size */}
                  {sizeLabel && <span className="text-[10px] text-slate-400">{sizeLabel}</span>}
                  {/* Date */}
                  <span className="text-[10px] text-slate-400">
                    {file.timestamp?.toDate ? file.timestamp.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Just now'}
                  </span>
                  {/* Category */}
                  {file.category && (
                    <span className="text-[10px] text-slate-400 capitalize">
                      · {file.category.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* View */}
              <a href={file.url} target="_blank" rel="noopener noreferrer"
                className={`shrink-0 px-3 py-1.5 bg-white border shadow-sm font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 ${theme.border} ${theme.link} hover:bg-slate-50`}>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                View
              </a>
              {/* Admin delete button */}
              {isAdmin && (
                <button onClick={() => handleDelete(file)}
                  className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                  title="Delete file">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
