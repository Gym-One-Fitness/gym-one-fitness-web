import { useId, type InputHTMLAttributes, type Ref } from "react";

import { cn } from "@/lib/utils";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
};

export function TextField({
  id,
  label,
  hint,
  error,
  inputRef,
  className,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="type-label text-text">
        {label}
      </label>
      <input
        {...props}
        ref={inputRef}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "type-body min-target w-full min-w-0 rounded-lg border bg-surface px-[16px] py-2 text-text placeholder:text-muted disabled:opacity-60 min-[480px]:px-4",
          error ? "border-error" : "border-border",
          className,
        )}
      />
      {hint ? (
        <p id={hintId} className="type-hint text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="type-body text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
