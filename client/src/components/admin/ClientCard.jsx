import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../../services/firebase";

const STATUS_CONFIG = {
  new:         { label: "New",         bg: "bg-slate-100",  text: "text-slate-600",  dot: "bg-slate-400"  },
  "in-progress":{ label: "In Progress", bg: "bg-blue-50",   text: "text-blue-700",   dot: "bg-blue-500"   },
  active:      { label: "Active",      bg: "bg-green-50",   text: "text-green-700",  dot: "bg-green-500"  },
  inactive:    { label: "Inactive",    bg: "bg-orange-50",  text: "text-orange-700", dot: "bg-orange-500" },
  blocked:     { label: "Blocked",     bg: "bg-red-50",     text: "text-red-700",    dot: "bg-red-500"    },
};

export default function ClientCard({ client }) {
  const navigate = useNavigate();
  const [updating, setUpdating] = useState(false);
  const cfg = STATUS_CONFIG[client.status] || STATUS_CONFIG.new;

  const initials = (client.name || "?")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const avatarColors = [
    "from-blue-500 to-indigo-600",
    "from-violet-500 to-purple-600",
    "from-emerald-500 to-teal-600",
    "from-orange-500 to-amber-600",
    "from-rose-500 to-pink-600",
  ];
  const colorIndex =
    (client.name?.charCodeAt(0) || 0) % avatarColors.length;
  const avatarColor = avatarColors[colorIndex];

  const handleBlock = async (e) => {
    e.stopPropagation();
    if (updating) return;
    const isBlocked = client.status === "blocked";
    const confirm = window.confirm(
      isBlocked
        ? `Unblock ${client.name}?`
        : `Block ${client.name}? They will lose all file access.`
    );
    if (!confirm) return;
    setUpdating(true);
    try {
      await updateDoc(doc(db, "users", client.uid), {
        status: isBlocked ? "inactive" : "blocked",
        ...(isBlocked ? {} : { blocked_at: new Date().toISOString() }),
      });
    } catch (err) {
      console.error(err);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div
      onClick={() => navigate(`/admin/clients/${client.uid}`)}
      className="group relative bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer overflow-hidden"
    >
      {/* Top accent bar */}
      <div className={`h-1 w-full ${cfg.dot} opacity-60`} />

      <div className="p-5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3 mb-4">
          {/* Avatar */}
          <div
            className={`w-12 h-12 rounded-xl bg-gradient-to-br ${avatarColor} flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-sm`}
          >
            {initials}
          </div>

          {/* Status badge */}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${cfg.bg} ${cfg.text}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
            {cfg.label}
          </span>
        </div>

        {/* Name */}
        <h3 className="font-semibold text-slate-800 text-base leading-tight mb-0.5 truncate">
          {client.name || "Unknown Client"}
        </h3>
        {client.name_telugu && (
          <p className="text-slate-400 text-xs mb-3">{client.name_telugu}</p>
        )}

        {/* Phone */}
        <div className="flex items-center gap-2 mb-4">
          <div className="w-7 h-7 rounded-lg bg-slate-50 flex items-center justify-center">
            <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/>
            </svg>
          </div>
          <span className="text-slate-600 text-sm font-medium">{client.phone || "—"}</span>
        </div>

        {/* Land details pill */}
        {client.land_details?.survey_no && (
          <div className="mb-4 px-3 py-2 bg-slate-50 rounded-xl">
            <p className="text-xs text-slate-400 mb-0.5">Survey No.</p>
            <p className="text-sm font-medium text-slate-700 truncate">
              {client.land_details.survey_no}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/admin/clients/${client.uid}`);
            }}
            className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-semibold transition-all duration-150"
          >
            View Profile
          </button>
          <button
            onClick={handleBlock}
            disabled={updating}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-95 disabled:opacity-50
              ${client.status === "blocked"
                ? "bg-green-50 text-green-700 hover:bg-green-100"
                : "bg-red-50 text-red-700 hover:bg-red-100"
              }`}
          >
            {updating ? "..." : client.status === "blocked" ? "Unblock" : "Block"}
          </button>
        </div>
      </div>
    </div>
  );
}
