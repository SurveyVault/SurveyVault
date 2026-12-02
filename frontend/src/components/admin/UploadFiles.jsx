import { useState, useRef, useCallback } from "react";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { storage, db } from "../../services/firebase";
import { fileMetadata } from "../../services/storageMetadata";

const ALLOWED_EXTS = ["pdf", "dwg", "dxf", "csv", "kml", "docx", "jpg", "jpeg", "png"];
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

function getFileIcon(ext) {
  const icons = {
    pdf:  { bg: "bg-red-50",    text: "text-red-600",    label: "PDF"  },
    dwg:  { bg: "bg-blue-50",   text: "text-blue-600",   label: "DWG"  },
    dxf:  { bg: "bg-indigo-50", text: "text-indigo-600", label: "DXF"  },
    csv:  { bg: "bg-green-50",  text: "text-green-600",  label: "CSV"  },
    kml:  { bg: "bg-teal-50",   text: "text-teal-600",   label: "KML"  },
    docx: { bg: "bg-sky-50",    text: "text-sky-600",    label: "DOCX" },
    jpg:  { bg: "bg-pink-50",   text: "text-pink-600",   label: "JPG"  },
    jpeg: { bg: "bg-pink-50",   text: "text-pink-600",   label: "JPG"  },
    png:  { bg: "bg-pink-50",   text: "text-pink-600",   label: "PNG"  },
  };
  return icons[ext] || { bg: "bg-slate-50", text: "text-slate-500", label: ext?.toUpperCase() || "FILE" };
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * UploadFiles — Admin file upload component.
 * Props:
 *   clientId   {string}  – client UID
 *   adminUid   {string}  – current admin UID (for ownership tracking)
 *   adminName  {string}  – current admin display name
 *   onUploaded {fn}      – callback after each successful upload
 */
export default function UploadFiles({ clientId, onUploaded, adminUid, adminName }) {
  const [files, setFiles] = useState([]); // { file, ext, progress, status, error, url }
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const addFiles = useCallback((incoming) => {
    const validated = Array.from(incoming).map((file) => {
      const ext = file.name.split(".").pop().toLowerCase();
      let error = null;
      if (!ALLOWED_EXTS.includes(ext)) error = `".${ext}" not supported`;
      else if (file.size > MAX_FILE_SIZE) error = "File exceeds 50 MB";
      return { file, ext, progress: 0, status: error ? "error" : "pending", error, url: null };
    });
    setFiles((prev) => [...prev, ...validated]);
  }, []);

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragging(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  const uploadAll = async () => {
    const pending = files.filter((f) => f.status === "pending");
    if (!pending.length) return;

    for (const item of pending) {
      const idx = files.findIndex((f) => f.file === item.file);

      try {
        setFiles((prev) =>
          prev.map((f, i) => (i === idx ? { ...f, status: "uploading" } : f))
        );

        const storagePath = `clients/${clientId}/${Date.now()}_${item.file.name}`;
        const storageRef  = ref(storage, storagePath);

        let uploadData = item.file;
        try {
          if (item.file.arrayBuffer) {
            uploadData = await item.file.arrayBuffer();
          } else {
            uploadData = new Blob([item.file], { type: item.file.type || 'application/octet-stream' });
          }
        } catch (e) {
          console.warn('Fallback file conversion failed', e);
        }

        const task = uploadBytesResumable(storageRef, uploadData, {
          contentType: item.file.type || 'application/octet-stream',
          ...fileMetadata(clientId, "admin", adminUid || ""),
        });

        await new Promise((resolve, reject) => {
          task.on(
            "state_changed",
            (snap) => {
              const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
              setFiles((prev) =>
                prev.map((f, i) => (i === idx ? { ...f, progress: pct } : f))
              );
            },
            (err) => {
              setFiles((prev) =>
                prev.map((f, i) =>
                  i === idx ? { ...f, status: "error", error: err?.message || "Upload failed" } : f
                )
              );
              reject(err);
            },
            async () => {
              try {
                const url = await getDownloadURL(task.snapshot.ref);

                await addDoc(collection(db, "files"), {
                  client_id:        clientId,
                  url,
                  file_name:        item.file.name,
                  file_type:        item.ext,
                  mime_type:        item.file.type || "",
                  size:             item.file.size,
                  timestamp:        serverTimestamp(),
                  storage_path:     storagePath,
                  uploaded_by:      "admin",
                  uploadedBy:       "admin",
                  uploaded_by_uid:  adminUid  || "",
                  uploaded_by_name: adminName || "Admin",
                  status:           "approved",
                });

                setFiles((prev) =>
                  prev.map((f, i) =>
                    i === idx ? { ...f, status: "done", url, progress: 100 } : f
                  )
                );
                resolve();
              } catch (err) {
                setFiles((prev) =>
                  prev.map((f, i) =>
                    i === idx ? { ...f, status: "error", error: err?.message || "Upload failed" } : f
                  )
                );
                reject(err);
              }
            }
          );
        });
        onUploaded?.();
      } catch (err) {
        console.error("Upload failed:", err);
        setFiles((prev) =>
          prev.map((f, i) =>
            i === idx ? { ...f, status: "error", error: err?.message || "Upload failed" } : f
          )
        );
      } finally {
        setFiles((prev) =>
          prev.map((f, i) =>
            i === idx && f.status === "uploading"
              ? { ...f, status: "error", error: "Upload did not complete" }
              : f
          )
        );
      }
    }
  };

  const remove = (idx) =>
    setFiles((prev) => prev.filter((_, i) => i !== idx));

  const pendingCount = files.filter((f) => f.status === "pending").length;
  const doneCount    = files.filter((f) => f.status === "done").length;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-base font-semibold text-slate-800">Upload Files</h3>
          <p className="text-xs text-slate-400 mt-0.5">PDF, DWG, DXF, CSV, KML, DOCX, Images · max 50 MB</p>
        </div>
        {pendingCount > 0 && (
          <button
            onClick={uploadAll}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-sm font-semibold rounded-xl transition-all duration-150 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
            </svg>
            Upload {pendingCount} file{pendingCount > 1 ? "s" : ""}
          </button>
        )}
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-200
          ${dragging
            ? "border-blue-400 bg-blue-50 scale-[1.01]"
            : "border-slate-200 bg-slate-50 hover:border-blue-300 hover:bg-blue-50/40"
          }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.dwg,.dxf,.csv,.kml,.docx,.jpg,.jpeg,.png"
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
        <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
          </svg>
        </div>
        <p className="text-sm font-medium text-slate-600">
          {dragging ? "Drop files here" : "Drag & drop or click to browse"}
        </p>
        <p className="text-xs text-slate-400 mt-1">Multiple files supported</p>
      </div>

      {/* File list */}
      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          {doneCount > 0 && (
            <p className="text-xs font-medium text-green-600 px-1">
              ✓ {doneCount} file{doneCount > 1 ? "s" : ""} uploaded successfully
            </p>
          )}
          {files.map((item, idx) => {
            const icon = getFileIcon(item.ext);
            return (
              <div key={idx} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className={`w-10 h-10 rounded-lg ${icon.bg} flex items-center justify-center flex-shrink-0`}>
                  <span className={`text-[10px] font-bold ${icon.text}`}>{icon.label}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{item.file.name}</p>
                  <p className="text-xs text-slate-400">{formatBytes(item.file.size)}</p>
                  {item.status === "uploading" && (
                    <div className="mt-1.5">
                      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full transition-all duration-300" style={{ width: `${item.progress}%` }} />
                      </div>
                      <p className="text-[11px] text-blue-500 mt-0.5">{item.progress}%</p>
                    </div>
                  )}
                  {item.status === "error" && <p className="text-xs text-red-500 mt-0.5">{item.error}</p>}
                  {item.status === "done"  && <p className="text-xs text-green-600 mt-0.5 font-medium">Uploaded ✓</p>}
                </div>
                {item.status === "done" ? (
                  <div className="w-7 h-7 rounded-lg bg-green-100 flex items-center justify-center flex-shrink-0">
                    <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/>
                    </svg>
                  </div>
                ) : item.status === "uploading" ? (
                  <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                    <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"/>
                  </div>
                ) : (
                  <button onClick={() => remove(idx)} className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-red-50 flex items-center justify-center flex-shrink-0 transition-colors">
                    <svg className="w-4 h-4 text-slate-400 hover:text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
