import { cn } from "@/lib/utils";

export function SkipLink({ className }: { className?: string }) {
  return (
    <a
      href="#main-content"
      className={cn(
        "type-label sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-[var(--target-min)] focus:items-center focus:rounded-md focus:bg-action focus:px-4 focus:text-on-action",
        className,
      )}
    >
      Skip to main content
    </a>
  );
}
