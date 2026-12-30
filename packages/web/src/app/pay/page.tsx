import { Suspense } from "react";
import { UnlinkedPayApp } from "@/components/UnlinkedPayApp";

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-border bg-surface p-8 font-mono text-[13px] text-muted">
          Loading Unlinked Pay…
        </div>
      }
    >
      <UnlinkedPayApp />
    </Suspense>
  );
}
