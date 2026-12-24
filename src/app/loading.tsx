export default function Loading() {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6"
    >
      <p
        role="status"
        aria-live="polite"
        className="rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground"
      >
        Loading the portal shell…
      </p>
    </main>
  );
}
