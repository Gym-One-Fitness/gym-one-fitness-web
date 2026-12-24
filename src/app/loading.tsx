import { StatusMessage } from "@/components/ui/status-message";

export default function Loading() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-[16px] sm:px-6"
    >
      <StatusMessage
        tone="status"
        busy
        title="Loading the portal shell…"
        className="w-full max-w-md"
      />
    </main>
  );
}
