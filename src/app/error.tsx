"use client";

import { ArrowLeft, RotateCcw } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center px-6 py-12"
    >
      <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
        Something went wrong
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">
        We could not load this portal view
      </h1>
      <p className="mt-3 text-base text-muted-foreground">
        No account data was changed. Retry the view or return to the portal directory.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="button" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/">
            <ArrowLeft aria-hidden="true" />
            Back to portal directory
          </Link>
        </Button>
      </div>
    </main>
  );
}
