import { useEffect, useRef, useState, type RefCallback, type RefObject } from 'react';

type InfiniteScrollOptions = {
  /** Scroll container that clips the sentinel; null (or a null ref) = the viewport. */
  root: RefObject<HTMLElement | null> | null;
  /** false while a page is loading or when nothing is left, so the observer never double-fires. */
  enabled: boolean;
  onLoadMore: () => void;
  /** Start loading this far before the sentinel scrolls into view. */
  rootMargin?: string;
};

/**
 * Calls `onLoadMore` when the returned sentinel ref scrolls into view.
 * Attach it to an empty element after the last row: `<div ref={sentinel} />`.
 *
 * The observer is rebuilt when `enabled` flips back on, so a sentinel that is
 * still visible after a short page (e.g. a tall screen) fires again at once.
 */
export function useInfiniteScroll({ root, enabled, onLoadMore, rootMargin = '320px 0px' }: InfiniteScrollOptions): RefCallback<HTMLElement> {
  const onLoadMoreRef = useRef(onLoadMore);
  useEffect(() => { onLoadMoreRef.current = onLoadMore; });
  const [sentinel, setSentinel] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!sentinel || !enabled || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onLoadMoreRef.current();
    }, { root: root?.current ?? null, rootMargin });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, enabled, root, rootMargin]);

  return setSentinel;
}
