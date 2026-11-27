import React, { ReactElement, useId } from 'react';

/** Tooltip compacto para ícones e ações sem rótulo visível; acessível por teclado e leitor de tela. */
export const Tooltip: React.FC<{ content: string; children: ReactElement }> = ({ content, children }) => {
  const id = useId();
  const previous = children.props['aria-describedby'] as string | undefined;
  const child = React.cloneElement(children, { 'aria-describedby': [previous, id].filter(Boolean).join(' ') });
  return <span className="group/tooltip relative inline-flex">
    {child}
    <span id={id} role="tooltip" className="pointer-events-none absolute left-full top-1/2 z-[120] ml-2 w-max max-w-56 -translate-x-1 -translate-y-1/2 rounded-lg bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 group-hover/tooltip:translate-x-0 group-hover/tooltip:opacity-100 group-focus-within/tooltip:translate-x-0 group-focus-within/tooltip:opacity-100 motion-reduce:transition-none">
      {content}
    </span>
  </span>;
};
