import { useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";

const SIZE_STYLES = {
  sm:   "max-w-sm",
  md:   "max-w-md",
  lg:   "max-w-lg",
  xl:   "max-w-xl",
  "2xl":"max-w-2xl",
  full: "max-w-full mx-4",
};

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = "md",
  closeOnBackdrop = true,
  showCloseButton = true,
  className = "",
  centerOnMobile = false,
}) {
  const overlayRef = useRef(null);
  const modalRef = useRef(null);
  const previouslyFocusedElement = useRef(null);

  // Lock body scroll
  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
  }, [open]);

  // Escape key to close
  const handleKey = useCallback(
    (e) => { if (e.key === "Escape" && open) onClose?.(); },
    [open, onClose]
  );
  useEffect(() => {
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [handleKey]);

  // Focus trap
  useEffect(() => {
    if (!open || !modalRef.current) return;
    
    previouslyFocusedElement.current = document.activeElement;
    
    const focusableElements = modalRef.current.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    const handleTab = (e) => {
      if (e.key !== 'Tab') return;
      
      if (e.shiftKey) {
        if (document.activeElement === firstElement || document.activeElement === modalRef.current) {
          lastElement?.focus();
          e.preventDefault();
        }
      } else {
        if (document.activeElement === lastElement) {
          firstElement?.focus();
          e.preventDefault();
        }
      }
    };

    document.addEventListener('keydown', handleTab);
    modalRef.current.focus();

    return () => {
      document.removeEventListener('keydown', handleTab);
      previouslyFocusedElement.current?.focus();
    };
  }, [open]);

  const handleBackdropClick = (e) => {
    if (closeOnBackdrop && e.target === overlayRef.current) onClose?.();
  };

  if (!open) return null;

  return createPortal(
    <div
      ref={overlayRef}
      onClick={(e) => {
        e.stopPropagation();
        handleBackdropClick(e);
      }}
      className={`fixed inset-0 flex ${centerOnMobile ? 'items-center p-4' : 'items-end sm:items-center p-0 sm:p-4'} justify-center z-[999]`}
      style={{ backgroundColor: "rgba(15,23,42,0.5)", backdropFilter: "blur(4px)" }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        tabIndex="-1"
        aria-labelledby={title ? "modal-title" : undefined}
        aria-describedby={subtitle ? "modal-subtitle" : undefined}
        className={`
          relative w-full bg-surface
          rounded-t-3xl sm:rounded-2xl
          shadow-lg border border-border
          flex flex-col
          max-h-[92dvh] sm:max-h-[85vh]
          animate-in
          ${SIZE_STYLES[size] || SIZE_STYLES.md}
          ${className}
        `.trim().replace(/\s+/g, " ")}
        style={{
          animation: "modalEnter 0.25s cubic-bezier(0.34,1.56,0.64,1) forwards",
        }}
      >
        {/* Drag handle (mobile) */}
        <div className="flex justify-center pt-3 sm:hidden flex-shrink-0">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Header */}
        {(title || showCloseButton) && (
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-0 flex-shrink-0">
            <div>
              {title && (
                <h2
                  id="modal-title"
                  className="text-lg font-bold text-foreground font-sora leading-tight"
                >
                  {title}
                </h2>
              )}
              {subtitle && (
                <p id="modal-subtitle" className="text-sm font-medium text-muted-foreground mt-0.5">{subtitle}</p>
              )}
            </div>
            {showCloseButton && (
              <button
                onClick={onClose}
                className="w-11 h-11 rounded-xl bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground active:scale-90 flex items-center justify-center flex-shrink-0 transition-all duration-150"
                aria-label="Close modal"
              >
                <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            )}
          </div>
        )}

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 overscroll-contain">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="flex-shrink-0 px-6 py-4 border-t border-border bg-muted/20 rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>

      <style>{`
        @keyframes modalEnter {
          from { opacity: 0; transform: translateY(24px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)    scale(1);    }
        }
      `}</style>
    </div>,
    document.body
  );
}

// ─── Confirm dialog ────────────────────────────────────────────────────────────
export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title = "Are you sure?",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  loading = false,
}) {
  const btnVariants = {
    danger:  "bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-sm",
    primary: "bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm",
    warning: "bg-amber-500 hover:bg-amber-600 text-white shadow-sm",
  };

  const iconVariants = {
    danger:  { bg: "bg-destructive/10",    icon: "text-destructive"    },
    primary: { bg: "bg-primary/10",   icon: "text-primary"   },
    warning: { bg: "bg-amber-500/10", icon: "text-amber-600" },
  };
  const iv = iconVariants[variant] || iconVariants.danger;

  return (
    <Modal open={open} onClose={onClose} size="sm" closeOnBackdrop={!loading} centerOnMobile={true}>
      <div className="flex flex-col items-center text-center gap-4 py-2">
        <div className={`w-14 h-14 rounded-2xl ${iv.bg} flex items-center justify-center`}>
          <svg className={`w-7 h-7 ${iv.icon}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
          </svg>
        </div>
        <div>
          <h3 className="text-base font-bold text-foreground font-sora">{title}</h3>
          {message && <p className="text-sm font-medium text-muted-foreground mt-1.5 leading-relaxed">{message}</p>}
        </div>
        <div className="flex gap-3 w-full mt-2">
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground text-sm font-bold transition-all active:scale-95 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2
              ${btnVariants[variant] || btnVariants.danger}`}
          >
            {loading && (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"/>
            )}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
