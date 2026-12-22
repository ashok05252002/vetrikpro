/** The shape of public/brand-assets/manifest.json. Coordinates are pixels at the template's native size. */

export type FontKind = 'heading' | 'body';
export type Align = 'left' | 'center' | 'right';
export type Variant = 'dark' | 'light';

export interface TextLayer {
    type: 'text';
    text?: string;
    field?: string;
    template?: string;
    x?: number;
    y?: number;
    align?: Align;
    maxWidth?: number;
    font: FontKind;
    weight: number;
    fontSize: number;
    minFontSize?: number;
    color: string;
    letterSpacing?: number;
    lineHeight?: number;
    maxLines?: number;
    hideIfEmpty?: string;
    gapAfter?: number;
    editable?: boolean;
}

export interface FillLayer {
    type: 'fill';
    color: string;
}

export interface ImageLayer {
    type: 'image';
    src?: string;
    field?: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fit?: 'contain' | 'cover' | 'fill';
    optional?: boolean;
}

export interface PhotoLayer {
    type: 'photo';
    field: string;
    shape: 'circle';
    cx: number;
    cy: number;
    r: number;
    userAdjust?: boolean;
}

export interface StackLayer {
    type: 'stack';
    x: number;
    y: number;
    align?: Align;
    items: TextLayer[];
}

export interface QrLayer {
    type: 'qr';
    field: string;
    x: number;
    y: number;
    size: number;
    color: string;
    background: string;
    errorCorrection?: 'L' | 'M' | 'Q' | 'H';
}

export type Layer = FillLayer | ImageLayer | PhotoLayer | TextLayer | StackLayer | QrLayer;

export interface Template {
    id: string;
    name: string;
    category: string;
    size?: [number, number];
    adminOnly?: boolean;
    variants?: Variant[];
    kind?: 'html';
    export?: { format: string; filename: string };
    print?: { widthMm: number; heightMm: number; dpi: number };
    layers?: Layer[];
    sides?: Record<string, { layers: Layer[] }>;
    templateFile?: string;
    assets?: Record<string, string>;
}

export interface Manifest {
    version: number;
    brand: {
        colors: Record<string, string>;
        fonts: Record<FontKind, { family: string; files: Record<string, string> }>;
        company: Record<string, string>;
    };
    templates: Template[];
    downloads: { folders: string[] };
}

/** Values a template is filled with, by manifest field name. */
export type Fields = Record<string, string | null | undefined>;

/** Pan and zoom of the photo, relative to the circle: offsets in radii, zoom 1 = just covers. */
export interface PhotoAdjust {
    zoom: number;
    dx: number;
    dy: number;
}

export const DEFAULT_ADJUST: PhotoAdjust = { zoom: 1, dx: 0, dy: 0 };
