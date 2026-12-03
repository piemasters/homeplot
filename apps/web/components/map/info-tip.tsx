'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { InfoIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/lib/use-media-query';

const GAP = 8;
const WIDTH = 288;

/**
 * A small "i" button that explains a setting without taking up room. With a mouse the text appears on hover or focus, stays while
 * the pointer is over it, closes with Escape, and stays open once pressed; on a touch screen, pressing opens the text in a window.
 * The text is placed next to the button and kept inside the screen, above or below, whichever has room.
 */
export function InfoTip({ title, children }: { title: string; children: ReactNode }) {
  const hover = useMediaQuery('(hover: hover) and (pointer: fine)');
  const [over, setOver] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number; width: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const open = hover && (over || focused || pinned);

  const position = useCallback(() => {
    const anchor = button.current?.getBoundingClientRect();
    if (!anchor) return;
    const width = Math.min(WIDTH, window.innerWidth - 2 * GAP);
    const height = tip.current?.offsetHeight ?? 0;
    // Lined up with the button's right edge, then moved to stay inside the screen.
    const left = Math.max(GAP, Math.min(anchor.right - width, window.innerWidth - width - GAP));
    const below = anchor.bottom + 4;
    const top = below + height <= window.innerHeight - GAP || anchor.top - 4 - height < GAP ? below : anchor.top - 4 - height;
    setPlace({ left, top, width });
  }, []);

  useLayoutEffect(() => {
    if (open) position();
  }, [open, position]);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOver(false);
        setPinned(false);
        setFocused(false);
      }
    };
    window.addEventListener('keydown', close);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('keydown', close);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open, position]);

  return (
    <span className="relative inline-flex" onPointerEnter={() => hover && setOver(true)} onPointerLeave={() => setOver(false)}>
      <button ref={button} type="button" aria-label={`About ${title}`} aria-describedby={hover ? id : undefined} aria-expanded={hover ? open : undefined}
        onClick={() => (hover ? setPinned((on) => !on) : dialog.current?.showModal())}
        onFocus={() => hover && setFocused(true)} onBlur={() => { setFocused(false); setPinned(false); }}
        className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
        <InfoIcon width={18} height={18} />
      </button>
      {hover ? (
        <span ref={tip} id={id} role="tooltip" hidden={!open}
          style={place ? { position: 'fixed', left: place.left, top: place.top, width: place.width } : { position: 'fixed', visibility: 'hidden', width: WIDTH }}
          className="z-50 rounded-2xl border border-border bg-card p-3 text-left text-xs leading-relaxed font-normal text-foreground shadow-xl">
          {children}
        </span>
      ) : (
        <dialog ref={dialog} aria-label={title} className="m-auto w-[min(24rem,90vw)] rounded-3xl bg-background p-4 text-left text-foreground shadow-2xl backdrop:bg-black/40">
          <h2 className="mb-2 text-lg font-extrabold">{title}</h2>
          <div className="mb-4 text-sm leading-relaxed">{children}</div>
          <Button onClick={() => dialog.current?.close()}>Close</Button>
        </dialog>
      )}
    </span>
  );
}
