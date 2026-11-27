import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => <span aria-hidden="true" className={`block animate-pulse rounded-xl bg-slate-200 motion-reduce:animate-none ${className}`} />;

export const PageSkeleton: React.FC<{ label: string; rows?: number }> = ({ label, rows = 4 }) => <section role="status" aria-label={label} aria-busy="true" className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
  <span className="sr-only">{label}</span>
  <div className="flex items-center justify-between gap-4"><div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-5 w-48 max-w-full" /><Skeleton className="h-3 w-72 max-w-full" /></div><Skeleton className="h-10 w-28 shrink-0 rounded-full" /></div>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-2 rounded-xl border border-slate-100 p-3"><Skeleton className="h-3 w-16" /><Skeleton className="h-6 w-24 max-w-full" /></div>)}</div>
  <div className="space-y-3">{Array.from({ length: rows }, (_, i) => <div key={i} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"><Skeleton className="h-10 w-10 shrink-0 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-3 w-2/3" /></div><Skeleton className="hidden h-8 w-24 rounded-full sm:block" /></div>)}</div>
</section>;
