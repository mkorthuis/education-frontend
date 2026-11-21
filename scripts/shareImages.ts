/**
 * Draws the share images (src/seo/shareImage.ts) for scripts/prerender.ts: each a 1200 x 630 JPEG in
 * dist/share/, named for its content (district/113-1a2b3c4d5e.jpg) so a link preview cached by
 * Facebook or Slack is refreshed when the picture changes. Satori lays the picture out, resvg draws
 * it and jpeg-js saves it; fonts are Roboto, as on the site, and the icon is public/favicon.svg.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ReactNode } from 'react';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import { SHARE_IMAGE_SIZE, ShareFigure, ShareImage, titleLines } from '@/seo/shareImage';

const PHOTOS = path.resolve(process.cwd(), 'share-photos');
const { width: WIDTH, height: HEIGHT } = SHARE_IMAGE_SIZE;
const BANNER = 330;
const SIDE = 64;

// From src/theme/tokens.ts; the figures are in the brand's darker blue
const color = {
  primaryDark: '#1565c0',
  text: 'rgba(0, 0, 0, 0.87)',
  textMuted: 'rgba(0, 0, 0, 0.6)',
  surface: '#ffffff',
  rule: 'rgba(0, 0, 0, 0.12)',
};

// Satori takes React-shaped elements; these build them without React
type Element = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Element | string)[]): Element =>
  ({ type, props: { style, children: children.length === 1 ? children[0] : children } });
const text = (style: Record<string, unknown>, value: string) => h('div', { display: 'flex', ...style }, value);
const img = (src: string, width: number, height: number): Element => ({ type: 'img', props: { src, width, height } });
const dataUri = (mime: string, bytes: Buffer) => `data:${mime};base64,${bytes.toString('base64')}`;

/** The photos in share-photos/, e.g. "schools/20345.jpg" */
export const sharePhotos = async (): Promise<Set<string>> => {
  const files = await readdir(PHOTOS, { recursive: true });
  return new Set(files.filter(file => file.endsWith('.jpg')).map(file => file.split(path.sep).join('/')));
};

// One figure: the number, what it is, its year and the state's. Every column has the same four lines
// (an empty last one where there's no statewide figure) so they line up.
const figure = (fig: ShareFigure, first: boolean) =>
  h('div', { display: 'flex', flexDirection: 'column', flexGrow: 1, flexBasis: 0, minWidth: 0, ...(first ? {} : { borderLeft: `2px solid ${color.rule}`, paddingLeft: 24 }) },
    text({ fontSize: 62, fontWeight: 700, color: color.primaryDark, letterSpacing: -1, lineHeight: 1 }, fig.value),
    text({ fontSize: 25, fontWeight: 500, color: color.text, marginTop: 14 }, fig.label),
    text({ fontSize: 24, color: color.textMuted, marginTop: 6 }, fig.period),
    text({ fontSize: 24, color: color.textMuted, marginTop: 2, height: 30 }, fig.state ? `Statewide ${fig.state}` : ''),
  );

const layout = (image: ShareImage, photo: string, icon: string): Element => {
  // A page with no figures has the photo at full height rather than an empty panel
  const banner = image.figures.length ? BANNER : HEIGHT;
  const { size, lines } = titleLines(image.title);
  const layer = { display: 'flex', position: 'absolute', top: 0, left: 0, width: WIDTH, height: banner };
  return h('div', { display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: color.surface, fontFamily: 'Roboto' },
    h('div', { display: 'flex', position: 'relative', width: WIDTH, height: banner, overflow: 'hidden' },
      // The photo is cropped to the full image, so the banner shows its middle
      h('div', { ...layer, overflow: 'hidden', alignItems: 'center' }, img(photo, WIDTH, HEIGHT)),
      h('div', { ...layer, backgroundImage: 'linear-gradient(to bottom, rgba(0, 0, 0, 0.35), rgba(0, 0, 0, 0.7))' }),
      // Positioned like the layers under it, so it's drawn after them rather than under them
      h('div', { display: 'flex', flexDirection: 'column', position: 'relative', flex: 1, justifyContent: 'space-between', padding: `30px ${SIDE}px 28px` },
        h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
          h('div', { display: 'flex', alignItems: 'center' },
            img(icon, 52, 52),
            text({ fontSize: 30, fontWeight: 500, color: '#ffffff', marginLeft: 16 }, 'NH Education Facts'),
          ),
          text({ fontSize: 30, fontWeight: 500, color: '#ffffff' }, 'www.nhfacts.com'),
        ),
        h('div', { display: 'flex', flexDirection: 'column' },
          ...lines.map(line => text({ fontSize: size, fontWeight: 700, color: '#ffffff', letterSpacing: -1.5, lineHeight: 1.1 }, line)),
          text({ fontSize: 34, color: 'rgba(255, 255, 255, 0.9)', marginTop: 6 }, image.place),
        ),
      ),
    ),
    ...(image.figures.length
      ? [h('div', { display: 'flex', flexDirection: 'column', flex: 1, padding: `34px ${SIDE}px 20px`, justifyContent: 'space-between' },
          h('div', { display: 'flex' }, ...image.figures.map((fig, i) => figure(fig, i === 0))),
          text({ fontSize: 20, color: color.textMuted }, 'Source: NH Department of Education'),
        )]
      : []),
  );
};

/** Draws every image into dist/share/; returns each one's address on the site, by key */
export const renderShareImages = async (images: ShareImage[], dist: string): Promise<Map<string, string>> => {
  const fontFile = (weight: number) => readFile(path.resolve(process.cwd(), `node_modules/@fontsource/roboto/files/roboto-latin-${weight}-normal.woff`));
  const fonts = await Promise.all(([400, 500, 700] as const).map(async weight => ({ name: 'Roboto', weight, style: 'normal' as const, data: await fontFile(weight) })));
  const icon = dataUri('image/svg+xml', await readFile(path.resolve(process.cwd(), 'public/favicon.svg')));
  const photos = new Map<string, string>();
  const urls = new Map<string, string>();
  for (const image of images) {
    if (!photos.has(image.photo)) photos.set(image.photo, dataUri('image/jpeg', await readFile(path.join(PHOTOS, image.photo))));
    const svg = await satori(layout(image, photos.get(image.photo)!, icon) as unknown as ReactNode, { width: WIDTH, height: HEIGHT, fonts });
    const drawn = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } }).render();
    const { data } = jpeg.encode({ data: drawn.pixels, width: drawn.width, height: drawn.height }, 82);
    const url = `/share/${image.key}-${createHash('sha256').update(data).digest('hex').slice(0, 10)}.jpg`;
    await mkdir(path.dirname(path.join(dist, url)), { recursive: true });
    await writeFile(path.join(dist, url), data);
    urls.set(image.key, url);
  }
  return urls;
};
