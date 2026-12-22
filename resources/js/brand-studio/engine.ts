import QRCode from 'qrcode';
import { fitText, layerText, layoutStack, type Measure } from './fit';
import type { Align, Fields, FontKind, Layer, Manifest, PhotoAdjust, PhotoLayer, QrLayer, TextLayer, Variant } from './types';

/*
 * The generic renderer: draws any template from the manifest on a canvas at
 * its native size. Layouts live only in the manifest; nothing here knows a
 * particular template.
 */

/** Our own family names, so the app's fonts never stand in for the brand's. */
const FAMILY: Record<FontKind, string> = { heading: 'VB Heading', body: 'VB Body' };

let manifestPromise: Promise<Manifest> | null = null;
let fontsPromise: Promise<void> | null = null;
const images = new Map<string, Promise<HTMLImageElement>>();

export function loadManifest(base: string): Promise<Manifest> {
    manifestPromise ??= fetch(base + 'manifest.json').then((r) => {
        if (!r.ok) throw new Error('Could not load the brand templates.');
        return r.json();
    });
    return manifestPromise;
}

/** Load every brand font weight before anything is drawn: text drawn earlier would use a fallback. */
export function loadFonts(manifest: Manifest, base: string): Promise<void> {
    fontsPromise ??= (async () => {
        const faces = (Object.keys(FAMILY) as FontKind[]).flatMap((kind) =>
            Object.entries(manifest.brand.fonts[kind].files).map(([weight, file]) => new FontFace(FAMILY[kind], `url("${base}${file}")`, { weight })),
        );
        await Promise.all(faces.map((face) => face.load().then((loaded) => document.fonts.add(loaded))));
        await document.fonts.ready;
    })();
    return fontsPromise;
}

export function loadImage(url: string): Promise<HTMLImageElement> {
    let promise = images.get(url);
    if (!promise) {
        promise = new Promise((resolve, reject) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`Could not load ${url}`));
            img.src = url;
        });
        images.set(url, promise);
        promise.catch(() => images.delete(url));
    }
    return promise;
}

function fontString(layer: TextLayer, size: number): string {
    return `${layer.weight} ${size}px "${FAMILY[layer.font]}"`;
}

