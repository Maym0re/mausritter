'use client';

import Image from 'next/image';
import { useEffect, useRef, type ReactNode } from 'react';

/**
 * The landing scene: six hand-drawn layers (back sky to front trees) from the original app, moved at different
 * speeds as the page scrolls and, on devices with a fine pointer, very slightly with the pointer.
 * Transform-only animation in one rAF loop, paused off-screen and switched off for prefers-reduced-motion.
 */
type Layer = { src: string; height: number; top: number; scroll: number; pointer: number };

/** Natural size 4096 × 2099 (layers 1–2 are 1925 tall). `top` is a % of the scene height, as composed originally. */
const LAYERS: readonly Layer[] = [
  { src: '/images/parallax/Mouse1.png', height: 1925, top: 0, scroll: 2, pointer: 2 },
  { src: '/images/parallax/Mouse2.png', height: 1925, top: 0, scroll: 7, pointer: 4 },
  { src: '/images/parallax/Mouse3.png', height: 2099, top: -6.2, scroll: 11, pointer: 6 },
  { src: '/images/parallax/Mouse4.png', height: 2099, top: -7, scroll: 14, pointer: 8 },
  { src: '/images/parallax/Mouse5.png', height: 2099, top: -3.9, scroll: 16, pointer: 10 },
  { src: '/images/parallax/Mouse6.png', height: 2099, top: 0, scroll: 22, pointer: 16 },
];
const WIDTH = 4096;
const HEIGHT = 2099;

export function ParallaxHero({ children }: { children?: ReactNode }) {
  const section = useRef<HTMLElement | null>(null);
  const layers = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const el = section.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    let scroll = 0;
    let px = 0;
    let frame = 0;
    let visible = true;

    const paint = () => {
      frame = 0;
      layers.current.forEach((node, i) => {
        const layer = LAYERS[i];
        if (!node || !layer) return;
        node.style.transform = `translate3d(${(-px * layer.pointer).toFixed(2)}px, ${(-scroll * layer.scroll).toFixed(3)}%, 0)`;
      });
    };
    const schedule = () => {
      if (!frame && visible) frame = requestAnimationFrame(paint);
    };
    const onScroll = () => {
      const rect = el.getBoundingClientRect();
      scroll = Math.min(1, Math.max(0, -rect.top / rect.height));
      schedule();
    };
    const onPointer = (e: PointerEvent) => {
      px = e.clientX / window.innerWidth - 0.5;
      schedule();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) schedule();
    });
    observer.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true });
    if (finePointer) window.addEventListener('pointermove', onPointer, { passive: true });
    onScroll();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointer);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section
      ref={section}
      aria-label="Burrow"
      className="relative isolate w-full overflow-hidden bg-[#fbf3ee] [--hero-h:clamp(420px,51.2vw,88svh)]"
      style={{ height: 'var(--hero-h)' }}
    >
      {/* The scene keeps its proportions: wider than the screen on phones (cropped at the sides around the mice). */}
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 select-none"
        style={{
          width: `max(100%, calc(var(--hero-h) * ${WIDTH / HEIGHT}))`,
          aspectRatio: `${WIDTH} / ${HEIGHT}`,
        }}
      >
        {LAYERS.map((layer, i) => (
          <div
            key={layer.src}
            ref={(node) => {
              layers.current[i] = node;
            }}
            className="absolute inset-x-[-2%] will-change-transform"
            style={{ top: `${layer.top}%`, zIndex: i }}
          >
            <Image
              src={layer.src}
              alt=""
              width={WIDTH}
              height={layer.height}
              sizes="(max-width: 640px) 200vw, 104vw"
              priority={i === 0 || i === LAYERS.length - 1}
              draggable={false}
              className="h-auto w-full"
            />
          </div>
        ))}
      </div>
      {/* Night theme: let the snow fade into the page instead of ending in a hard edge. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-b from-transparent to-paper opacity-0 [:root[data-theme='dark']_&]:opacity-100"
      />
      <div className="relative z-20 flex h-full flex-col items-center px-4 pt-[6vh] text-center">
        {children}
      </div>
    </section>
  );
}
