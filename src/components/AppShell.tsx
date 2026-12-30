'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Calendar,
  FileCheck2,
  LayoutDashboard,
  ListChecks,
  Menu,
  SearchCheck,
  X,
} from 'lucide-react';
import { REFERENCE_DATE_ISO } from '@/lib/config';

const NAV_ITEMS = [
  {
    href: '/',
    label: 'Operations Dashboard',
    icon: LayoutDashboard,
  },
  {
    href: '/priority-queue',
    label: "Today's Priority Queue",
    icon: ListChecks,
  },
  {
    href: '/track-order',
    label: 'Customer Tracking',
    icon: SearchCheck,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <FileCheck2 className="h-4 w-4" />
          </div>
          <span className="font-semibold text-slate-900 tracking-tight">
            PaperTrail
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white`}
      >
        <div className="flex h-full flex-col justify-between p-4">
          <div>
            <Link href="/" className="hidden lg:flex items-center gap-2.5 px-2 py-2 mb-6">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 tracking-tight">
                  PaperTrail
                </div>
                <div className="text-[11px] text-slate-500">
                  Operations Portal
                </div>
              </div>
            </Link>

            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <span>Reference Date</span>
            </div>
            <div className="mt-1 font-mono text-xs font-semibold text-slate-900">
              {REFERENCE_DATE_ISO}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 leading-snug">
              SLA & priority calculations use this central date.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
