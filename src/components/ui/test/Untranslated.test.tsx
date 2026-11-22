import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { keepNames, PlaceName } from '../Untranslated';

const html = (node: React.ReactNode) => render(<p>{node}</p>).container.firstElementChild!.innerHTML;

describe('names and terms a translating browser leaves as they are', () => {
  it('marks a place name, leaving the words around it to translate', () => {
    expect(html(<>The state provided <PlaceName>Rye</PlaceName> $1M.</>)).toBe('The state provided <span translate="no">Rye</span> $1M.');
    expect(html(keepNames('Weare School District', ['Weare']))).toBe('<span translate="no">Weare</span> School District');
  });

  it('marks every name given wherever it appears, the longest first, as whole words only', () => {
    expect(html(keepNames('Concord High School in Concord', ['Concord', 'Concord High School'])))
      .toBe('<span translate="no">Concord High School</span> in <span translate="no">Concord</span>');
    expect(html(keepNames('Ryegate and Rye', ['Rye']))).toBe('Ryegate and <span translate="no">Rye</span>');
    expect(html(keepNames("Hale's Location (Carroll County) School District", ["Hale's Location (Carroll County)"])))
      .toBe('<span translate="no">Hale\'s Location (Carroll County)</span> School District');
  });

  it('marks the terms that translate wrongly, with or without names', () => {
    expect(html(keepNames('Paid With EFAs'))).toBe('Paid With <span translate="no">EFAs</span>');
    expect(html(keepNames('Students Using an EFA'))).toBe('Students Using an EFA');
    expect(html(keepNames('Concord Raises for Schools (SWEPT)', ['Concord'])))
      .toBe('<span translate="no">Concord</span> Raises for Schools (<span translate="no">SWEPT</span>)');
  });

  it('leaves text with nothing to mark as it was', () => {
    expect(keepNames('State Average', ['Concord', null, undefined, ''])).toBe('State Average');
  });
});
