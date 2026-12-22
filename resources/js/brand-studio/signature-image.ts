import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { canvasToBlob, loadImage } from './engine';
import type { Variant } from './types';

/*
 * The email signature as a picture, for email apps where pasting HTML does
 * not work well (Outlook desktop in particular). It follows
 * templates/email-signature/signature.html: same text, icons, sizes and
 * colours, 600 px wide. PNG is drawn at 2× with a still banner; GIF at 1×
 * with the animated banner. A picture has no clickable links.
 */

export interface SignatureValues {
    fullName: string;
    designation: string;
    phone: string;
    email: string;
}

export interface SignatureCompany {
    name: string;
    website: string;
    cin: string;
    office: string;
}

const WIDTH = 600;
const FONT = 'Arial, Helvetica, sans-serif';
const INK = '#0E1410';
const LEAF = '#627E3A';
const TEXT = '#3E4340';
const RULE = '#D9E3CC';
const FOOT = '#9FA19F';
const ICON = 16;
const ICON_GAP = 7;
const LINE = 22;
const BANNER_H = 110;

const DIR = 'templates/email-signature/';
type IconName = 'phone' | 'mail' | 'web' | 'office';

/** One item on a contact line: an icon and its text. */
type Item = { icon: IconName; text: string };

interface Layout {
    height: number;
    nameY: number;
    roleY: number;
    role: string;
    contactY: number;
    contact: Item[][];
    bannerY: number;
    footY: number;
    footer: string[];
}

const SEP = '   |   ';

function layout(values: SignatureValues, company: SignatureCompany): Layout {
    const m = document.createElement('canvas').getContext('2d')!;
    m.font = `13px ${FONT}`;
    const itemWidth = (item: Item) => ICON + ICON_GAP + m.measureText(item.text).width;
    const lineWidth = (items: Item[]) => items.reduce((w, it) => w + itemWidth(it), 0) + (items.length - 1) * m.measureText(SEP).width;

    const pairs: Item[][] = [
        [
            { icon: 'phone', text: values.phone },
            { icon: 'mail', text: values.email },
        ],
        [
            { icon: 'web', text: company.website },
            { icon: 'office', text: company.office },
        ],
    ];
    // Two lines as in the HTML; a pair too wide for 600 px goes on two lines.
    const contact = pairs.flatMap((pair) => (lineWidth(pair) <= WIDTH ? [pair] : pair.map((it) => [it])));

    const nameY = 4;
    const roleY = nameY + 21 + 2;
    const contactY = roleY + 17 + 10;
    const bannerY = contactY + contact.length * LINE + 12;
    const footY = bannerY + BANNER_H + 8;
    const footer = [
        `${company.name} · CIN ${company.cin}`,
        'This email and any attachments are confidential and meant only for the intended recipient.',
    ];

    return {
        height: footY + footer.length * 14 + 6,
        nameY,
        roleY,
        role: values.designation ? `${values.designation} · ${company.name}` : company.name,
        contactY,
        contact,
        bannerY,
        footY,
        footer,
    };
}

/** Everything but the banner: background, name, role, contact lines with icons, footer. */
function drawText(ctx: CanvasRenderingContext2D, l: Layout, values: SignatureValues, icons: Record<IconName, HTMLImageElement>) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, WIDTH, l.height);
    ctx.textBaseline = 'top';

    const text = (t: string, x: number, y: number, size: number, color: string, bold = false) => {
        ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
        ctx.fillStyle = color;
        ctx.fillText(t, x, y);
        return ctx.measureText(t).width;
    };

    text(values.fullName, 0, l.nameY, 17, INK, true);
    text(l.role, 0, l.roleY, 13, LEAF, true);

    l.contact.forEach((items, row) => {
        const y = l.contactY + row * LINE;
        let x = 0;
        items.forEach((item, i) => {
            if (i > 0) x += text(SEP, x, y + 4.5, 13, RULE);
            ctx.drawImage(icons[item.icon], x, y + (LINE - ICON) / 2, ICON, ICON);
            x += ICON + ICON_GAP;
            x += text(item.text, x, y + 4.5, 13, TEXT);
        });
    });

    l.footer.forEach((line, i) => text(line, 0, l.footY + i * 14 + 2, 10, FOOT));
}

