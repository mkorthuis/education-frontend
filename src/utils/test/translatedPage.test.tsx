import React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { keepWorkingWhenTranslated, spaceKeptText } from '../translatedPage';

/**
 * Translates the page as Chrome and Google Translate do: a <font> with the translation goes in just
 * before each text, and the text is dropped. Returns a way to show the original again.
 */
const translate = async (root: HTMLElement) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  const swaps = texts.filter(text => text.nodeValue?.trim()).map(text => {
    const font = document.createElement('font');
    font.appendChild(document.createElement('font')).textContent = `[es]${text.nodeValue}`;
    text.parentNode!.insertBefore(font, text);
    text.parentNode!.removeChild(text);
    return { text, font };
  });
  // The swaps are noticed after the translator's turn
  await new Promise(resolve => setTimeout(resolve, 0));
  // Google's "Show original": each text goes into its emptied element, then takes the element's place
  return () => swaps.forEach(({ text, font }) => {
    if (!font.parentNode) return;
    font.replaceChildren();
    font.appendChild(text);
    font.parentNode.insertBefore(text, font);
    font.parentNode.removeChild(font);
  });
};

const Figure = ({ year, estimated = false, about = false }: { year: string; estimated?: boolean; about?: boolean }) => (
  <p>{about && 'About '}Since {year}{estimated && ', estimated'}</p>
);

describe('a translated page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('crashes React when it removes text the translator replaced, unless kept working', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, rerender } = render(<Figure year="2024" estimated />);
    await translate(container);
    expect(() => rerender(<Figure year="2024" />)).toThrow(/not a child/);
  });

  describe('kept working', () => {
    beforeAll(() => keepWorkingWhenTranslated());

    it("shows a changed figure, not the translation of the one before", async () => {
      const { container, rerender } = render(<Figure year="2024" />);
      await translate(container);
      expect(container.textContent).toBe('[es]Since [es]2024');
      rerender(<Figure year="2025" />);
      // Back to be translated again; the rest stays translated
      expect(container.textContent).toBe('[es]Since 2025');
    });

    it('removes and adds text around translated text, in order', async () => {
      const { container, rerender } = render(<Figure year="2024" estimated />);
      await translate(container);
      rerender(<Figure year="2024" />);
      expect(container.textContent).toBe('[es]Since [es]2024');
      rerender(<Figure year="2024" about />);
      expect(container.textContent).toBe('About Since [es]2024');
    });

    it('leaves the translator to show the original, which React can still change', async () => {
      const { container, rerender } = render(<Figure year="2024" estimated />);
      const showOriginal = await translate(container);
      showOriginal();
      expect(container.textContent).toBe('Since 2024, estimated');
      rerender(<Figure year="2025" />);
      expect(container.textContent).toBe('Since 2025');
    });

    it("leaves pages that aren't translated as they were", () => {
      const { container, rerender } = render(<Figure year="2024" estimated />);
      rerender(<Figure year="2025" about />);
      expect(container.innerHTML).toBe('<p>About Since 2025</p>');
      expect(() => container.removeChild(document.createElement('div'))).toThrow();
    });
  });

  describe('spaces beside names the translator leaves as they are', () => {
    afterEach(() => {
      document.documentElement.className = '';
      document.body.innerHTML = '';
    });
    const kept = (html: string) => {
      document.body.innerHTML = html;
      spaceKeptText();
      return [...document.querySelectorAll<HTMLElement>('[translate="no"]')].map(element => element.dataset.space ?? '');
    };

    it('marks a name a word touches, on the side it touches', () => {
      document.documentElement.className = 'translated-ltr';
      expect(kept('<h1><font>Personal para</font><span translate="no">Rye</span><font>Distrito escolar</font></h1>')).toEqual(['before after']);
      expect(kept('<p><font>El estado proporcionó</font><span translate="no">Rye</span><font>4,73 millones</font></p>')).toEqual(['before after']);
      // In a link, on the same line; the site's separators have spaces both sides
      expect(kept('<p><font>Ubicado en</font><a href="/"><span translate="no">Rye</span></a><font>· Grados K-8</font></p>')).toEqual(['before after']);
    });

    it('leaves alone a name with a space or punctuation beside it, or starting or ending its line', () => {
      document.documentElement.className = 'translated-ltr';
      expect(kept('<p><font>Cuentas de libertad educativa </font><span translate="no">(EFAs)</span><font>, que</font></p>')).toEqual(['']);
      expect(kept('<p><font>Pagado con </font><span translate="no">EFAs</span></p><p><span translate="no">Rye</span>.</p>')).toEqual(['', '']);
      // A tab's label, beside the other tabs
      expect(kept('<div><button><font>INSCRIPCIÓN</font></button><button><span translate="no">EFAs</span></button><button><font>PREGUNTAR</font></button></div>')).toEqual(['']);
    });

    it('marks nothing on a page that is not translated', () => {
      expect(kept('<h1>Staff for<span translate="no">Rye</span>School District</h1>')).toEqual(['']);
    });
  });
});
