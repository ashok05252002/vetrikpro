/** Reading a chosen photo: checks, EXIF rotation, and a sensible working size. */

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MIN_PHOTO_SIDE = 300;
const WORKING_MAX = 2400;

export type Photo = ImageBitmap | HTMLCanvasElement;

export function photoProblem(file: File, maxKb: number): string | null {
    const name = file.name.toLowerCase();
    if (name.endsWith('.heic') || name.endsWith('.heif') || file.type.includes('heic') || file.type.includes('heif')) {
        return 'HEIC photos can’t be opened in the browser. On iPhone, share the photo as JPG (or set Camera → Formats → Most Compatible) and try again.';
    }
    if (!PHOTO_TYPES.includes(file.type)) return 'Please choose a JPG, PNG or WebP image.';
    if (file.size > maxKb * 1024) return `That photo is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${Math.round(maxKb / 1024)} MB.`;
    return null;
}

/** Decode with the EXIF orientation applied, and shrink very large photos so pan and zoom stay smooth. */
export async function decodePhoto(source: Blob): Promise<Photo> {
    const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
    if (Math.min(bitmap.width, bitmap.height) < MIN_PHOTO_SIDE) {
        bitmap.close();
        throw new Error(`That photo is too small. Please use one at least ${MIN_PHOTO_SIDE} × ${MIN_PHOTO_SIDE} pixels.`);
    }
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= WORKING_MAX) return bitmap;

    const scale = WORKING_MAX / longest;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas;
}

export async function photoFromUrl(url: string): Promise<Photo> {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error('Could not load the saved photo.');
    return decodePhoto(await response.blob());
}
