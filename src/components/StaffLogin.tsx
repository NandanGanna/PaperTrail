'use client';

import { useState } from 'react';
import { FileCheck2, SearchCheck } from 'lucide-react';
import Link from 'next/link';

export function StaffLogin() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to open the demo.');
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-5 py-12">
      <section className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2 font-semibold tracking-tight">
          <FileCheck2 className="h-9 w-9 rounded-lg bg-slate-900 p-2 text-white" /> PaperTrail
        </div>
        <form onSubmit={submit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Operations demo</h1>
            <p className="mt-2 text-sm text-slate-600">Enter your name for the order history. You’ll get your own copy of 12 sample orders.</p>
          </div>
          <label className="block text-sm font-medium">Your name
            <input required maxLength={60} name="name" placeholder="e.g. Sam" autoComplete="name" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
          </label>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <button disabled={busy} className="w-full cursor-pointer rounded-lg bg-slate-900 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60">
            {busy ? 'Opening…' : 'Continue to Dashboard'}
          </button>
        </form>
        <Link href="/track-order" className="mt-6 flex items-center justify-center gap-2 text-sm font-medium text-slate-700 hover:underline">
          <SearchCheck className="h-4 w-4" /> Track a customer order
        </Link>
      </section>
    </main>
  );
}
