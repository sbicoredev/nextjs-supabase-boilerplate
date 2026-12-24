"use client";

import { useState } from "react";

export const CopyCommands = ({ commands }: { commands: string }) => {
  const [status, setStatus] = useState("Copy");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(commands);
      setStatus("Copied");
    } catch {
      setStatus("Select and copy");
    }
  };
  return (
    <button
      className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      onClick={copy}
      type="button"
    >
      {status}
    </button>
  );
};
