import { useState } from "react";

const FILE_CONFIG = {
  pdf:  { bg: "bg-red-50",    text: "text-red-600",    border: "border-red-100",   label: "PDF"  },
  dwg:  { bg: "bg-blue-50",   text: "text-blue-600",   border: "border-blue-100",  label: "DWG"  },
  dxf:  { bg: "bg-indigo-50", text: "text-indigo-600", border: "border-indigo-100",label: "DXF"  },
  csv:  { bg: "bg-green-50",  text: "text-green-600",  border: "border-green-100", label: "CSV"  },
  kml:  { bg: "bg-teal-50",   text: "text-teal-600",   border: "border-teal-100",  label: "KML"  },
  docx: { bg: "bg-sky-50",    text: "text-sky-600",    border: "border-sky-100",   label: "DOCX" },
};

function formatBytes(bytes) {
  if (!bytes) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(timestamp) {
  if (!timestamp?.seconds) return "—";
  return new Date(timestamp.seconds * 1000).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
}

// ── Locked file toast ─────────────────────────────────────────────────────────
function LockedToast({ reason, onDismiss }) {
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 bg-slate-800 text-white text-xs font-medium rounded-2xl shadow-xl flex items-center gap-3 max-w-sm w-full mx-4 animate-in">
      <svg className="w-4 h-4 text-orange-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
      </svg>
      <span className="flex-1">{reason}</span>
      <button onClick={onDismiss} className="flex-shrink-0 opacity-60 hover:opacity-100 transition-opacity">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12"/>
        </svg>
      </button>
    </div>
  );
}

export default function FileCard({ file, clientStatus }) {
  const [toast, setToast] = useState(null);

  const canView     = clientStatus === "active" || clientStatus === "in-progress";
  const canDownload = clientStatus === "active";

  // Don't render card at all for blocked/inactive/new
  if (!canView) return null;

  const ext    = (file.file_type || file.file_name?.split(".").pop() || "").toLowerCase();
  const config = FILE_CONFIG[ext] || { bg: "bg-slate-50", text: "text-slate-500", border: "border-slate-100", label: (ext || "FILE").toUpperCase() };
  const size   = formatBytes(file.size);
  const date   = formatDate(file.timestamp);
  const name   = file.file_name || `Project File.${ext}`;

  const handleDownloadBlocked = () => {
    setToast("Complete your payment to enable downloads. / డౌన్‌లోడ్ ఎనేబుల్ చేయడానికి పేమెంట్ పూర్తి చేయండి.");
    setTimeout(() => setToast(null), 4000);
  };

  const handleView = (e) => {
    // Prevent right-click context menu on view link
    e.currentTarget.addEventListener("contextmenu", (ce) => ce.preventDefault(), { once: true });
  };

  return (
    <>
      <div
        className={`group bg-white rounded-2xl border ${config.border} shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden`}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Top stripe */}
        <div className={`h-0.5 w-full ${config.bg} opacity-80`} />

        <div className="p-4 flex items-center gap-3">
          {/* File type badge */}
          <div className={`w-12 h-12 rounded-xl ${config.bg} border ${config.border} flex items-center justify-center flex-shrink-0`}>
            <span className={`text-[11px] font-black ${config.text}`}>{config.label}</span>
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <p
              className="text-sm font-semibold text-slate-700 truncate"
              title={name}
            >
              {name}
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="text-xs text-slate-400">{date}</p>
              {size && (
                <>
                  <span className="w-1 h-1 rounded-full bg-slate-200" />
                  <p className="text-xs text-slate-400">{size}</p>
                </>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* View */}
            {canView ? (
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer noopener"
                onClick={handleView}
                className="w-9 h-9 rounded-xl bg-blue-50 hover:bg-blue-100 active:scale-90 flex items-center justify-center transition-all duration-150"
                title="View / చూడండి"
              >
                <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                </svg>
              </a>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center" title="View locked">
                <svg className="w-4 h-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                </svg>
              </div>
            )}

            {/* Download */}
            {canDownload ? (
              <a
                href={file.url}
                download={name}
                className="w-9 h-9 rounded-xl bg-green-50 hover:bg-green-100 active:scale-90 flex items-center justify-center transition-all duration-150"
                title="Download / డౌన్‌లోడ్"
              >
                <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
                </svg>
              </a>
            ) : (
              <button
                onClick={handleDownloadBlocked}
                className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-orange-50 flex items-center justify-center transition-all duration-150 active:scale-90"
                title="Download locked — payment required"
              >
                <svg className="w-4 h-4 text-slate-300 group-hover:text-orange-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* In-progress access notice */}
        {clientStatus === "in-progress" && (
          <div className="px-4 pb-3">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-orange-50 rounded-lg border border-orange-100">
              <svg className="w-3 h-3 text-orange-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd"/>
              </svg>
              <p className="text-[10px] text-orange-600 font-medium">
                Pay balance to enable download / డౌన్‌లోడ్ కోసం బ్యాలెన్స్ చెల్లించండి
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Toast notification */}
      {toast && <LockedToast reason={toast} onDismiss={() => setToast(null)} />}
    </>
  );
}
