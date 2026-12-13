import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './ui';

/**
 * End of a paged list: loads the next page by itself when this element scrolls into view
 * (IntersectionObserver, with some margin so it starts a bit earlier). The button stays as a
 * fallback: for browsers without IntersectionObserver, or after a failed page.
 */
export function LoadMore({
  hasMore,
  loading,
  onLoad,
  auto = true,
}: {
  hasMore: boolean;
  loading: boolean;
  onLoad: () => void;
  /** false after a failed page: no automatic retries in a loop, the button retries on demand. */
  auto?: boolean;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const onLoadRef = useRef(onLoad);
  useEffect(() => {
    onLoadRef.current = onLoad;
  }, [onLoad]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !auto || !hasMore || loading || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadRef.current();
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [auto, hasMore, loading]);

  if (!hasMore) return null;
  return (
    <div ref={ref} className="flex justify-center py-2">
      <Button onClick={onLoad} loading={loading}>
        {t('search.more')}
      </Button>
    </div>
  );
}
