import { forwardRef, useState, useId } from "react";

const SIZE_STYLES = {
  sm: "px-3 py-2 text-sm rounded-lg",
  md: "px-4 py-2.5 text-sm rounded-xl",
  lg: "px-4 py-3 text-base rounded-xl",
};

const Input = forwardRef(function Input(
  {
    label,
    labelTelugu,
    error,
    hint,
    leftIcon,
    rightIcon,
    rightElement,
    size = "md",
    fullWidth = true,
    className = "",
    containerClassName = "",
    type = "text",
    disabled = false,
    required = false,
    ...rest
  },
  ref
) {
  const id = useId();
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword ? (showPassword ? "text" : "password") : type;

  const hasError = !!error;

  return (
    <div className={`${fullWidth ? "w-full" : ""} ${containerClassName}`}>
      {/* Label */}
      {label && (
        <label
          htmlFor={id}
          className="block mb-1.5"
        >
          <span className="text-sm font-bold text-foreground">{label}</span>
          {labelTelugu && (
            <span className="text-sm font-medium text-muted-foreground ml-1.5">/ {labelTelugu}</span>
          )}
          {required && <span className="text-destructive ml-1">*</span>}
        </label>
      )}

      {/* Input wrapper */}
      <div className="relative flex items-center">
        {/* Left icon */}
        {leftIcon && (
          <div className="absolute left-3 flex items-center justify-center text-muted-foreground pointer-events-none z-10">
            <span className="w-4 h-4">{leftIcon}</span>
          </div>
        )}

        <input
          ref={ref}
          id={id}
          type={inputType}
          disabled={disabled}
          required={required}
          className={`
            block bg-background border transition-all duration-200
            placeholder-muted-foreground text-foreground font-medium shadow-sm
            focus:outline-none focus:ring-2 focus:ring-offset-0
            disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed
            ${SIZE_STYLES[size] || SIZE_STYLES.md}
            ${leftIcon ? "pl-9" : ""}
            ${isPassword || rightIcon || rightElement ? "pr-10" : ""}
            ${hasError
              ? "border-destructive focus:border-destructive focus:ring-destructive/20"
              : "border-border hover:border-primary/50 focus:border-primary focus:ring-primary/10"
            }
            ${fullWidth ? "w-full" : ""}
            ${className}
          `.trim().replace(/\s+/g, " ")}
          {...rest}
        />

        {/* Right: password toggle / icon / element */}
        <div className="absolute right-3 flex items-center justify-center">
          {isPassword ? (
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="text-muted-foreground hover:text-foreground transition-colors focus:outline-none"
              tabIndex={-1}
            >
              {showPassword ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/>
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                </svg>
              )}
            </button>
          ) : rightIcon ? (
            <span className="w-4 h-4 text-muted-foreground pointer-events-none">{rightIcon}</span>
          ) : rightElement ? (
            rightElement
          ) : null}
        </div>
      </div>

      {/* Error / Hint */}
      {hasError ? (
        <p className="mt-1.5 text-xs font-medium text-destructive flex items-center gap-1">
          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd"/>
          </svg>
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs font-medium text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
});

export default Input;
