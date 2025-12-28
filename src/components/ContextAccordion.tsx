"use client";

import { useState } from "react";

type ContextItem = {
  talk_id: string;
  title: string;
  chunk: string;
  score: number;
};

type ContextAccordionProps = {
  items: ContextItem[];
};

export default function ContextAccordion({ items }: ContextAccordionProps) {
  const [open, setOpen] = useState<Record<number, boolean>>({});

  if (!items || items.length === 0) return null;

  return (
    <div className="rounded border p-4 space-y-3">
      <h2 className="font-semibold">Retrieved Context</h2>

      <div className="space-y-2">
        {items.map((c, i) => {
          const isOpen = !!open[i];
          return (
            <div key={`${c.talk_id}:${i}`} className="rounded border">
              <button
                type="button"
                onClick={() => setOpen((prev) => ({ ...prev, [i]: !prev[i] }))}
                className="w-full text-left p-3 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="font-medium">{c.title || "(no title)"}</div>
                  <div className="text-sm text-zinc-500">
                    talk_id={c.talk_id} • score={c.score?.toFixed?.(4) ?? c.score}
                  </div>
                </div>
                <div className="text-sm text-zinc-500">{isOpen ? "Hide" : "Show"}</div>
              </button>

              {isOpen && (
                <div className="border-t p-3 text-sm whitespace-pre-wrap bg-zinc-50">
                  {c.chunk}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
