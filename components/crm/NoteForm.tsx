"use client";

import { useState } from "react";

interface NoteFormProps {
  initialNotes: string | null;
  onSubmit: (notes: string) => Promise<void>;
  isSaving: boolean;
}

export default function NoteForm({ initialNotes, onSubmit, isSaving }: NoteFormProps) {
  const [notes, setNotes] = useState(initialNotes ?? "");

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => { e.preventDefault(); await onSubmit(notes); }}
    >
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={4}
        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 outline-none transition focus:border-rausch-navy/40 focus:ring-2 focus:ring-rausch-navy/10"
        placeholder="Add follow-up notes before marking complete..."
      />
      <button
        type="submit"
        disabled={isSaving}
        className="w-full rounded-xl bg-rausch-orange px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {isSaving ? "Saving…" : "Mark as Complete"}
      </button>
    </form>
  );
}
