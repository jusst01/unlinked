import { Suspense } from "react";
import { UnlinkedPayApp } from "@/components/UnlinkedPayApp";

export default function PayPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
      <Suspense
        fallback={
          <div className="rounded-lg border border-border bg-surface p-8 font-mono text-[13px] text-muted shadow-panel">
            Loading Unlinked Pay…
          </div>
        }
      >
        <UnlinkedPayApp />
      </Suspense>
    </div>
  );
}
