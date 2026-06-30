import { useState } from "react";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../services/firebase";
import { useNavigate } from "react-router-dom";

const STATUS_CONFIG = {
  pending:   { label: "Pending",   bg: "bg-orange-50", text: "text-orange-700", dot: "bg-orange-500" },
  contacted: { label: "Contacted", bg: "bg-blue-50",   text: "text-blue-700",   dot: "bg-blue-500"   },
  converted: { label: "Converted", bg: "bg-green-50",  text: "text-green-700",  dot: "bg-green-500"  },
  rejected:  { label: "Rejected",  bg: "bg-red-50",    text: "text-red-700",    dot: "bg-red-500"    },
};

const SERVICE_ICONS = {
  "Land Survey":         "📐",
  "Construction Survey": "🏗️",
  "GPS Mapping":         "🛰️",
  "Drone Survey":        "🚁",
  "Boundary Marking":    "🗺️",
  "Document Processing": "📄",
};

export default function ServiceRequestCard({ request, onStatusChange }) {
  const navigate   = useNavigate();
  const [loading, setLoading]       = useState(null); // action key
  const [expanded, setExpanded]     = useState(false);

  const cfg = STATUS_CONFIG[request.status] || STATUS_CONFIG.pending;
  const icon = SERVICE_ICONS[request.service_type] || "📋";

  const createdAt = request.created_at?.toDate?.()?.toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }) || "—";

  const updateStatus = async (newStatus, actionKey) => {
    if (loading) return;
    setLoading(actionKey);
    try {
      await updateDoc(doc(db, "service_requests", request.request_id), {
        status: newStatus,
        updated_at: serverTimestamp(),
      });
      onStatusChange?.(request.request_id, newStatus);
    } catch (err) {
      console.error("Failed to update request:", err);
    } finally {
      setLoading(null);
    }
  };

  const handleConvert = () => {
    // Navigate to client profile with prefilled invoice data
    navigate(`/admin/clients/${request.client_id}`, {
      state: {
        openInvoice: true,
        prefillData: {
          description: `${request.service_type} - Service Request`,
          from_request: request.request_id,
        },
      },
    });
  };

  const isTerminal = request.status === "converted" || request.status === "rejected";

  return (
    <div className={`bg-white rounded-2xl border shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden
      ${request.status === "pending" ? "border-orange-100" : "border-slate-100"}`}
    >
      {/* Priority stripe for pending */}
      {request.status === "pending" && (
        <div className="h-0.5 w-full bg-gradient-to-r from-orange-400 to-amber-400"/>
      )}

      <div className="p-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-xl flex-shrink-0">
              {icon}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-800 leading-tight">
                {request.service_type || "Service Request"}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">{createdAt}</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold flex-shrink-0 ${cfg.bg} ${cfg.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`}/>
            {cfg.label}
          </span>
        </div>

        {/* Client info */}
        <div className="flex items-center gap-3 mb-3 px-3 py-2.5 bg-slate-50 rounded-xl">
          <div className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-3.5 h-3.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-slate-700 truncate">{request.client_name}</p>
            <p className="text-xs text-slate-400">{request.phone}</p>
          </div>
          
            href={`tel:${request.phone}`}
            onClick={(e) => e.stopPropagation()}
            className="w-7 h-7 rounded-lg bg-green-100 flex items-center justify-center flex-shrink-0 hover:bg-green-200 transition-colors"
            title="Call client"
          <a>
            <svg className="w-3.5 h-3.5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/>
            </svg>
          </a>
        </div>

        {/* Message (expandable) */}
        {request.message && (
          <div className="mb-4">
            <button
              onClick={() => setExpanded((p) => !p)}
              className="w-full text-left"
            >
              <p className={`text-xs text-slate-500 leading-relaxed ${!expanded ? "line-clamp-2" : ""}`}>
                {request.message}
              </p>
              {request.message.length > 100 && (
                <span className="text-xs text-blue-500 font-medium mt-0.5 block">
                  {expanded ? "Show less" : "Read more"}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Action buttons */}
        {!isTerminal && (
          <div className="grid grid-cols-2 gap-2">
            {request.status === "pending" && (
              <button
                onClick={() => updateStatus("contacted", "contact")}
                disabled={!!loading}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 active:scale-95 text-blue-700 text-xs font-semibold transition-all disabled:opacity-50"
              >
                {loading === "contact" ? (
                  <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"/>
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/>
                  </svg>
                )}
                Mark Contacted
              </button>
            )}

            <button
              onClick={handleConvert}
              disabled={!!loading}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-green-50 hover:bg-green-100 active:scale-95 text-green-700 text-xs font-semibold transition-all disabled:opacity-50"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
              To Invoice
            </button>

            <button
              onClick={() => updateStatus("rejected", "reject")}
              disabled={!!loading}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 active:scale-95 text-red-700 text-xs font-semibold transition-all disabled:opacity-50
                ${request.status === "pending" ? "col-span-2" : "col-span-1"}`}
            >
              {loading === "reject" ? (
                <div className="w-3.5 h-3.5 border-2 border-red-600 border-t-transparent rounded-full animate-spin"/>
              ) : (
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
                </svg>
              )}
              Reject
            </button>
          </div>
        )}

        {/* Terminal state notice */}
        {isTerminal && (
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium
            ${request.status === "converted" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {request.status === "converted"
                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/>
                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>}
            </svg>
            {request.status === "converted" ? "Converted to Invoice" : "Request Rejected"}
          </div>
        )}

        {/* View client link */}
        <button
          onClick={() => navigate(`/admin/clients/${request.client_id}`)}
          className="w-full mt-2 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-700 text-xs font-medium transition-all flex items-center justify-center gap-1.5"
        >
          View Client Profile
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/>
          </svg>
        </button>
      </div>
    </div>
  );
}
