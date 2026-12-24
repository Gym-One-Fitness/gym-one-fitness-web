import { AlertCircle, CheckCircle2, Info, LoaderCircle } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { cn } from "@/lib/utils";

type StatusTone = "status" | "success" | "error";

type StatusMessageProps = {
  tone?: StatusTone;
  title: string;
  description?: string;
  action?: ReactNode;
  busy?: boolean;
  titleId?: string;
  titleRef?: Ref<HTMLParagraphElement>;
  className?: string;
};

export function StatusMessage({
  tone = "status",
  title,
  description,
  action,
  busy = false,
  titleId,
  titleRef,
  className,
}: StatusMessageProps) {
  const isError = tone === "error";
  const Icon = busy ? LoaderCircle : isError ? AlertCircle : tone === "success" ? CheckCircle2 : Info;

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      aria-busy={busy || undefined}
      className={cn(
        "flex items-start gap-3 rounded-lg border border-border bg-surface p-4",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-1 size-5 shrink-0",
          busy && "animate-spin motion-reduce:animate-none",
          isError ? "text-error" : tone === "success" ? "text-action" : "text-muted",
        )}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className={cn(
            "type-label focus:outline-none",
            isError ? "text-error" : "text-text",
          )}
        >
          {title}
        </p>
        {description ? (
          <p className={cn("type-body", isError ? "text-error" : "text-muted")}>{description}</p>
        ) : null}
        {action ? <div className="mt-2 flex flex-wrap gap-2">{action}</div> : null}
      </div>
    </div>
  );
}