async function loadIcons(base: string) {
    const names: IconName[] = ['phone', 'mail', 'web', 'office'];
    const images = await Promise.all(names.map((n) => loadImage(`${base}${DIR}icons/icon-${n}.png`)));
    return Object.fromEntries(names.map((n, i) => [n, images[i]])) as Record<IconName, HTMLImageElement>;
}

/** A sharp PNG (2×) with the still banner. */
export async function signaturePng(values: SignatureValues, company: SignatureCompany, variant: Variant, base: string): Promise<Blob> {
    const [banner, icons] = await Promise.all([
        // The dark still is the first frame of the animated GIF, at 2×.
        loadImage(base + DIR + (variant === 'dark' ? 'banner-dark-static@2x.png' : 'banner-light.png')),
        loadIcons(base),
    ]);
    const l = layout(values, company);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * 2;
    canvas.height = l.height * 2;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2, 2);
    ctx.imageSmoothingQuality = 'high';
    drawText(ctx, l, values, icons);
    ctx.drawImage(banner, 0, l.bannerY, WIDTH, BANNER_H);
    return canvasToBlob(canvas);
}

/* Minimal WebCodecs ImageDecoder typing: not every TypeScript DOM library has it yet. */
interface DecodedFrame {
    image: CanvasImageSource & { duration: number | null; close(): void };
}
interface GifDecoder {
    tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
    decode(options: { frameIndex: number }): Promise<DecodedFrame>;
    close(): void;
}
type GifDecoderClass = new (init: { data: ArrayBuffer; type: string }) => GifDecoder;

export const canMakeGif = () => typeof (window as unknown as { ImageDecoder?: unknown }).ImageDecoder === 'function';

/**
 * The whole signature as an animated GIF (1×, 600 px wide): the banner's
 * own frames and timings, with the text drawn on each. One shared palette,
 * so the text does not flicker between frames.
 */
export async function signatureGif(values: SignatureValues, company: SignatureCompany, base: string): Promise<Blob> {
    const Decoder = (window as unknown as { ImageDecoder?: GifDecoderClass }).ImageDecoder;
    if (!Decoder) throw new Error('This browser cannot make the animated GIF. Please use Chrome or Edge, or download the PNG.');

    const [data, icons] = await Promise.all([fetch(base + DIR + 'banner-dark.gif').then((r) => r.arrayBuffer()), loadIcons(base)]);
    const decoder = new Decoder({ data, type: 'image/gif' });
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;

    const l = layout(values, company);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = l.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

    const frames: { pixels: Uint8ClampedArray; delay: number }[] = [];
    for (let i = 0; i < count; i++) {
        const { image } = await decoder.decode({ frameIndex: i });
        drawText(ctx, l, values, icons);
        ctx.drawImage(image, 0, l.bannerY, WIDTH, BANNER_H);
        // Duration is in microseconds; GIF delays are in hundredths, gifenc takes ms.
        frames.push({ pixels: ctx.getImageData(0, 0, WIDTH, l.height).data, delay: Math.max(20, Math.round((image.duration ?? 100_000) / 1000)) });
        image.close();
    }
    decoder.close();

    // One palette from every frame together.
    const all = new Uint8ClampedArray(frames.reduce((n, f) => n + f.pixels.length, 0));
    let offset = 0;
    for (const f of frames) {
        all.set(f.pixels, offset);
        offset += f.pixels.length;
    }
    const palette = quantize(all, 256);

    const gif = GIFEncoder();
    frames.forEach((f, i) =>
        gif.writeFrame(applyPalette(f.pixels, palette), WIDTH, l.height, { palette: i === 0 ? palette : undefined, delay: f.delay }),
    );
    gif.finish();
    return new Blob([gif.bytes()], { type: 'image/gif' });
}
