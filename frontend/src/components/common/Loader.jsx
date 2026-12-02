// Full-page, inline, overlay, and skeleton variants — all in one file

// ─── Spinner ────────────────────────────────────────────────────────────────
export function Spinner({ size = "md", color = "blue", className = "" }) {
  const sizes = { xs: "w-4 h-4 border-2", sm: "w-5 h-5 border-2", md: "w-8 h-8 border-2", lg: "w-12 h-12 border-[3px]", xl: "w-16 h-16 border-4" };
  const colors = { blue: "border-primary border-t-transparent", white: "border-white border-t-transparent", slate: "border-muted-foreground border-t-transparent", green: "border-emerald-500 border-t-transparent" };
  return (
    <div className={`rounded-full animate-spin flex-shrink-0 ${sizes[size] || sizes.md} ${colors[color] || colors.blue} ${className}`} />
  );
}

// ─── Dots loader ─────────────────────────────────────────────────────────────
export function DotsLoader({ color = "blue" }) {
  const dot = color === "white" ? "bg-white" : "bg-primary";
  return (
    <div className="flex items-center gap-1.5">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={`w-2 h-2 rounded-full ${dot} animate-bounce`}
          style={{ animationDelay: `${i * 0.15}s`, animationDuration: "0.8s" }}
        />
      ))}
    </div>
  );
}

// ─── Full-page loader ─────────────────────────────────────────────────────────
export function PageLoader({ message = "Loading…" }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-5">
        {/* Logo placeholder — swap with your actual logo */}
        <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center shadow-subtle">
          <svg className="w-7 h-7 text-primary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/>
          </svg>
        </div>
        <Spinner size="lg" />
        {message && (
          <p className="text-sm font-bold text-muted-foreground animate-pulse">{message}</p>
        )}
      </div>
    </div>
  );
}

// ─── Inline centered loader ────────────────────────────────────────────────────
export function InlineLoader({ message = "Loading…", className = "" }) {
  return (
    <div className={`flex flex-col items-center justify-center py-16 gap-4 ${className}`}>
      <Spinner size="lg" />
      {message && <p className="text-sm text-muted-foreground font-bold">{message}</p>}
    </div>
  );
}

// ─── Overlay loader (over a relative container) ───────────────────────────────
export function OverlayLoader({ message }) {
  return (
    <div className="absolute inset-0 z-30 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center rounded-2xl gap-3">
      <Spinner size="lg" />
      {message && <p className="text-sm font-bold text-muted-foreground">{message}</p>}
    </div>
  );
}

// ─── Skeleton primitives ──────────────────────────────────────────────────────
export function Skeleton({ className = "" }) {
  return (
    <div className={`bg-muted rounded-xl animate-pulse ${className}`} />
  );
}

export function SkeletonText({ lines = 3, className = "" }) {
  const widths = ["w-full", "w-5/6", "w-4/6", "w-3/4", "w-2/3"];
  return (
    <div className={`space-y-2.5 ${className}`}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={`h-3.5 bg-muted rounded-lg animate-pulse ${widths[i % widths.length]}`}
        />
      ))}
    </div>
  );
}

// ─── Card skeleton (matches ClientCard shape) ─────────────────────────────────
export function CardSkeleton() {
  return (
    <div className="bg-surface rounded-2xl border border-border shadow-subtle p-5 overflow-hidden">
      <div className="h-1 w-full bg-muted rounded animate-pulse mb-5" />
      <div className="flex items-start justify-between mb-4">
        <Skeleton className="w-12 h-12 rounded-xl" />
        <Skeleton className="w-20 h-6 rounded-full" />
      </div>
      <Skeleton className="w-36 h-4 mb-2" />
      <Skeleton className="w-24 h-3 mb-4" />
      <Skeleton className="w-full h-10 rounded-xl mb-4" />
      <div className="flex gap-2">
        <Skeleton className="flex-1 h-9 rounded-xl" />
        <Skeleton className="flex-1 h-9 rounded-xl" />
      </div>
    </div>
  );
}

// ─── List row skeleton ────────────────────────────────────────────────────────
export function RowSkeleton({ rows = 5 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 p-4 bg-surface rounded-2xl border border-border">
          <Skeleton className="w-10 h-10 rounded-xl flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="w-32 h-3.5" />
            <Skeleton className="w-24 h-3" />
          </div>
          <Skeleton className="w-16 h-6 rounded-full" />
        </div>
      ))}
    </div>
  );
}

// ─── Default export: generic Loader (alias for InlineLoader) ──────────────────
export default function Loader(props) {
  return <InlineLoader {...props} />;
}
