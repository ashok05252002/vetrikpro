import { cn } from '@/lib/utils';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { photoPlacement, renderLayers, type RenderOptions } from './engine';
import type { Layer, PhotoAdjust, PhotoLayer } from './types';

const MAX_ZOOM = 5;

interface Props extends RenderOptions {
    size: [number, number];
    layers: Layer[];
    /** Given, the photo can be dragged, wheel-zoomed and pinched on the preview. */
    onAdjust?: (adjust: PhotoAdjust) => void;
    className?: string;
    label: string;
}

/**
 * A live preview: the template drawn at its native size, shown scaled to fit
 * its box. Export reads the full-size canvas through the ref.
 */
const TemplateCanvas = forwardRef<HTMLCanvasElement | null, Props>(function TemplateCanvas(
    { size, layers, onAdjust, className, label, ...opts },
    ref,
) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [error, setError] = useState<string | null>(null);
    const [drawing, setDrawing] = useState(true);
    useImperativeHandle(ref, () => canvas.current!, []);

    // Draw on every change; a newer draw makes an older one's result moot.
    const generation = useRef(0);
    const drawn = useRef(false);
    useEffect(() => {
        const mine = ++generation.current;
        const offscreen = document.createElement('canvas');
        // Only the first draw shows the loading shade; redraws while dragging must not flicker.
        if (!drawn.current) setDrawing(true);
        renderLayers(offscreen, size, layers, opts)
            .then(() => {
                if (mine !== generation.current || !canvas.current) return;
                const target = canvas.current;
                target.width = offscreen.width;
                target.height = offscreen.height;
                target.getContext('2d')!.drawImage(offscreen, 0, 0);
                drawn.current = true;
                setError(null);
                setDrawing(false);
            })
            .catch((e: Error) => mine === generation.current && (setError(e.message), setDrawing(false)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [size[0], size[1], layers, opts.photo, opts.variant, opts.adjust, opts.fields, opts.overrides, opts.base]);

    // Pan and zoom, in the photo's own units so the same adjustment fits every template.
    const photoLayer = layers.find((l): l is PhotoLayer => l.type === 'photo' && !!l.userAdjust);
    const pointers = useRef(new Map<number, { x: number; y: number }>());
    const pinch = useRef<number | null>(null);
    const adjust = opts.adjust ?? { zoom: 1, dx: 0, dy: 0 };
    const interactive = !!onAdjust && !!photoLayer && !!opts.photo;

    const commit = (next: PhotoAdjust) => {
        if (!photoLayer || !opts.photo || !onAdjust) return;
        const zoom = Math.max(1, Math.min(MAX_ZOOM, next.zoom));
        const p = photoPlacement(opts.photo, photoLayer, { ...next, zoom });
        onAdjust({ zoom, dx: p.dx, dy: p.dy });
    };

    const unitsPerPixel = () => (canvas.current ? canvas.current.width / canvas.current.getBoundingClientRect().width : 1);

    useEffect(() => {
        const el = canvas.current;
        if (!el || !interactive) return;
        // A non-passive listener, so the page does not scroll while zooming the photo.
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            commit({ ...adjust, zoom: adjust.zoom * Math.exp(-e.deltaY * 0.0015) });
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    });

    return (
        <div className={cn('relative', className)}>
            <canvas
                ref={canvas}
                role="img"
                aria-label={label}
                width={size[0]}
                height={size[1]}
                className={cn(
                    'block h-auto w-full rounded-md bg-neutral-100 shadow-sm',
                    interactive && 'cursor-grab touch-none active:cursor-grabbing',
                )}
                style={{ aspectRatio: `${size[0]} / ${size[1]}` }}
                onPointerDown={(e) => {
                    if (!interactive) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                }}
                onPointerMove={(e) => {
                    if (!interactive || !pointers.current.has(e.pointerId) || !photoLayer) return;
                    const last = pointers.current.get(e.pointerId)!;
                    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                    if (pointers.current.size === 2) {
                        const [a, b] = [...pointers.current.values()];
                        const distance = Math.hypot(a.x - b.x, a.y - b.y);
                        if (pinch.current) commit({ ...adjust, zoom: (adjust.zoom * distance) / pinch.current });
                        pinch.current = distance;
                        return;
                    }
                    const k = unitsPerPixel() / photoLayer.r;
                    commit({ ...adjust, dx: adjust.dx + (e.clientX - last.x) * k, dy: adjust.dy + (e.clientY - last.y) * k });
                }}
                onPointerUp={(e) => {
                    pointers.current.delete(e.pointerId);
                    pinch.current = null;
                }}
                onPointerCancel={(e) => {
                    pointers.current.delete(e.pointerId);
                    pinch.current = null;
                }}
            />
            {drawing && <div className="bg-background/40 pointer-events-none absolute inset-0 animate-pulse rounded-md" aria-hidden />}
            {error && <p className="text-destructive mt-2 text-sm">{error}</p>}
        </div>
    );
});

export default TemplateCanvas;
