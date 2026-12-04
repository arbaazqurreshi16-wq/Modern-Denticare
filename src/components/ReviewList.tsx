import { Star } from "lucide-react";
import { formatDate, type Entry } from "@/lib/entries";

export function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`Rated ${rating} out of 5`} className="inline-flex">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden className={`size-5 ${n <= rating ? "fill-amber-500 text-amber-600" : "text-slate-400"}`} />)}
    </span>
  );
}

export function ReviewList({ entries }: { entries: Entry[] }) {
  if (!entries.length) return <p className="text-lg text-slate-body">No reviews yet. Be the first to share your experience.</p>;
  return (
    <ul className="grid gap-5 md:grid-cols-2">
      {entries.map((e) => (
        <li key={e.id} className="rounded-2xl border border-mint-200 bg-white p-6">
          {e.kind === "review" && e.rating ? <Stars rating={e.rating} /> : <p className="text-sm font-bold text-leaf">Comment</p>}
          <p className="mt-3 whitespace-pre-wrap break-words text-lg">{e.body}</p>
          <p className="mt-4 text-sm text-slate-body">{e.display_name} · {formatDate(e.created_at)}</p>
        </li>
      ))}
    </ul>
  );
}
