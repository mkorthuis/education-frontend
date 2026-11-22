import React from 'react';

// What a browser translating the page (Chrome, Google Translate) should leave as it is, marked with
// translate="no". The words around it are still translated.

/**
 * A district's, school's or town's name, as it is in the data: Google would make Rye "Centeno",
 * Weare "Somos" and Warren "Madriguera".
 */
export const PlaceName: React.FC<{ children: React.ReactNode }> = ({ children }) => <span translate="no">{children}</span>;

// The site's terms that translate wrongly: Google takes "EFAs" for essential fatty acids, and the
// SWEPT (the Statewide Education Property Tax) for "barrido"
const TERMS = ['EFAs', 'SWEPT'];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole words only, where the name starts or ends with a letter or digit
const wordPattern = (word: string) => `${/^\w/.test(word) ? '\\b' : ''}${escape(word)}${/\w$/.test(word) ? '\\b' : ''}`;

/**
 * Text with the place names in it, and the site's terms, left as they are, for text built around a
 * name: keepNames('Concord School District', ['Concord']) translates "School District" but not Concord
 */
export const keepNames = (text: string, names: (string | null | undefined)[] = []): React.ReactNode => {
  const words = [...names.filter((name): name is string => !!name), ...TERMS].sort((a, b) => b.length - a.length);
  const parts = text.split(new RegExp(`(${words.map(wordPattern).join('|')})`));
  if (parts.length === 1) return text;
  // One piece, as the text was: a flex box (a link beside its icon) would drop the spaces between pieces
  return <span>{parts.map((part, index) => index % 2 ? <span key={index} translate="no">{part}</span> : part)}</span>;
};
