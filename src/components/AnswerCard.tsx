type AnswerCardProps = {
  answer: string | null;
};

export default function AnswerCard({ answer }: AnswerCardProps) {
  if (!answer) return null;

  return (
    <div className="rounded border bg-zinc-50 p-4">
      <h2 className="mb-2 font-semibold">Answer</h2>
      <p className="whitespace-pre-wrap">{answer}</p>
    </div>
  );
}
