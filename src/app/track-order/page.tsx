'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  FileCheck2,
  Mail,
  PauseCircle,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { OrderStage, ServiceType } from '@prisma/client';
import {
  OrderRiskStatus,
  PROCESSING_STAGES,
  STAGE_LABELS,
} from '@/lib/domain/constants';

interface TrackedOrderResponse {
  reference: string;
  service: ServiceType;
  serviceLabel: string;
  stage: OrderStage;
  stageLabel: string;
  stageDescription: string;
  status: OrderRiskStatus;
  receivedOn: string;
  expectedCompletionDate: string;
  isDelayed: boolean;
  isOnHold: boolean;
}

export default function TrackOrderPage() {
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackedOrderResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!reference.trim() || !email.trim()) {
      setError('Please enter both your order reference and email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: reference.trim(),
          email: email.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            'We could not find an order matching that reference and email address.'
        );
      }
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to check order status right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const currentStageIndex = result
    ? PROCESSING_STAGES.indexOf(result.stage)
    : -1;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Public Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <FileCheck2 className="h-4 w-4" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                PaperTrail
              </span>
              <span className="ml-2 hidden sm:inline text-xs text-slate-500">
                Customer Order Portal
              </span>
            </div>
          </div>
          <Link
            href="/"
            className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
          >
            Operations Login →
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Track Your Document Order
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Enter your order reference number and the email address used when
            submitting your request.
          </p>
        </div>

        {/* Lookup Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="track-reference"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Order Reference
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="track-reference"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. PT-1001"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="track-email"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="track-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-slate-400" />
              <span>Verified against your order reference & email</span>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {loading ? 'Checking...' : 'Check Order Status'}
            </button>
          </div>
        </form>

        {/* Order Result Card */}
        {result && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Order Reference
                </div>
                <div className="mt-0.5 font-mono text-xl font-semibold text-slate-900">
                  {result.reference}
                </div>
              </div>
              <div className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800 self-start sm:self-auto">
                {result.serviceLabel}
              </div>
            </div>

            {/* Plain-English Status */}
            <div
              className={`rounded-xl border p-4 ${
                result.isOnHold
                  ? 'border-orange-200 bg-orange-50'
                  : result.isDelayed
                  ? 'border-rose-200 bg-rose-50'
                  : result.stage === 'DELIVERED'
                  ? 'border-emerald-200 bg-emerald-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-3">
                {result.isOnHold ? (
                  <PauseCircle className="h-5 w-5 shrink-0 text-orange-600 mt-0.5" />
                ) : result.isDelayed ? (
                  <Clock className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                ) : (
                  <Check className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                )}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Current Stage: {result.stageLabel}
                  </div>
                  <p className="mt-1 text-base font-medium text-slate-900">
                    {result.stageDescription}
                  </p>
                  {result.isDelayed && result.stage !== 'DELIVERED' && (
                    <p className="mt-1.5 text-xs font-medium text-rose-700">
                      This order is currently delayed past its original expected
                      completion date. Our operations team is prioritizing it.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Received Date</span>
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                  {result.receivedOn}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Expected Completion Date</span>
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                  {result.expectedCompletionDate}
                </div>
              </div>
            </div>

            {/* Progress Indicator */}
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                Order Progress
              </h2>
              {result.isOnHold ? (
                <p className="text-xs text-slate-600">
                  Processing is temporarily paused while our team reviews your
                  order. Progress will resume once verification is complete.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  {PROCESSING_STAGES.map((stage, idx) => {
                    const isDone =
                      currentStageIndex > idx || result.stage === 'DELIVERED';
                    const isCurrent =
                      result.stage !== 'DELIVERED' && currentStageIndex === idx;

                    return (
                      <div
                        key={stage}
                        className={`rounded-lg border px-3 py-2.5 text-center ${
                          isCurrent
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : isDone
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                        }`}
                      >
                        <div className="text-[11px] font-semibold">
                          {idx + 1}. {STAGE_LABELS[stage]}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
