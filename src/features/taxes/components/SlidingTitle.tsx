import React, { useLayoutEffect, useRef } from 'react';
import { Box, useMediaQuery } from '@mui/material';
import PinnedTitle from './PinnedTitle';

// How far the page scrolls while the title crosses from one place to the other
const DISTANCE = 160;

/** Marks the element whose left edge the title starts from: the choices and the results together */
export const slidesFrom = { 'data-slides-from': true };

/**
 * The page's title, over the results. At the top of the page it starts at the left edge, as on the site's other pages, and it
 * moves over the results as the page scrolls, where the later titles show. Its rule stays put. For someone who asks for less
 * motion it's in one place or the other.
 */
const SlidingTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const words = useRef<HTMLSpanElement>(null);
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  useLayoutEffect(() => {
    const place = () => {
      const title = words.current?.parentElement;
      const from = title?.closest('[data-slides-from]');
      if (!title || !from) return;
      const across = title.getBoundingClientRect().left - from.getBoundingClientRect().left;
      const scrolled = Math.min(Math.max(window.scrollY / DISTANCE, 0), 1);
      const moved = still ? Math.round(scrolled) : scrolled * scrolled * (3 - 2 * scrolled);
      words.current!.style.transform = `translateX(${-across * (1 - moved)}px)`;
    };
    place();
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
    };
  }, [still]);
  return (
    <PinnedTitle component="h1" wide>
      <Box component="span" ref={words} sx={{ display: 'inline-block', whiteSpace: 'nowrap', willChange: 'transform' }}>{children}</Box>
    </PinnedTitle>
  );
};

export default SlidingTitle;
