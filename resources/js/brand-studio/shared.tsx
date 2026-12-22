import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { router } from '@inertiajs/react';
import { Download, ImageUp, Loader2, RotateCcw, ZoomIn } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { toast } from 'sonner';
import { canvasToBlob, downloadBlob, renderLayers } from './engine';
import { exportFilename } from './fit';
import { decodePhoto, photoFromUrl, photoProblem, type Photo } from './photo';
import { DEFAULT_ADJUST, type Fields, type Layer, type PhotoAdjust, type Variant } from './types';

export interface Subject {
    employeeId: number;
    fullName: string;
    designation: string;
    employeeCode: string;
    bloodGroup: string;
    phone: string;
    phoneDigits: string;
    email: string;
    emergencyContact: string;
    dateOfJoining: string;
    validTill: string;
    cardUrl: string;
    photoUrl: string | null;
    /** Where the saved photo sits in the circle; used by every template and the public card. */
    photoAdjust: PhotoAdjust;
    active: boolean;
    details: {
        blood_group: string | null;
        emergency_contact_name: string | null;
        emergency_contact_phone: string | null;
        id_valid_till: string | null;
        card_public: { phone: boolean; whatsapp: boolean; email: boolean };
    };
}

export interface BrandProps {
    assetBase: string;
    appUrl: string;
    company: { name: string; website: string; phone: string; email: string; address: string };
    defaultVariant: Variant;
    disabledTemplates: string[];
    signatureUrl: string | null;
    canEditSignature: boolean;
    bloodGroups: string[];
    photoMaxKb: number;
}

/** A subject's data as template fields, with the admin's signatory image. */
export function fieldsOf(subject: Subject, brand: BrandProps): Fields {
    return { ...(subject as unknown as Fields), authorisedSignature: brand.signatureUrl };
}

/*
 * The photo being worked on, kept outside React so it stays put while moving
 * between tabs (each tab is its own page visit). It belongs to one employee.
 */
interface PhotoState {
    employeeId: number | null;
    photo: Photo | null;
    file: File | null;
    adjust: PhotoAdjust;
    /** The position stored with the saved photo; null while the photo is a new, unsaved upload. */
    savedAdjust: PhotoAdjust | null;
    loading: boolean;
}

let state: PhotoState = { employeeId: null, photo: null, file: null, adjust: DEFAULT_ADJUST, savedAdjust: null, loading: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<PhotoState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
};

export function usePhoto(subject: Subject | null) {
    const snapshot = useSyncExternalStore(
        (l) => (listeners.add(l), () => listeners.delete(l)),
        () => state,
    );

    // A different person: start again from their saved photo, if any.
    useEffect(() => {
        if (!subject || state.employeeId === subject.employeeId) return;
        const saved = subject.photoUrl ? (subject.photoAdjust ?? DEFAULT_ADJUST) : null;
        set({
            employeeId: subject.employeeId,
            photo: null,
            file: null,
            adjust: saved ?? DEFAULT_ADJUST,
            savedAdjust: saved,
            loading: !!subject.photoUrl,
        });
        if (subject.photoUrl) {
            const id = subject.employeeId;
            photoFromUrl(subject.photoUrl)
                .then((photo) => state.employeeId === id && set({ photo, loading: false }))
                .catch(() => state.employeeId === id && set({ loading: false }));
        }
    }, [subject]);

    const moved =
        !snapshot.file &&
        snapshot.savedAdjust !== null &&
        (['zoom', 'dx', 'dy'] as const).some((k) => Math.abs(snapshot.adjust[k] - snapshot.savedAdjust![k]) > 0.001);

    return {
        ...snapshot,
        /** The saved photo has been moved or zoomed since its position was saved. */
        moved,
        setAdjust: (adjust: PhotoAdjust) => set({ adjust }),
        markSaved: () => set({ file: null, savedAdjust: state.adjust }),
        reset: () => set({ adjust: DEFAULT_ADJUST }),
        choose: async (file: File, maxKb: number) => {
            const problem = photoProblem(file, maxKb);
            if (problem) throw new Error(problem);
            set({ loading: true });
            try {
                set({ photo: await decodePhoto(file), file, adjust: DEFAULT_ADJUST, savedAdjust: null, loading: false });
            } catch (e) {
                set({ loading: false });
                throw e instanceof Error && e.message ? e : new Error('That file could not be opened as an image.');
            }
        },
        forgetFile: () => set({ file: null }),
    };
}

export function Panel({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
    return (
        <section className={cn('bg-card space-y-3 rounded-xl border p-4', className)}>
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {children}
        </section>
    );
}

/** Inputs on the left, the live preview on the right; stacked on a phone. */
export function MakerLayout({ controls, preview }: { controls: ReactNode; preview: ReactNode }) {
    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            <div className="order-2 min-w-0 space-y-4 lg:order-1">{controls}</div>
            <div className="order-1 min-w-0 lg:order-2">{preview}</div>
        </div>
    );
}

