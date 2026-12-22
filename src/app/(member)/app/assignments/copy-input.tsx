"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyInput({ input }: { input: string }) {
  const [status, setStatus] = useState<string>();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" onClick={async () => {
        try {
          await navigator.clipboard.writeText(input);
          setStatus("Input copied");
        } catch {
          setStatus("Select the input text to copy it.");
        }
      }}>Copy input</Button>
      {status && <p role="status" className="text-sm text-muted">{status}</p>}
    </div>
  );
}
