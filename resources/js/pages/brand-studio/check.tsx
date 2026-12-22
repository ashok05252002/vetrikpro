import { loadImage, placeholderPhoto, renderLayers } from '@/brand-studio/engine';
import type { Layer, Variant } from '@/brand-studio/types';
import { useBrandManifest } from '@/brand-studio/use-brand';
import AppLayout from '@/layouts/app-layout';
import { Head } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

const BASE = '/brand-assets/';

/** The sample data reference/render_preview.py draws the previews with. */
const SAMPLE = {
    fullName: 'Maria Peter Rufin M',
    designation: 'Software Developer Intern',
    employeeCode: 'VSPL-0007',
    bloodGroup: 'B+',
    phone: '+91 98765 43210',
    emergencyContact: 'Peter Rufin · +91 98765 00000',
    dateOfJoining: '10 Dec 2026',
    validTill: '31 Mar 2027',
    cardUrl: 'https://hrms.vetrik.in/card/maria',
};

interface Case {
    key: string;
    reference: string;
    size: [number, number];
    layers: Layer[];
    variant?: Variant;
}

function Row({ item }: { item: Case }) {
    const mine = useRef<HTMLCanvasElement>(null);
    const diff = useRef<HTMLCanvasElement>(null);
    const [score, setScore] = useState<string>('…');

    useEffect(() => {
        (async () => {
            const canvas = mine.current!;
            // The reference renderer draws on white and pastes the sample avatar at 2r.
            await renderLayers(canvas, item.size, item.layers, { base: BASE, fields: SAMPLE, variant: item.variant, photo: placeholderPhoto(600) });
            const ref = await loadImage(`/brand-studio/reference/${item.reference}`);
            const [w, h] = item.size;
            const a = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
            const rc = document.createElement('canvas');
            rc.width = w;
            rc.height = h;
            const rctx = rc.getContext('2d')!;
            rctx.fillStyle = '#fff';
            rctx.fillRect(0, 0, w, h);
            rctx.drawImage(ref, 0, 0);
            const b = rctx.getImageData(0, 0, w, h).data;
            const d = diff.current!;
            d.width = w;
            d.height = h;
            const out = d.getContext('2d')!.createImageData(w, h);
            let off = 0;
            for (let i = 0; i < a.length; i += 4) {
                // Our canvas may be transparent where the reference is white.
                const alpha = a[i + 3] / 255;
                const delta = Math.max(...[0, 1, 2].map((c) => Math.abs(a[i + c] * alpha + 255 * (1 - alpha) - b[i + c])));
                const bad = delta > 64;
                if (bad) off++;
                out.data[i] = bad ? 220 : 255 - delta;
                out.data[i + 1] = bad ? 30 : 255 - delta;
                out.data[i + 2] = bad ? 30 : 255 - delta;
                out.data[i + 3] = 255;
            }
            d.getContext('2d')!.putImageData(out, 0, 0);
            setScore(`${((off / (w * h)) * 100).toFixed(2)}% of pixels differ`);
        })().catch((e: Error) => setScore(e.message));
    }, [item]);

    return (
        <section className="space-y-2">
            <h2 className="font-semibold">
                {item.key}{' '}
                <span className="text-muted-foreground text-sm font-normal" data-score>
                    {score}
                </span>
            </h2>
            <div className="grid grid-cols-3 gap-3">
                <figure>
                    <canvas ref={mine} className="w-full border" />
                    <figcaption className="text-xs">Ours</figcaption>
                </figure>
                <figure>
                    <img src={`/brand-studio/reference/${item.reference}`} className="w-full border" alt="" />
                    <figcaption className="text-xs">Reference</figcaption>
                </figure>
                <figure>
                    <canvas ref={diff} className="w-full border" />
                    <figcaption className="text-xs">Difference (red = clearly different)</figcaption>
                </figure>
            </div>
        </section>
    );
}

const LONG = { ...SAMPLE, fullName: 'Arunachallampillai Chenbagavelli Maharasi', designation: 'Senior Software Development Engineer in Test' };

function LongName({ item }: { item: Case }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        renderLayers(ref.current!, item.size, item.layers, { base: BASE, fields: LONG, variant: item.variant, photo: placeholderPhoto(600) });
    }, [item]);
    return (
        <figure>
            <canvas ref={ref} className="w-full border" data-long={item.key} />
            <figcaption className="text-xs">{item.key}</figcaption>
        </figure>
    );
}

/** Local only: each template drawn with the reference sample data next to its reference preview. */
export default function BrandStudioCheck() {
    const { manifest, error } = useBrandManifest(BASE);

    const cases: Case[] = [];
    manifest?.templates.forEach((t) => {
        if (t.kind === 'html' || !t.size) return;
        if (t.sides) {
            (t.variants ?? ['dark']).forEach((v) =>
                Object.entries(t.sides!).forEach(([side, s]) =>
                    cases.push({
                        key: `${t.id} ${v} ${side}`,
                        reference: `prev_${t.id}_${v}_${side}.png`,
                        size: t.size!,
                        layers: s.layers,
                        variant: v,
                    }),
                ),
            );
        } else {
            cases.push({ key: t.id, reference: `prev_${t.id}.png`, size: t.size, layers: t.layers ?? [] });
        }
    });

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Brand Studio', href: '/brand-studio' },
                { title: 'Renderer check', href: '/brand-studio/check' },
            ]}
        >
            <Head title="Brand Studio check" />
            <div className="space-y-8 p-4 md:p-6">
                {error && <p className="text-destructive">{error}</p>}
                {!manifest && !error && <p>Loading fonts and templates…</p>}
                {cases.map((c) => (
                    <Row key={c.key} item={c} />
                ))}
                {manifest && (
                    <section className="space-y-2">
                        <h2 className="font-semibold">Very long name and designation</h2>
                        <div className="grid grid-cols-3 gap-3">
                            {cases
                                .filter((c) => !c.key.includes('back') && !c.key.includes('profile') && !c.key.includes('light'))
                                .map((c) => (
                                    <LongName key={c.key} item={c} />
                                ))}
                        </div>
                    </section>
                )}
            </div>
        </AppLayout>
    );
}
