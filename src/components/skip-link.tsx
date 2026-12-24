import { cn } from "@/lib/utils";

export function SkipLink({ className }: { className?: string }) {
  return (
    <a
      href="#main-content"
      className={cn(
        "type-label sr-only focus:not-sr-only focus:fixed focus:left-[8px] focus:top-[8px] focus:z-50 focus:inline-flex focus:min-h-[var(--target-min)] focus:max-w-[calc(100vw-16px)] focus:items-center focus:whitespace-normal focus:rounded-md focus:bg-action focus:px-[12px] focus:text-center focus:text-on-action min-[480px]:focus:px-4",
        className,
      )}
    >
      Skip to main content
    </a>
  );
}
