import { useState } from "react";
import { initializePayment } from "../../services/paymentService";
import { useAuth } from "../../hooks/useAuth";

const STATUS_CONFIG = {
  paid:    { bg: "bg-green-50",  text: "text-green-700",  border: "border-green-200",  label: "Paid",    labelTelugu: "చెల్లించబడింది" },
  partial: { bg: "bg-blue-50",   text: "text-blue-700",   border: "border-blue-200",   label: "Partial", labelTelugu: "పాక్షిక"        },
  pending: { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200", label: "Pending", labelTelugu: "పెండింగ్"       },
};

function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0,
  }).format(amount || 0);
}

function formatDate(ts) {
  if (!ts?.seconds) return "—";
  return new Date(ts.seconds * 1000).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
}

export default function InvoiceCard({ invoice }) {
  const { user, userProfile }   = useAuth();
  const [paying, setPaying]     = useState(false);
  const [payError, setPayError] = useState("");
  const [paySuccess, setPaySuccess] = useState(false);

  const isPaid    = invoice.status === "paid" || invoice.balance_due === 0;
  const isPartial = invoice.status === "partial";
  const st        = STATUS_CONFIG[invoice.status] || STATUS_CONFIG.pending;

  const handlePayNow = async () => {
    setPayError("");
    setPaying(true);
    try {
      await initializePayment(
        { ...invoice, id: invoice.invoice_id },
        { uid: user.uid, name: userProfile?.name, phone: userProfile?.phone },
        () => {
          setPaySuccess(true);
          setPaying(false);
        }
      );
    } catch (err) {
      console.error(err);
      setPayError("Payment failed. Please try again.");
      setPaying(false);
    }
  };

  const handleDownload = () => {
    // Generate a simple printable invoice in a new tab
    const html = `
      <!DOCTYPE html><html><head><title>Invoice #${invoice.invoice_id?.slice(-6)?.toUpperCase()}</title>
      <style>body{font-family:sans-serif;max-width:500px;margin:40px auto;padding:20px;color:#1e293b}
      h1{color:#1e40af;margin-bottom:4px}p{margin:4px 0;color:#64748b}
      table{width:100%;border-collapse:collapse;margin:24px 0}
      td{padding:10px 0;border-bottom:1px solid #e2e8f0}
      .total{font-weight:700;font-size:1.1em;color:#1e40af}
      .badge{display:inline-block;padding:4px 12px;border-radius:99px;font-size:12px;font-weight:600}
      </style></head><body>
      <h1>BHARAT LAND SURVEYORS</h1>
      <p>Invoice #${invoice.invoice_id?.slice(-6)?.toUpperCase() || "—"}</p>
      <p>Date: ${formatDate(invoice.created_at)}</p>
      <p>Client: ${invoice.client_name || userProfile?.name || "—"}</p>
      <hr style="margin:20px 0;border:none;border-top:2px solid #e2e8f0"/>
      <p><strong>Description:</strong> ${invoice.description || "Survey Services"}</p>
      <table>
        <tr><td>Total Amount</td><td style="text-align:right">${formatINR(invoice.total_amount)}</td></tr>
        <tr><td>Advance Paid</td><td style="text-align:right">${formatINR(invoice.advance_paid)}</td></tr>
        <tr><td class="total">Balance Due</td><td class="total" style="text-align:right">${formatINR(invoice.balance_due)}</td></tr>
      </table>
      <p>Status: <span class="badge" style="background:${isPaid ? "#dcfce7" : "#fff7ed"};color:${isPaid ? "#15803d" : "#c2410c"}">${st.label}</span></p>
      ${invoice.notes ? `<p style="margin-top:16px;font-style:italic;color:#94a3b8">Note: ${invoice.notes}</p>` : ""}
      <p style="margin-top:32px;font-size:11px;color:#cbd5e1">Thank you for choosing BHARAT LAND SURVEYORS</p>
      <script>window.onload=()=>window.print()</script>
      </body></html>`;
    const win = window.open("", "_blank");
    win?.document.write(html);
    win?.document.close();
  };

  if (paySuccess) {
    return (
      <div className="bg-white rounded-2xl border border-green-200 shadow-sm p-6 flex flex-col items-center text-center gap-4">
        <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
          <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/>
          </svg>
        </div>
        <div>
          <p className="text-base font-bold text-green-800">Payment Successful!</p>
          <p className="text-sm text-green-600 mt-0.5">పేమెంట్ విజయవంతమైంది!</p>
          <p className="text-xs text-slate-400 mt-2">Your account status has been updated.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all duration-200 hover:shadow-md
      ${isPaid ? "border-green-100" : "border-slate-100"}`}
    >
      {/* Top accent */}
      <div className={`h-1 w-full ${isPaid ? "bg-green-400" : isPartial ? "bg-blue-400" : "bg-orange-400"}`} />

      <div className="p-5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                </svg>
              </div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                #{invoice.invoice_id?.slice(-6)?.toUpperCase() || "—"}
              </p>
            </div>
            <p className="text-sm font-semibold text-slate-800 truncate">
              {invoice.description || "Survey Services"}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">{formatDate(invoice.created_at)}</p>
          </div>

          {/* Status */}
          <div className={`flex-shrink-0 px-3 py-1.5 rounded-xl border ${st.bg} ${st.border}`}>
            <p className={`text-xs font-bold ${st.text}`}>{st.label}</p>
            <p className={`text-[10px] ${st.text} opacity-70`}>{st.labelTelugu}</p>
          </div>
        </div>

        {/* Amount breakdown */}
        <div className="space-y-2 mb-4">
          {[
            { label: "Total Amount",  labelT: "మొత్తం",       value: formatINR(invoice.total_amount),  highlight: false },
            { label: "Advance Paid",  labelT: "అడ్వాన్స్",   value: formatINR(invoice.advance_paid),  highlight: false },
          ].map(({ label, labelT, value }) => (
            <div key={label} className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-xl">
              <div>
                <p className="text-xs font-medium text-slate-600">{label}</p>
                <p className="text-[10px] text-slate-400">{labelT}</p>
              </div>
              <p className="text-sm font-semibold text-slate-700">{value}</p>
            </div>
          ))}

          {/* Balance — highlighted */}
          <div className={`flex items-center justify-between px-3 py-3 rounded-xl border
            ${isPaid ? "bg-green-50 border-green-100" : "bg-orange-50 border-orange-100"}`}
          >
            <div>
              <p className={`text-sm font-bold ${isPaid ? "text-green-700" : "text-orange-700"}`}>Balance Due</p>
              <p className={`text-[10px] ${isPaid ? "text-green-500" : "text-orange-500"}`}>బ్యాలెన్స్ మొత్తం</p>
            </div>
            <p className={`text-lg font-black ${isPaid ? "text-green-600" : "text-orange-600"}`}>
              {formatINR(invoice.balance_due)}
            </p>
          </div>
        </div>

        {/* Notes */}
        {invoice.notes && (
          <p className="text-xs text-slate-400 italic mb-4 px-1 truncate">
            Note: {invoice.notes}
          </p>
        )}

        {/* Pay error */}
        {payError && (
          <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 flex items-center gap-2">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd"/>
            </svg>
            {payError}
          </div>
        )}

        {/* Action buttons */}
        <div className={`grid gap-3 ${!isPaid ? "grid-cols-2" : "grid-cols-1"}`}>
          <button
            onClick={handleDownload}
            className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-700 text-xs font-semibold transition-all duration-150 border border-slate-200"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
            </svg>
            Download / డౌన్‌లోడ్
          </button>

          {!isPaid && (
            <button
              onClick={handlePayNow}
              disabled={paying}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold transition-all duration-150 disabled:opacity-60 shadow-sm shadow-blue-200"
            >
              {paying ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"/>
                  Processing…
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/>
                  </svg>
                  Pay Now / చెల్లించు
                </>
              )}
            </button>
          )}
        </div>

        {/* Paid confirmation strip */}
        {isPaid && (
          <div className="mt-3 flex items-center justify-center gap-2 py-2 bg-green-50 rounded-xl border border-green-100">
            <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            <p className="text-xs font-semibold text-green-700">Fully paid • చెల్లింపు పూర్తయింది</p>
          </div>
        )}
      </div>
    </div>
  );
}