function applyFont(ctx: CanvasRenderingContext2D, layer: TextLayer, size: number) {
    ctx.font = fontString(layer, size);
    // letterSpacing is newer than the rest of the canvas API; where it is missing the text is just unspaced.
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${layer.letterSpacing ?? 0}px`;
}

export function measurer(ctx: CanvasRenderingContext2D, layer: TextLayer): Measure {
    return (text, size) => {
        applyFont(ctx, layer, size);
        return ctx.measureText(text).width;
    };
}

/** A sample person, the same as reference/render_preview.py draws, shown until a photo is chosen. */
export function placeholderPhoto(size = 600): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = '#C9D6B8';
    g.fillRect(0, 0, size, size);
    g.fillStyle = '#6E7270';
    const ellipse = (x0: number, y0: number, x1: number, y1: number) => {
        g.beginPath();
        g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0, Math.PI * 2);
        g.fill();
    };
    ellipse(size * 0.32, size * 0.18, size * 0.68, size * 0.54);
    ellipse(size * 0.15, size * 0.58, size * 0.85, size * 1.25);
    return c;
}

type Drawable = CanvasImageSource & { width: number; height: number };

/**
 * Where the photo sits for a given pan/zoom. Zoom 1 = the photo just covers
 * the circle; the pan is clamped so the circle is always covered.
 */
export function photoPlacement(photo: { width: number; height: number }, layer: Pick<PhotoLayer, 'cx' | 'cy' | 'r'>, adjust: PhotoAdjust) {
    const d = layer.r * 2;
    const scale = Math.max(d / photo.width, d / photo.height) * Math.max(1, adjust.zoom);
    const w = photo.width * scale;
    const h = photo.height * scale;
    const maxDx = (w / 2 - layer.r) / layer.r;
    const maxDy = (h / 2 - layer.r) / layer.r;
    const dx = Math.max(-maxDx, Math.min(maxDx, adjust.dx));
    const dy = Math.max(-maxDy, Math.min(maxDy, adjust.dy));
    return { x: layer.cx + dx * layer.r - w / 2, y: layer.cy + dy * layer.r - h / 2, w, h, dx, dy };
}

export interface RenderOptions {
    base: string;
    fields: Fields;
    variant?: Variant;
    photo?: Drawable | null;
    adjust?: PhotoAdjust;
    /** Replacement text for editable layers, keyed by layer path ("3", or "2.1" in a stack). */
    overrides?: Record<string, string>;
}

function srcOf(src: string, variant: Variant | undefined, base: string) {
    return base + src.replace('{variant}', variant ?? 'dark');
}

/** Fetch every image the layers need, so drawing itself is one synchronous pass (no flicker). */
async function preload(layers: Layer[], opts: RenderOptions) {
    const out = new Map<Layer, HTMLImageElement | null>();
    await Promise.all(
        layers
            .filter((l): l is Extract<Layer, { type: 'image' }> => l.type === 'image')
            .map(async (layer) => {
                const url = layer.src ? srcOf(layer.src, opts.variant, opts.base) : layer.field ? opts.fields[layer.field] : null;
                if (!url) {
                    out.set(layer, null);
                    return;
                }
                try {
                    out.set(layer, await loadImage(url));
                } catch (error) {
                    if (!layer.optional) throw error;
                    out.set(layer, null);
                }
            }),
    );
    return out;
}

function alignedX(x: number, width: number, align: Align = 'left') {
    return align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
}

function drawLines(
    ctx: CanvasRenderingContext2D,
    layer: TextLayer,
    lines: string[],
    size: number,
    lineHeight: number,
    x: number,
    top: number,
    align?: Align,
) {
    applyFont(ctx, layer, size);
    ctx.fillStyle = layer.color;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    // y is the TOP of the box: the font's ascent puts the baseline below it.
    const ascent = ctx.measureText('Hg').fontBoundingBoxAscent;
    lines.forEach((line, i) => {
        const width = ctx.measureText(line).width;
        ctx.fillText(line, alignedX(x, width, align), top + i * lineHeight + ascent);
    });
}

function drawQr(ctx: CanvasRenderingContext2D, layer: QrLayer, text: string) {
    if (!text) return;
    const qr = QRCode.create(text, { errorCorrectionLevel: layer.errorCorrection ?? 'M' });
    const n = qr.modules.size;
    ctx.fillStyle = layer.background;
    ctx.fillRect(layer.x, layer.y, layer.size, layer.size);
    ctx.fillStyle = layer.color;
    // Whole-pixel edges per module, so the code stays crisp at any size.
    const edge = (i: number) => Math.round((i * layer.size) / n);
    for (let row = 0; row < n; row++) {
        for (let col = 0; col < n; col++) {
            if (qr.modules.get(row, col)) {
                ctx.fillRect(layer.x + edge(col), layer.y + edge(row), edge(col + 1) - edge(col), edge(row + 1) - edge(row));
            }
        }
    }
}

let placeholder: HTMLCanvasElement | null = null;

/** Draw the layers onto the canvas, which is resized to the template's native size. */
export async function renderLayers(canvas: HTMLCanvasElement, size: [number, number], layers: Layer[], opts: RenderOptions) {
    const loaded = await preload(layers, opts);
    const [width, height] = size;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    layers.forEach((layer, index) => {
        switch (layer.type) {
            case 'fill':
                ctx.fillStyle = layer.color;
                ctx.fillRect(0, 0, width, height);
                break;

            case 'image': {
                const img = loaded.get(layer);
                if (!img) break;
                if (layer.fit === 'contain' || layer.fit === 'cover') {
                    const scale = (layer.fit === 'contain' ? Math.min : Math.max)(layer.width / img.width, layer.height / img.height);
                    const w = img.width * scale;
                    const h = img.height * scale;
                    ctx.drawImage(img, layer.x + (layer.width - w) / 2, layer.y + (layer.height - h) / 2, w, h);
                } else {
                    ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
                }
                break;
            }

            case 'photo': {
                const photo = opts.photo ?? (placeholder ??= placeholderPhoto());
                const p = photoPlacement(photo, layer, opts.adjust ?? { zoom: 1, dx: 0, dy: 0 });
                ctx.save();
                ctx.beginPath();
                ctx.arc(layer.cx, layer.cy, layer.r, 0, Math.PI * 2);
                ctx.clip();
                ctx.drawImage(photo, p.x, p.y, p.w, p.h);
                ctx.restore();
                break;
            }

            case 'text': {
                if (layer.hideIfEmpty && !opts.fields[layer.hideIfEmpty]) break;
                const fitted = fitText(layerText(layer, opts.fields, opts.overrides?.[String(index)]), layer, measurer(ctx, layer));
                drawLines(ctx, layer, fitted.lines, fitted.size, fitted.lineHeight, layer.x ?? 0, layer.y ?? 0, layer.align);
                break;
            }

            case 'stack': {
                const overrides = Object.fromEntries(
                    Object.entries(opts.overrides ?? {})
                        .filter(([key]) => key.startsWith(`${index}.`))
                        .map(([key, value]) => [Number(key.split('.')[1]), value]),
                );
                layoutStack(layer.y, layer.items, opts.fields, (item) => measurer(ctx, item), overrides).forEach(({ layer: item, fitted, top }) =>
                    drawLines(ctx, item, fitted.lines, fitted.size, fitted.lineHeight, layer.x, top, layer.align),
                );
                break;
            }

            case 'qr':
                drawQr(ctx, layer, opts.fields[layer.field] ?? '');
                break;
        }
    });
}

/** Editable text layers of a template, with their path and pre-filled text. */
export function editableLayers(layers: Layer[], fields: Fields): { path: string; text: string; maxLines: number }[] {
    const out: { path: string; text: string; maxLines: number }[] = [];
    layers.forEach((layer, i) => {
        if (layer.type === 'text' && layer.editable) out.push({ path: String(i), text: layerText(layer, fields), maxLines: layer.maxLines ?? 1 });
        if (layer.type === 'stack')
            layer.items.forEach((item, j) => {
                if (item.editable) out.push({ path: `${i}.${j}`, text: layerText(item, fields), maxLines: item.maxLines ?? 1 });
            });
    });
    return out;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not make the image.'))), type));
}

export function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
