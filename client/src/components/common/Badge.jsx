const VARIANTS = {
  // Status
  active:      { bg: "bg-green-50",   text: "text-green-700",   dot: "bg-green-500",   border: "border-green-200"  },
  "in-progress":{ bg: "bg-blue-50",   text: "text-blue-700",    dot: "bg-blue-500",    border: "border-blue-200"   },
  inactive:    { bg: "bg-orange-50",  text: "text-orange-700",  dot: "bg-orange-500",  border: "border-orange-200" },
  blocked:     { bg: "bg-red-50",     text: "text-red-700",     dot: "bg-red-500",     border: "border-red-200"    },
  new:         { bg: "bg-slate-50",   text: "text-slate-600",   dot: "bg-slate-400",   border: "border-slate-200"  },
  // Invoice
  paid:        { bg: "bg-green-50",   text: "text-green-700",   dot: "bg-green-500",   border: "border-green-200"  },
  partial:     { bg: "bg-blue-50",    text: "text-blue-700",    dot: "bg-blue-500",    border: "border-blue-200"   },
  pending:     { bg: "bg-orange-50",  text: "text-orange-700",  dot: "bg-orange-500",  border: "border-orange-200" },
  // Request
  contacted:   { bg: "bg-blue-50",    text: "text-blue-700",    dot: "bg-blue-500",    border: "border-blue-200"   },
  converted:   { bg: "bg-green-50",   text: "text-green-700",   dot: "bg-green-500",   border: "border-green-200"  },
  rejected:    { bg: "bg-red-50",     text: "text-red-700",     dot: "bg-red-500",     border: "border-red-200"    },
  // Generic
  info:        { bg: "bg-sky-50",     text: "text-sky-700",     dot: "bg-sky-500",     border: "border-sky-200"    },
  success:     { bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500", border: "border-emerald-200"},
  warning:     { bg: "bg-amber-50",   text: "text-amber-700",   dot: "bg-amber-500",   border: "border-amber-200"  },
  error:       { bg: "bg-red-50",     text: "text-red-700",     dot: "bg-red-500",     border: "border-red-200"    },
  default:     { bg: "bg-slate-100",  text: "text-slate-600",   dot: "bg-slate-400",   border: "border-slate-200"  },
};

const SIZES = {
  xs: "px-2 py-0.5 text-[10px] gap-1",
  sm: "px-2.5 py-1 text-xs gap-1.5",
  md: "px-3 py-1.5 text-xs gap-1.5",
  lg: "px-4 py-2 text-sm gap-2",
};

const DOT_SIZES = {
  xs: "w-1.5 h-1.5",
  sm: "w-1.5 h-1.5",
  md: "w-2 h-2",
  lg: "w-2.5 h-2.5",
};

// Human-readable fallback labels
const DEFAULT_LABELS = {
  "in-progress": "In Progress",
  active:        "Active",
  inactive:      "Inactive",
  blocked:       "Blocked",
  new:           "New",
  paid:          "Paid",
  partial:       "Partial",
  pending:       "Pending",
  contacted:     "Contacted",
  converted:     "Converted",
  rejected:      "Rejected",
};

export default function Badge({
  variant = "default",
  label,
  size = "sm",
  dot = true,
  pulse = false,
  bordered = false,
  icon = null,
  className = "",
}) {
  const cfg = VARIANTS[variant] || VARIANTS.default;
  const displayLabel = label ?? DEFAULT_LABELS[variant] ?? variant;

  return (
    <span
      className={`
        inline-flex items-center font-semibold rounded-full leading-none
        ${cfg.bg} ${cfg.text}
        ${bordered ? `border ${cfg.border}` : ""}
        ${SIZES[size] || SIZES.sm}
        ${className}
      `.trim().replace(/\s+/g, " ")}
    >
      {dot && !icon && (
        <span className={`rounded-full flex-shrink-0 ${DOT_SIZES[size]} ${cfg.dot} ${pulse ? "animate-pulse" : ""}`} />
      )}
      {icon && (
        <span className="flex-shrink-0 leading-none">{icon}</span>
      )}
      {displayLabel}
    </span>
  );
}

// ─── Count badge (notification style) ─────────────────────────────────────────
export function CountBadge({ count, max = 99, color = "red", className = "" }) {
  if (!count || count === 0) return null;
  const display = count > max ? `${max}+` : count;
  const colors = {
    red:   "bg-red-500 text-white",
    blue:  "bg-blue-600 text-white",
    green: "bg-green-500 text-white",
    slate: "bg-slate-500 text-white",
  };
  return (
    <span
      className={`
        inline-flex items-center justify-center
        min-w-[18px] h-[18px] px-1
        text-[10px] font-bold rounded-full
        ${colors[color] || colors.red}
        ${className}
      `.trim().replace(/\s+/g, " ")}
    >
      {display}
    </span>
  );
}

// ─── Tag badge (file types, categories) ───────────────────────────────────────
export function TagBadge({ label, onRemove, className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 bg-muted hover:bg-muted/80 text-foreground text-xs font-bold rounded-full transition-colors ${className}`}
    >
      {label}
      {onRemove && (
        <button
          onClick={onRemove}
          className="flex items-center justify-center w-3.5 h-3.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
        >
          <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      )}
    </span>
  );
}