export function Segmented<T extends string>({
    value,
    options,
    onChange,
    label,
}: {
    value: T;
    options: { value: T; label: string }[];
    onChange: (v: T) => void;
    label: string;
}) {
    return (
        <div className="space-y-1.5">
            <Label>{label}</Label>
            <div role="radiogroup" aria-label={label} className="bg-muted inline-flex w-full rounded-lg p-1">
                {options.map((o) => (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={value === o.value}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            'flex-1 rounded-md px-3 py-1.5 text-sm transition-colors',
                            value === o.value ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {o.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

/** Upload, pan/zoom controls, and the offer to keep an uploaded photo as the HRMS photo. */
export function PhotoControls({
    subject,
    brand,
    isSelf,
    photo,
}: {
    subject: Subject;
    brand: BrandProps;
    isSelf: boolean;
    photo: ReturnType<typeof usePhoto>;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const whose = isSelf ? 'your' : `${subject.fullName.split(' ')[0]}’s`;

    const saveAsProfile = () => {
        if (!photo.file) return;
        setSaving(true);
        router.post(
            route('brand-studio.photo.store', subject.employeeId),
            { photo: photo.file, adjust: { ...photo.adjust } },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => photo.markSaved(),
                onError: (errors) => toast.error(errors.photo ?? 'Could not save the photo.'),
                onFinish: () => setSaving(false),
            },
        );
    };

    const savePosition = () => {
        setSaving(true);
        router.put(
            route('brand-studio.photo.position', subject.employeeId),
            { adjust: { ...photo.adjust } },
            {
                preserveScroll: true,
                onSuccess: () => photo.markSaved(),
                onError: () => toast.error('Could not save the position.'),
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <Panel title="Photo">
            <input
                ref={input}
                type="file"
                accept="image/jpeg,image/png,image/webp,.heic,.heif"
                className="sr-only"
                aria-label="Choose a photo"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setError(null);
                    photo.choose(file, brand.photoMaxKb).catch((err: Error) => setError(err.message));
                }}
            />
            <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={photo.loading}>
                    {photo.loading ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />}
                    {photo.photo ? 'Change photo' : 'Upload photo'}
                </Button>
                {photo.photo && (
                    <Button type="button" variant="ghost" onClick={photo.reset}>
                        <RotateCcw className="size-4" /> Re-centre
                    </Button>
                )}
            </div>
            <p className="text-muted-foreground text-xs">
                JPG, PNG or WebP, up to {Math.round(brand.photoMaxKb / 1024)} MB.{' '}
                {photo.photo
                    ? 'Drag the photo on the preview to move it; zoom with the slider, mouse wheel or a pinch.'
                    : subject.photoUrl
                      ? ''
                      : `No ${whose} photo is saved yet.`}
            </p>
            {error && <p className="text-destructive text-sm">{error}</p>}

            {photo.photo && (
                <div className="flex items-center gap-3">
                    <ZoomIn className="text-muted-foreground size-4 shrink-0" aria-hidden />
                    <input
                        type="range"
                        min={1}
                        max={5}
                        step={0.01}
                        value={photo.adjust.zoom}
                        aria-label="Zoom"
                        onChange={(e) => photo.setAdjust({ ...photo.adjust, zoom: Number(e.target.value) })}
                        className="w-full accent-[#627E3A]"
                    />
                </div>
            )}

            {photo.moved && (
                <div className="rounded-lg border border-dashed p-3 text-sm">
                    <p>Keep this position for {whose} photo everywhere (ID card, posts, digital card)?</p>
                    <div className="mt-2 flex gap-2">
                        <Button type="button" size="sm" onClick={savePosition} disabled={saving}>
                            {saving && <Loader2 className="size-4 animate-spin" />} Save position
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => photo.setAdjust(photo.savedAdjust!)}>
                            Undo
                        </Button>
                    </div>
                </div>
            )}

            {photo.file && (
                <div className="rounded-lg border border-dashed p-3 text-sm">
                    <p>Also use this as {whose} HRMS profile photo (in this position)?</p>
                    <div className="mt-2 flex gap-2">
                        <Button type="button" size="sm" onClick={saveAsProfile} disabled={saving}>
                            {saving && <Loader2 className="size-4 animate-spin" />} Yes, save it
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={photo.forgetFile}>
                            No, just for this
                        </Button>
                    </div>
                </div>
            )}
        </Panel>
    );
}

/** Draw a template afresh at full size and download it as PNG. */
export async function downloadPng(size: [number, number], layers: Layer[], opts: Parameters<typeof renderLayers>[3], filenamePattern: string) {
    const canvas = document.createElement('canvas');
    await renderLayers(canvas, size, layers, opts);
    downloadBlob(await canvasToBlob(canvas), exportFilename(filenamePattern, opts.fields));
}

export function DownloadButton({
    onClick,
    children,
    variant = 'default',
}: {
    onClick: () => Promise<void>;
    children: ReactNode;
    variant?: 'default' | 'outline';
}) {
    const [busy, setBusy] = useState(false);
    return (
        <Button
            type="button"
            variant={variant}
            className={cn(variant === 'default' && 'bg-[#627E3A] text-white hover:bg-[#566f33]')}
            disabled={busy}
            onClick={async () => {
                setBusy(true);
                try {
                    await onClick();
                } catch (e) {
                    toast.error(e instanceof Error ? e.message : 'Could not make the file.');
                } finally {
                    setBusy(false);
                }
            }}
        >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {children}
        </Button>
    );
}
