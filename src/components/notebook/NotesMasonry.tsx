import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

interface NotesMasonryProps {
  children: React.ReactNode;
  /** Narrowest a column may get; same meaning as a CSS `column-width`. */
  minColumnWidth?: number;
  gap?: number;
}

/**
 * Masonry that actually fills the shortest column.
 *
 * CSS `columns` balances greedily and can end with one lonely card in the last
 * column, which reads as a blank column. Here every card is measured at its
 * real width and assigned to the column with the least height so far; columns
 * all have the same width, so a card's height never changes when it moves.
 */
export const NotesMasonry: React.FC<NotesMasonryProps> = ({
  children,
  minColumnWidth = 215,
  gap = 14,
}) => {
  const items = React.Children.toArray(children);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [columnCount, setColumnCount] = useState(1);
  const [assignment, setAssignment] = useState<number[]>([]);

  // Column count tracks the box the same way `columns: <width>` did.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      const next = Math.max(
        1,
        Math.floor((host.clientWidth + gap) / (minColumnWidth + gap))
      );
      setColumnCount((previous) => (previous === next ? previous : next));
    };
    update();
    // The window listener covers a viewport change even when the tab was in the
    // background and the ResizeObserver notifications were still pending.
    window.addEventListener('resize', update);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => {
      window.removeEventListener('resize', update);
      observer.disconnect();
    };
  }, [gap, minColumnWidth]);

  const rebalance = useCallback(() => {
    const count = Math.max(1, columnCount);
    if (!items.length) {
      setAssignment((previous) => (previous.length ? [] : previous));
      return;
    }

    const heights = itemRefs.current
      .slice(0, items.length)
      .map((element) => (element ? element.offsetHeight : 0));

    const totals = new Array(count).fill(0);
    const next = heights.map((height, index) => {
      let target = 0;
      if (index < count) {
        // First pass: one card per column so the very first layout is spread.
        target = index;
      } else {
        for (let column = 1; column < count; column += 1) {
          if (totals[column] < totals[target]) target = column;
        }
      }
      totals[target] += height + gap;
      return target;
    });

    setAssignment((previous) =>
      previous.length === next.length && previous.every((value, index) => value === next[index])
        ? previous
        : next
    );
  }, [columnCount, items.length, gap]);

  const rebalanceRef = useRef(rebalance);
  useLayoutEffect(() => {
    rebalanceRef.current = rebalance;
  }, [rebalance]);

  // Re-pack whenever the cards change, the width changes or a card resizes.
  useLayoutEffect(() => {
    rebalance();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => rebalanceRef.current());
    itemRefs.current.slice(0, items.length).forEach((element) => {
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [rebalance, items.length]);

  const columns = Array.from({ length: columnCount }, (_, column) => (
    <div key={column} className="flex min-w-0 flex-1 flex-col gap-3.5">
      {items.map((child, index) => {
        const target = assignment[index] ?? index % columnCount;
        if (target !== column) return null;
        const key = React.isValidElement(child) && child.key != null ? String(child.key) : String(index);
        return (
          <div
            key={key}
            ref={(element) => {
              itemRefs.current[index] = element;
            }}
            className="min-w-0"
          >
            {child}
          </div>
        );
      })}
    </div>
  ));

  return (
    <div ref={hostRef} className="flex w-full items-start gap-3.5">
      {columns}
    </div>
  );
};
