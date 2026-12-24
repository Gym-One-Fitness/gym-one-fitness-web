import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center px-4 py-12 sm:px-6"
    >
      <p className="type-hint font-medium uppercase tracking-wide text-muted">404</p>
      <h1
        id="main-heading"
        tabIndex={-1}
        className="type-heading mt-2 text-text focus:outline-none"
      >
        Page not found
      </h1>
      <p className="type-body mt-3 text-muted">
        The page you requested is not part of this internal portal scaffold.
      </p>
      <div className="mt-6">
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
