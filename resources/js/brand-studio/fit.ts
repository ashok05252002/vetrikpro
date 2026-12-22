import type { Fields, TextLayer } from './types';

/** Width of `text` at `size` px in the layer's font. Supplied by the canvas, or a stub in tests. */
export type Measure = (text: string, size: number) => number;

export interface FittedText {
    size: number;
    lines: string[];
    lineHeight: number;
    /** Total height the box takes: lines × line height. */
    height: number;
}

/** "{designation}" → the field's value; unknown fields become empty. */
export function fillTemplate(template: string, fields: Fields): string {
    return template.replace(/\{(\w+)\}/g, (_, key: string) => fields[key] ?? '');
}

/** The text a layer shows, before fitting. */
export function layerText(layer: TextLayer, fields: Fields, override?: string): string {
    if (override !== undefined) return override;
    if (layer.text !== undefined) return layer.text;
    if (layer.template !== undefined) return fillTemplate(layer.template, fields);
    return (layer.field && fields[layer.field]) || '';
}

/** Greedy word wrap. A single word wider than maxWidth stays on its own line (the caller shrinks it). */
export function wrap(text: string, size: number, maxWidth: number, measure: Measure): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (!current || measure(candidate, size) <= maxWidth) {
            current = candidate;
        } else {
            lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);

    return lines;
}

/** Smallest size we will go to when even minFontSize cannot hold the words, rather than cut them. */
const FLOOR = 6;

/**
 * The fit rule (manifest → units):
 *  1. shrink from fontSize toward minFontSize to fit ONE line inside maxWidth;
 *  2. only if that fails, wrap onto up to maxLines lines at the largest size
 *     where every line fits.
 * It never overflows maxWidth and never drops or cuts words: if minFontSize
 * cannot hold the text in maxLines, it keeps shrinking below it.
 */
export function fitText(text: string, layer: TextLayer, measure: Measure): FittedText {
    const maxWidth = layer.maxWidth ?? Infinity;
    const maxLines = Math.max(1, layer.maxLines ?? 1);
    const top = layer.fontSize;
    const min = Math.min(layer.minFontSize ?? top, top);
    const lh = layer.lineHeight ?? 1.2;
    const result = (size: number, lines: string[]): FittedText => ({ size, lines, lineHeight: size * lh, height: lines.length * size * lh });

    if (text.trim() === '') return result(top, []);

    for (let s = top; s >= min; s--) {
        if (measure(text, s) <= maxWidth) return result(s, [text]);
    }

    if (maxLines > 1) {
        for (let s = top; s >= min; s--) {
            const lines = wrap(text, s, maxWidth, measure);
            if (lines.length <= maxLines && lines.every((line) => measure(line, s) <= maxWidth)) return result(s, lines);
        }
    }

    // Below the minimum: the last resort, so nothing is cut or overflows.
    for (let s = min - 1; s >= FLOOR; s--) {
        const lines = maxLines > 1 ? wrap(text, s, maxWidth, measure) : [text];
        if (lines.length <= maxLines && lines.every((line) => measure(line, s) <= maxWidth)) return result(s, lines);
    }

    return result(FLOOR, maxLines > 1 ? wrap(text, FLOOR, maxWidth, measure) : [text]);
}

export interface PlacedText {
    layer: TextLayer;
    fitted: FittedText;
    top: number;
}

/**
 * Lay out a stack top to bottom: each item's top is the previous item's
 * bottom plus that item's gapAfter. Hidden items take no space.
 */
export function layoutStack(
    y: number,
    items: TextLayer[],
    fields: Fields,
    measureFor: (layer: TextLayer) => Measure,
    overrides: Record<number, string> = {},
): PlacedText[] {
    const placed: PlacedText[] = [];
    let cursor = y;

    items.forEach((item, i) => {
        if (item.hideIfEmpty && !fields[item.hideIfEmpty]) return;
        const fitted = fitText(layerText(item, fields, overrides[i]), item, measureFor(item));
        placed.push({ layer: item, fitted, top: cursor });
        cursor += fitted.height + (item.gapAfter ?? 0);
    });

    return placed;
}

/** "Maria Peter-{fullName}.png" → a safe file name. */
export function exportFilename(pattern: string, fields: Fields): string {
    const slug = (value: string) =>
        value
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

    return pattern.replace(/\{(\w+)\}/g, (_, key: string) => slug(fields[key] ?? '') || key);
}
