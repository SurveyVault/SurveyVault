import { forwardRef } from "react";

const VARIANTS = {
  primary:   "bg-primary hover:bg-primary/90 text-primary-foreground shadow-subtle",
  secondary: "bg-secondary hover:bg-secondary/80 text-secondary-foreground shadow-sm",
  danger:    "bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-subtle",
  success:   "bg-emerald-500 hover:bg-emerald-600 text-white shadow-subtle",
  warning:   "bg-amber-500 hover:bg-amber-600 text-white shadow-subtle",
  ghost:     "bg-transparent hover:bg-muted text-foreground",
  outline:   "bg-transparent border border-border hover:bg-muted hover:text-foreground text-foreground",
  "outline-danger": "bg-transparent border border-destructive/50 hover:bg-destructive/10 hover:border-destructive text-destructive",
};

const SIZES = {
  xs: "px-3 py-1.5 text-xs rounded-lg gap-1.5",
  sm: "px-4 py-2 text-sm rounded-xl gap-2",
  md: "px-5 py-2.5 text-sm rounded-xl gap-2",
  lg: "px-6 py-3 text-base rounded-2xl gap-2.5",
  xl: "px-8 py-4 text-lg rounded-2xl gap-3",
};

const ICON_SIZES = {
  xs: "w-3.5 h-3.5",
  sm: "w-4 h-4",
  md: "w-4 h-4",
  lg: "w-5 h-5",
  xl: "w-6 h-6",
};

const Spinner = ({ size }) => (
  <div
    className={`${ICON_SIZES[size]} border-2 border-current border-t-transparent rounded-full animate-spin flex-shrink-0`}
  />
);

const Button = forwardRef(function Button(
  {
    children,
    variant = "primary",
    size = "md",
    loading = false,
    disabled = false,
    fullWidth = false,
    leftIcon = null,
    rightIcon = null,
    className = "",
    type = "button",
    onClick,
    ...rest
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      className={`
        inline-flex items-center justify-center font-bold font-sora tracking-tight
        transition-all duration-200 active:scale-[0.98]
        focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2
        disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100
        ${VARIANTS[variant] || VARIANTS.primary}
        ${SIZES[size] || SIZES.md}
        ${fullWidth ? "w-full" : ""}
        ${className}
      `.trim().replace(/\s+/g, " ")}
      {...rest}
    >
      {loading ? (
        <Spinner size={size} />
      ) : leftIcon ? (
        <span className={`${ICON_SIZES[size]} flex-shrink-0`}>{leftIcon}</span>
      ) : null}

      {children && (
        <span className={loading ? "opacity-70" : ""}>{children}</span>
      )}

      {!loading && rightIcon && (
        <span className={`${ICON_SIZES[size]} flex-shrink-0`}>{rightIcon}</span>
      )}
    </button>
  );
});

export default Button;
