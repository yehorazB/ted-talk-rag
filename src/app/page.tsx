"use client";

import { useEffect, useState } from "react";

import AskForm from "@/components/AskForm";
import AnswerCard from "@/components/AnswerCard";
import ContextAccordion from "@/components/ContextAccordion";
import PromptInspector from "@/components/PromptInspector";

type Stats = {
  chunk_size: number;
  overlap_ratio: number;
  top_k: number;
};

type ContextItem = {
  talk_id: string;
  title: string;
  chunk: string;
  score: number;
};

type PromptResponse = {
  response: string;
  context: ContextItem[];
  Augmented_prompt: {
    System: string;
    User: string;
  };
};

export default function Home() {
  const [answer, setAnswer] = useState<string | null>(null);
  const [context, setContext] = useState<ContextItem[]>([]);
  const [systemPrompt, setSystemPrompt] = useState<string | null>(null);
  const [userPrompt, setUserPrompt] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  // Fetch stats on page load
  useEffect(() => {
    fetch("/api/stats")
      .then((res) => res.json())
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  async function onAsk(q: string) {
    setLoading(true);
    setError(null);

    setAnswer(null);
    setContext([]);
    setSystemPrompt(null);
    setUserPrompt(null);

    try {
      const res = await fetch("/api/prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });

      const data = (await res.json()) as PromptResponse;

      setAnswer(data.response ?? null);
      setContext(Array.isArray(data.context) ? data.context : []);
      setSystemPrompt(data.Augmented_prompt?.System ?? null);
      setUserPrompt(data.Augmented_prompt?.User ?? null);
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-8 space-y-6">
      <h1 className="text-3xl font-bold">TED Talk RAG Assistant</h1>

      {stats && (
        <div className="text-sm text-zinc-500">
          chunk_size={stats.chunk_size} / overlap_ratio={stats.overlap_ratio} / top_k={stats.top_k}
        </div>
      )}

      <AskForm onAsk={onAsk} loading={loading} />

      {error && <div className="text-red-600">{error}</div>}

      <AnswerCard answer={answer} />

      <ContextAccordion items={context} />

      <PromptInspector system={systemPrompt} user={userPrompt} />
    </main>
  );
}
