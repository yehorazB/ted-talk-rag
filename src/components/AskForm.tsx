"use client";

import { useState } from "react";

type AskFormProps = {
  onAsk: (question: string) => Promise<void> | void;
  loading?: boolean;
};

export default function AskForm({ onAsk, loading = false }: AskFormProps) {
  const [question, setQuestion] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 3) return;
    await onAsk(q);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <textarea
        className="w-full rounded border p-3"
        rows={5}
        placeholder="Ask a question about TED talks..."
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
      />

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={loading}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {loading ? "Thinking..." : "Ask"}
        </button>

        <div className="text-sm text-zinc-500">
          Tip: Try “List exactly 3 TED talks about creativity”
        </div>
      </div>
    </form>
  );
}
