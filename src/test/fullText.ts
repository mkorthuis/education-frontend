import type { MatcherFunction } from '@testing-library/react';

const normalized = (node: Element) => (node.textContent ?? '').replace(/\s+/g, ' ').trim();

/**
 * Finds text the page shows as one piece though it's split across elements, as around a place's
 * name, which is marked so a browser translating the page leaves it as it is: the innermost element
 * whose whole text is the text given, or contains the pattern.
 */
export const fullText = (text: string | RegExp): MatcherFunction => (_content, element) => {
  const matches = (node: Element) => typeof text === 'string' ? normalized(node) === text : text.test(normalized(node));
  return !!element && matches(element) && !Array.from(element.children).some(matches);
};
