/**
 * Keeps the site working when a browser translates the page, as Chrome and Google Translate do.
 *
 * The translator puts a <font> element holding the translation in place of each piece of text, and
 * drops the text itself. React still holds the dropped text: changing it later (another year's
 * figure) changes nothing anyone sees, and moving or removing it throws, so the whole site shows
 * "Something went wrong". So each dropped text is remembered with the element put in its place, and
 * when React reaches for it, it goes back in that element's place first, to change as React asks and
 * be translated again. See https://github.com/facebook/react/issues/11538.
 */

/** Each text the translator dropped, and the element it put in its place */
const replacements = new WeakMap<Node, Node>();

/** Puts a dropped text back in place of its translation, where React left it */
const restore = (node: Node | null) => {
  if (!node || node.nodeType !== Node.TEXT_NODE || node.parentNode) return;
  const replacement = replacements.get(node);
  replacements.delete(node);
  replacement?.parentNode?.replaceChild(node, replacement);
};

/**
 * The translator's own elements, which the site never makes: what goes into them is the translator
 * at work, as when "Show original" moves each text into its element before swapping them back
 */
const translatorOwns = (node: Node) => node.nodeName === 'FONT';

// The translator also drops the spaces beside what it leaves as it is (translate="no"), running a
// place's name into the words around it: "proporcionóRye", "RyeLos estudiantes". Where a word touches
// one, it's marked for a space's room, which index.css gives only while the page is translated.

const isTranslated = () => /\btranslated-/.test(document.documentElement.className);
// Where the line starts or ends; a name's neighbours are looked for only within its line (a tab is a button)
const LINES = new Set(['BODY', 'DIV', 'P', 'LI', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LABEL', 'BUTTON']);
// What needs no space before a name (an opening bracket or quote, a dollar sign) or after it (punctuation)
const OPENING = /[\s([{"'“‘$/–-]$/;
const CLOSING = /^[\s)\]}"'”’.,;:!?%/–-]/;

/** The text just before (or after) a node on its line: '' where it starts (or ends) the line */
const besideText = (node: Node, after: boolean): string => {
  for (let current: Node | null = node; current && !LINES.has(current.nodeName); current = current.parentNode) {
    for (let sibling = after ? current.nextSibling : current.previousSibling; sibling; sibling = after ? sibling.nextSibling : sibling.previousSibling) {
      if (sibling.textContent) return sibling.textContent;
    }
  }
  return '';
};

/** Marks each name a word touches on a translated page, on the side it touches */
export const spaceKeptText = () => {
  if (!isTranslated()) return;
  document.querySelectorAll<HTMLElement>('[translate="no"]').forEach(element => {
    const text = element.textContent ?? '';
    const before = besideText(element, false);
    const after = besideText(element, true);
    const space = [
      before && !/^\s/.test(text) && !OPENING.test(before) && 'before',
      after && !/\s$/.test(text) && !CLOSING.test(after) && 'after',
    ].filter(Boolean).join(' ');
    if (space) element.dataset.space = space;
    else delete element.dataset.space;
  });
};

let installed = false;
let spacing = 0;

export const keepWorkingWhenTranslated = () => {
  if (installed || typeof MutationObserver === 'undefined') return;
  installed = true;

  // The translator inserts its element just before each text, then removes the text
  new MutationObserver(records => {
    records.forEach(record => {
      const replacement = record.previousSibling;
      if (replacement?.nodeName !== 'FONT') return;
      record.removedNodes.forEach(node => {
        if (node.nodeType === Node.TEXT_NODE) replacements.set(node, replacement);
      });
    });
    // Once a batch of the translator's work (or a change it translates) has settled
    if (isTranslated() && !spacing) {
      spacing = window.setTimeout(() => {
        spacing = 0;
        spaceKeptText();
      }, 100);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  const { appendChild, insertBefore, removeChild } = Node.prototype;
  const nodeValue = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeValue')!;

  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    restore(child);
    // Text that couldn't be put back is already gone
    if (child.nodeType === Node.TEXT_NODE && child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, child: Node | null): T {
    // The translator putting a text back in place of its translation ("Show original") is its own business
    if (child && replacements.get(node) === child) {
      replacements.delete(node);
    } else {
      if (!translatorOwns(this)) restore(node);
      restore(child);
    }
    // Before text that couldn't be put back: at the end, so nothing goes missing
    const before = child?.nodeType === Node.TEXT_NODE && child.parentNode !== this ? null : child;
    return insertBefore.call(this, node, before) as T;
  };
  Node.prototype.appendChild = function <T extends Node>(this: Node, node: T): T {
    if (!translatorOwns(this)) restore(node);
    return appendChild.call(this, node) as T;
  };
  Object.defineProperty(Node.prototype, 'nodeValue', {
    ...nodeValue,
    set(this: Node, value: string | null) {
      restore(this);
      nodeValue.set!.call(this, value);
    },
  });
};
