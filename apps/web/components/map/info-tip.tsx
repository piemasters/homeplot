'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { InfoIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/lib/use-media-query';

/**
 * A small "i" button that explains a setting without taking up room. With a mouse the text appears on hover or focus (and stays
 * when pressed); on a touch screen, pressing it opens the text in a window you can close.
 */
export function InfoTip({ title, children }: { title: string; children: ReactNode }) {
  const hover = useMediaQuery('(hover: hover) and (pointer: fine)');
  const [pinned, setPinned] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <span className="group relative inline-flex">
      <button type="button" aria-label={`About ${title}`} aria-describedby={hover ? id : undefined} aria-expanded={hover ? pinned : undefined}
        onClick={() => (hover ? setPinned((on) => !on) : dialog.current?.showModal())}
        onBlur={() => setPinned(false)}
        className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
        <InfoIcon width={18} height={18} />
      </button>
      {hover ? (
        <span id={id} role="tooltip"
          className={`absolute top-full right-0 z-30 w-64 rounded-2xl bg-foreground p-3 text-left text-xs font-normal text-background shadow-xl ${pinned ? 'block' : 'hidden group-focus-within:block group-hover:block'}`}>
          {children}
        </span>
      ) : (
        <dialog ref={dialog} aria-label={title} className="m-auto w-[min(24rem,90vw)] rounded-3xl bg-background p-4 text-left shadow-2xl backdrop:bg-black/40">
          <h2 className="mb-2 text-lg font-extrabold">{title}</h2>
          <div className="mb-4 text-sm leading-relaxed">{children}</div>
          <Button onClick={() => dialog.current?.close()}>Close</Button>
        </dialog>
      )}
    </span>
  );
}
