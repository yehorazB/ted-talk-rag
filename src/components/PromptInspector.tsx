"use client";

import { useState } from "react";

type PromptInspectorProps = {
  system: string | null;
  user: string | null;
};

export default function PromptInspector({ system, user }: PromptInspectorProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"System" | "User">("System");

  if (!system && !user) return null;

  return (
    <div className="rounded border p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Prompt Inspector</h2>
        <button
          type="button"
          className="text-sm text-zinc-600 underline"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Collapse" : "Expand"}
        </button>
      </div>

      {open && (
        <>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("System")}
              className={`rounded px-3 py-1 text-sm border ${
                tab === "System" ? "bg-black text-white" : "bg-white"
              }`}
            >
              System
            </button>
            <button
              type="button"
              onClick={() => setTab("User")}
              className={`rounded px-3 py-1 text-sm border ${
                tab === "User" ? "bg-black text-white" : "bg-white"
              }`}
            >
              User
            </button>
          </div>

          <div className="rounded border bg-zinc-50 p-3 text-sm whitespace-pre-wrap">
            {tab === "System" ? system : user}
          </div>
        </>
      )}
    </div>
  );
}
