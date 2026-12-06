import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

interface VirtualListProps<T> {
  items: T[];
  estimateRowHeight: number;
  overscan?: number;
  threshold?: number;
  maxHeightClass?: string;
  className?: string;
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
}

export function VirtualList<T>({
  items,
  estimateRowHeight,
  overscan = 4,
  threshold = 18,
  maxHeightClass = 'max-h-[65vh]',
  className = 'space-y-3',
  getKey,
  renderItem,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(520);

  const shouldVirtualize = items.length > threshold;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !shouldVirtualize) return;

    const updateHeight = () => {
      setViewportHeight(el.clientHeight || 520);
    };
    updateHeight();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeight) : null;
    ro?.observe(el);

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        setScrollTop(el.scrollTop);
      });
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro?.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [shouldVirtualize]);

  const { startIndex, endIndex, topPadding, bottomPadding } = useMemo(() => {
    if (!shouldVirtualize) {
      return {
        startIndex: 0,
        endIndex: items.length,
        topPadding: 0,
        bottomPadding: 0,
      };
    }

    const rowHeight = Math.max(40, estimateRowHeight);
    const visibleCount = Math.ceil(viewportHeight / rowHeight);
    const rawStart = Math.floor(scrollTop / rowHeight) - overscan;
    const start = Math.max(0, rawStart);
    const end = Math.min(items.length, start + visibleCount + overscan * 2);

    return {
      startIndex: start,
      endIndex: end,
      topPadding: start * rowHeight,
      bottomPadding: Math.max(0, (items.length - end) * rowHeight),
    };
  }, [shouldVirtualize, items.length, estimateRowHeight, viewportHeight, scrollTop, overscan]);

  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!inner) return;
    inner.style.paddingTop = shouldVirtualize && topPadding > 0 ? `${topPadding}px` : '';
    inner.style.paddingBottom = shouldVirtualize && bottomPadding > 0 ? `${bottomPadding}px` : '';
  }, [shouldVirtualize, topPadding, bottomPadding]);

  const visibleItems = useMemo(
    () => (shouldVirtualize ? items.slice(startIndex, endIndex) : items),
    [shouldVirtualize, items, startIndex, endIndex]
  );

  if (!shouldVirtualize) {
    return (
      <div className={className}>
        {items.map((item, idx) => (
          <React.Fragment key={getKey(item, idx)}>{renderItem(item, idx)}</React.Fragment>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`overflow-y-auto overscroll-contain ${maxHeightClass}`}
    >
      <div ref={innerRef} className={className}>
        {visibleItems.map((item, offset) => {
          const actualIndex = startIndex + offset;
          return (
            <React.Fragment key={getKey(item, actualIndex)}>
              {renderItem(item, actualIndex)}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
