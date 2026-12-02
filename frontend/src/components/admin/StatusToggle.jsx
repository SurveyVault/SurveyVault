import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../../services/firebase";

const STATUSES = [
  { value: "new",         label: "New",         color: "bg-slate-400",  ring: "ring-slate-300",  text: "text-slate-600"  },
  { value: "in-progress", label: "In Progress",  color: "bg-blue-500",   ring: "ring-blue-300",   text: "text-blue-700"   },
  { value: "active",      label: "Active",       color: "bg-green-500",  ring: "ring-green-300",  text: "text-green-700"  },
  { value: "inactive",    label: "Inactive",     color: "bg-orange-500", ring: "ring-orange-300", text: "text-orange-700" },
  { value: "blocked",     label: "Blocked",      color: "bg-red-500",    ring: "ring-red-300",    text: "text-red-700"    },
];

export default function StatusToggle({ clientId, currentStatus, onChanged }) {
  const [open, setOpen]       = useState(false);
  const [saving, setSaving]   = useState(false);

  const current = STATUSES.find((s) => s.value === currentStatus) || STATUSES[0];

  const handleSelect = async (status) => {
    if (status.value === currentStatus || saving) return;

    if (status.value === "blocked") {
      const ok = window.confirm(
        "Block this client? They will lose all file access and be scheduled for deletion in 15 days."
      );
      if (!ok) { setOpen(false); return; }
    }

    setSaving(true);
    setOpen(false);
    try {
      const payload = { status: status.value };
      if (status.value === "blocked") payload.blocked_at = new Date().toISOString();
      if (currentStatus === "blocked" && status.value !== "blocked") payload.blocked_at = null;
      await updateDoc(doc(db, "users", clientId), payload);
      onChanged?.(status.value);
    } catch (err) {
      console.error("StatusToggle error:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen((p) => !p)}
        disabled={saving}
        className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border-2 bg-white font-semibold text-sm transition-all duration-150 active:scale-95 disabled:opacity-60
          ${current.ring} ${current.text}`}
      >
        {saving ? (
          <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"/>
        ) : (
          <span className={`w-2.5 h-2.5 rounded-full ${current.color}`}/>
        )}
        {saving ? "Updating…" : current.label}
        {!saving && (
          <svg
            className={`w-4 h-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7"/>
          </svg>
        )}
      </button>

      {open && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
          />
          {/* Dropdown */}
          <div className="absolute top-full left-0 mt-2 z-20 bg-white rounded-2xl border border-slate-100 shadow-xl shadow-slate-200/60 py-1.5 min-w-[180px] overflow-hidden">
            {STATUSES.map((status) => {
              const isActive = status.value === currentStatus;
              return (
                <button
                  key={status.value}
                  onClick={() => handleSelect(status)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm font-medium transition-colors
                    ${isActive
                      ? "bg-slate-50 text-slate-500 cursor-default"
                      : "text-slate-700 hover:bg-slate-50 active:bg-slate-100"
                    }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${status.color}`}/>
                  {status.label}
                  {isActive && (
                    <svg className="w-3.5 h-3.5 ml-auto text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/>
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
