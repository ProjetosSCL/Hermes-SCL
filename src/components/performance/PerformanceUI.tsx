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
    className="relative overflow-hidden rounded-[28px] bg-[#003317] px-6 py-6 text-white shadow-[0_18px_44px_rgba(0,51,23,.18)] sm:px-8 sm:py-7"
  >
    <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-white/10" aria-hidden="true" />
    <div className="pointer-events-none absolute -right-1 -top-11 h-48 w-48 rounded-full border border-white/10" aria-hidden="true" />
    <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="max-w-2xl min-w-0">
        <p className="mb-2.5 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#87FF4B]">
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{eyebrow}</span>
        </p>
        <h1 className="text-balance text-2xl font-normal leading-[1.08] tracking-[-0.03em] text-white sm:text-[2rem]">{title}</h1>
        <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#C7E8C8]">{description}</p>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{action}</div>}
    </div>
  </section>
);
