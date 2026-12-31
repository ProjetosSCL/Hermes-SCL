import React from 'react';

export const PerformanceHero: React.FC<{
  eyebrow: string;
  title: string;
  description: string;
  icon: React.ElementType;
  action?: React.ReactNode;
}> = ({ eyebrow, title, description, icon: Icon, action }) => (
  <section
    data-st="hero"
    className="relative overflow-hidden rounded-[28px] bg-[#003317] px-5 py-6 text-white shadow-xl shadow-emerald-950/10 sm:px-8 sm:py-8"
  >
    <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-white/10" aria-hidden="true" />
    <div className="pointer-events-none absolute -right-1 -top-11 h-48 w-48 rounded-full border border-white/10" aria-hidden="true" />
    <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-2xl min-w-0">
        <p className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#87FF4B]">
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{eyebrow}</span>
        </p>
        <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[#C7E8C8]">{description}</p>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{action}</div>}
    </div>
  </section>
);
