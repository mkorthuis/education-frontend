import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * A page's choices in its address (?town=113&home=400000), so a link opens it filled in. The second value changes some of them
 * in place (null takes one out), and only when that changes the address: each change counts as a page view.
 */
export const useLinkParams = (): [URLSearchParams, (changes: Record<string, string | null>) => void] => {
  const [params, setParams] = useSearchParams();
  const update = useCallback((changes: Record<string, string | null>) => {
    const current = new URLSearchParams(window.location.search);
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([key, value]) => (value === null ? next.delete(key) : next.set(key, value)));
    if (next.toString() !== current.toString()) setParams(next, { replace: true });
  }, [setParams]);
  return [params, update];
};
