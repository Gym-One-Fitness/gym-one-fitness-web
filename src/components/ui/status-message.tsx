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
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-surface p-[16px] min-[480px]:flex-row min-[480px]:items-start min-[480px]:gap-3 min-[480px]:p-4",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-5 shrink-0 min-[480px]:mt-1",
          busy && "animate-spin motion-reduce:animate-none",
          isError ? "text-error" : tone === "success" ? "text-action" : "text-muted",
        )}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className={cn("type-label", isError ? "text-error" : "text-text")}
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
