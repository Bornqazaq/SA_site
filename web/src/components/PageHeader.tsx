import type { ReactNode } from 'react';
import { useApp } from '../store';
import { VsStrip } from './VsStrip';
import { GarlandStrip } from './NewYear';

// Header row of every page: the page's own tools on the left, save status and the VS strip on the right.
export function PageHeader({ children }: { children: ReactNode }) {
  const { pending, saved } = useApp();
  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur md:px-5 md:py-3">
      {/* On a phone the page's own tools scroll sideways in one row under the VS strip. */}
      <div className="order-2 flex min-w-0 basis-full items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:thin] max-md:[&>*]:flex-none md:order-none md:basis-0 md:flex-1 md:flex-wrap md:overflow-visible md:pb-0">{children}</div>
      {pending > 0 ? <span role="status" className="order-3 text-sm text-muted md:order-none">Сохраняю…</span> : !saved && <span role="alert" className="order-3 text-sm text-neg md:order-none">Не сохранено</span>}
      <VsStrip />
      <GarlandStrip className="absolute inset-x-0 -bottom-[12px]" />
    </header>
  );
}
