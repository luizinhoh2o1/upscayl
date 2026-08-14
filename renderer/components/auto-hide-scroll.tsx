"use client";

import { cn } from "@/lib/utils";
import React, { useCallback, useEffect, useRef, useState } from "react";

const HIDE_DELAY_MS = 1000;
const MIN_THUMB_PX = 24;

/**
 * Scroll container with an auto-hiding scrollbar.
 *
 * The native scrollbar is hidden outright rather than styled: Chromium draws
 * its own overlay scrollbar on hover, which showed through whenever a
 * ::-webkit-scrollbar thumb was faded to transparent. Drawing the thumb
 * ourselves is the only way to get one bar with one appearance and a real fade.
 */
const AutoHideScroll = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) => {
  const viewport = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ startY: number; startScroll: number } | null>(null);

  const [thumb, setThumb] = useState({ height: 0, top: 0 });
  const [visible, setVisible] = useState(false);

  const measure = useCallback(() => {
    const el = viewport.current;
    if (!el) return;

    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollHeight <= clientHeight) {
      setThumb({ height: 0, top: 0 });
      return;
    }

    const height = Math.max(
      (clientHeight / scrollHeight) * clientHeight,
      MIN_THUMB_PX,
    );
    const top =
      (scrollTop / (scrollHeight - clientHeight)) * (clientHeight - height);

    setThumb({ height, top });
  }, []);

  const show = useCallback(() => {
    setVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setVisible(false), HIDE_DELAY_MS);
  }, []);

  // The content grows and shrinks as settings expand, so track the size too.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);

    return () => {
      observer.disconnect();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [measure]);

  useEffect(() => {
    const onMove = (event: MouseEvent) => {
      const el = viewport.current;
      if (!drag.current || !el) return;

      const travel = el.clientHeight - thumb.height;
      if (travel <= 0) return;

      const moved = event.clientY - drag.current.startY;
      el.scrollTop =
        drag.current.startScroll +
        (moved / travel) * (el.scrollHeight - el.clientHeight);
      show();
    };
    const onUp = () => {
      drag.current = null;
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [thumb.height, show]);

  return (
    <div className="relative flex min-h-0 flex-1">
      <div
        ref={viewport}
        onScroll={() => {
          measure();
          show();
        }}
        className={cn(
          "w-full overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          className,
        )}
      >
        {children}
      </div>

      {thumb.height > 0 && (
        <div
          onMouseDown={(event) => {
            if (!viewport.current) return;
            drag.current = {
              startY: event.clientY,
              startScroll: viewport.current.scrollTop,
            };
            show();
          }}
          style={{ height: thumb.height, transform: `translateY(${thumb.top}px)` }}
          className={cn(
            "absolute right-1 top-0 w-1.5 cursor-pointer rounded-full bg-base-content/20 transition-opacity duration-300 hover:bg-base-content/50",
            visible ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        />
      )}
    </div>
  );
};

export default AutoHideScroll;
