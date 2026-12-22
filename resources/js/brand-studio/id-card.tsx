import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForm } from '@inertiajs/react';
import { Loader2 } from 'lucide-react';
import { useMemo, useState, type FormEventHandler } from 'react';
import { toast } from 'sonner';
import { canvasToBlob, downloadBlob, renderLayers } from './engine';
import { exportFilename } from './fit';
import type { MakerProps } from './makers';
import { photoFromUrl, type Photo } from './photo';
import { DownloadButton, MakerLayout, Panel, PhotoControls, Segmented, fieldsOf, usePhoto, type BrandProps, type Subject } from './shared';
import TemplateCanvas from './template-canvas';
import { DEFAULT_ADJUST, type Fields, type PhotoAdjust, type Template, type Variant } from './types';

interface CardEntry {
    fields: Fields;
    photo: Photo | null;
    adjust: PhotoAdjust;
}

/** Each side drawn at its native size and placed on its own page, exactly the print size (638×1016 px at 300 dpi = 54×86 mm). */
async function cardsPdf(template: Template, variant: Variant, base: string, entries: CardEntry[], filename: string) {
    const { jsPDF } = await import('jspdf');
    const { widthMm, heightMm } = template.print!;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, heightMm], compress: true });
    const canvas = document.createElement('canvas');
    let first = true;

    for (const entry of entries) {
        for (const side of Object.values(template.sides!)) {
            await renderLayers(canvas, template.size!, side.layers, {
                base,
                variant,
                fields: entry.fields,
                photo: entry.photo,
                adjust: entry.adjust,
            });
            if (!first) pdf.addPage([widthMm, heightMm], 'portrait');
            first = false;
            pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, widthMm, heightMm, undefined, 'FAST');
        }
    }

    pdf.setProperties({ title: filename.replace(/\.pdf$/, ''), creator: 'Vetrik Brand Studio' });
    downloadBlob(pdf.output('blob'), filename);
}

function DetailsForm({ subject, brand, isSelf }: { subject: Subject; brand: BrandProps; isSelf: boolean }) {
    const { data, setData, put, processing, errors, isDirty } = useForm({
        blood_group: subject.details.blood_group ?? '',
        emergency_contact_name: subject.details.emergency_contact_name ?? '',
        emergency_contact_phone: subject.details.emergency_contact_phone ?? '',
        id_valid_till: subject.details.id_valid_till ?? '',
        card_public: subject.details.card_public,
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        put(route('brand-studio.details', subject.employeeId), { preserveScroll: true });
    };

    return (
        <Panel title={isSelf ? 'Your card details' : `${subject.fullName}’s card details`}>
            <p className="text-muted-foreground text-xs">
                Name, designation, employee ID, phone and joining date come from the employee record. These extra details are optional and are saved
                to the profile.
            </p>
            <form onSubmit={submit} className="space-y-3">
                <div className="grid gap-1.5">
                    <Label htmlFor="blood_group">Blood group</Label>
                    <select
                        id="blood_group"
                        value={data.blood_group}
                        onChange={(e) => setData('blood_group', e.target.value)}
                        className="border-input bg-background h-9 rounded-md border px-3 text-sm"
                    >
                        <option value="">Not given (line hidden)</option>
                        {brand.bloodGroups.map((g) => (
                            <option key={g}>{g}</option>
                        ))}
                    </select>
                    <InputError message={errors.blood_group} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div className="grid gap-1.5">
                        <Label htmlFor="ec_name">Emergency contact</Label>
                        <Input
                            id="ec_name"
                            placeholder="Name"
                            value={data.emergency_contact_name}
                            onChange={(e) => setData('emergency_contact_name', e.target.value)}
                        />
                        <InputError message={errors.emergency_contact_name} />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="ec_phone">Their phone</Label>
                        <Input
                            id="ec_phone"
                            inputMode="tel"
                            placeholder="+91 …"
                            value={data.emergency_contact_phone}
                            onChange={(e) => setData('emergency_contact_phone', e.target.value)}
                        />
                        <InputError message={errors.emergency_contact_phone} />
                    </div>
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="valid_till">Valid till</Label>
                    <Input id="valid_till" type="date" value={data.id_valid_till} onChange={(e) => setData('id_valid_till', e.target.value)} />
                    <InputError message={errors.id_valid_till} />
                </div>
                <Button type="submit" variant="outline" disabled={processing || !isDirty}>
                    {processing && <Loader2 className="size-4 animate-spin" />} Save details
                </Button>
            </form>
        </Panel>
    );
}

function BulkCards({
    template,
    variant,
    brand,
    employees,
}: {
    template: Template;
    variant: Variant;
    brand: BrandProps;
    employees: { id: number; name: string; code: string }[];
}) {
    const [picked, setPicked] = useState<number[]>([]);
    const [filter, setFilter] = useState('');
    const [status, setStatus] = useState<string | null>(null);
    const shown = employees.filter((e) => `${e.name} ${e.code}`.toLowerCase().includes(filter.toLowerCase()));

    const make = async () => {
        setStatus('Fetching details…');
        try {
            const xsrf = decodeURIComponent(document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1] ?? '');
            const response = await fetch(route('brand-studio.bulk'), {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': xsrf },
                body: JSON.stringify({ ids: picked }),
            });
            if (!response.ok) throw new Error('Could not fetch the employees’ details.');
            const data: Subject[] = await response.json();
            const entries: CardEntry[] = [];
            const missing: string[] = [];
            for (const [i, s] of data.entries()) {
                setStatus(`Preparing ${i + 1} of ${data.length}…`);
                let photo: Photo | null = null;
                if (s.photoUrl) photo = await photoFromUrl(s.photoUrl).catch(() => null);
                if (!photo) missing.push(s.fullName);
                entries.push({ fields: fieldsOf(s, brand), photo, adjust: s.photoAdjust ?? DEFAULT_ADJUST });
            }
            setStatus('Drawing the cards…');
            await cardsPdf(template, variant, brand.assetBase, entries, `vetrik-id-cards-${variant}-${entries.length}.pdf`);
            if (missing.length) toast.warning(`No saved photo for: ${missing.join(', ')}. Their cards show a placeholder.`);
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Could not make the PDF.');
        } finally {
            setStatus(null);
        }
    };

    return (
        <Panel title="ID cards for several people (HR)">
            <p className="text-muted-foreground text-xs">
                One PDF for the card printer: two pages per person, front then back, in the {variant} design. Each person’s saved photo is used in
                their saved position.
            </p>
            <Input placeholder="Filter by name or code" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <div className="flex gap-3 text-xs">
                <button type="button" className="underline" onClick={() => setPicked([...new Set([...picked, ...shown.map((e) => e.id)])])}>
                    Select shown
                </button>
                <button type="button" className="underline" onClick={() => setPicked([])}>
                    Clear
                </button>
                <span className="text-muted-foreground ml-auto">{picked.length} selected</span>
            </div>
            <ul className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-2">
                {shown.map((e) => (
                    <li key={e.id}>
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={picked.includes(e.id)}
                                onCheckedChange={(on) => setPicked(on ? [...picked, e.id] : picked.filter((id) => id !== e.id))}
                            />
                            <span className="truncate">{e.name}</span>
                            <span className="text-muted-foreground ml-auto text-xs">{e.code}</span>
                        </label>
                    </li>
                ))}
            </ul>
            <DownloadButton onClick={make}>{status ?? `Download PDF (${picked.length} cards)`}</DownloadButton>
        </Panel>
    );
}

export function IdCardMaker({
    manifest,
    subject,
    brand,
    isSelf,
    canManage,
    employees,
}: MakerProps & { employees: { id: number; name: string; code: string }[] }) {
    const template = manifest.templates.find((t) => t.id === 'id-card' && !brand.disabledTemplates.includes(t.id));
    const [variant, setVariant] = useState<Variant>(brand.defaultVariant);
    const photo = usePhoto(subject);
    const fields = useMemo(() => fieldsOf(subject, brand), [subject, brand]);

    if (!template?.sides || !template.size)
        return <p className="text-muted-foreground text-sm">The ID card is switched off in Brand Studio settings.</p>;

    const opts = { base: brand.assetBase, fields, photo: photo.photo, adjust: photo.adjust, variant };
    const name = exportFilename(template.export!.filename, fields);

    const sidePng = async (side: string) => {
        const canvas = document.createElement('canvas');
        await renderLayers(canvas, template.size!, template.sides![side].layers, opts);
        downloadBlob(await canvasToBlob(canvas), `${name}-${variant}-${side}.png`);
    };

    return (
        <MakerLayout
            controls={
                <>
                    <Panel>
                        <Segmented<Variant>
                            label="Design"
                            value={variant}
                            onChange={setVariant}
                            options={(template.variants ?? ['dark']).map((v) => ({ value: v, label: v === 'dark' ? 'Dark' : 'Light' }))}
                        />
                    </Panel>
                    <PhotoControls subject={subject} brand={brand} isSelf={isSelf} photo={photo} />
                    <DetailsForm key={subject.employeeId} subject={subject} brand={brand} isSelf={isSelf} />
                    <Panel title="Download">
                        <DownloadButton
                            onClick={() =>
                                cardsPdf(
                                    template,
                                    variant,
                                    brand.assetBase,
                                    [{ fields, photo: photo.photo, adjust: photo.adjust }],
                                    `${name}-${variant}.pdf`,
                                )
                            }
                        >
                            PDF for printing (front + back, 54 × 86 mm)
                        </DownloadButton>
                        <div className="flex flex-wrap gap-2">
                            {Object.keys(template.sides).map((side) => (
                                <DownloadButton key={side} variant="outline" onClick={() => sidePng(side)}>
                                    PNG {side}
                                </DownloadButton>
                            ))}
                        </div>
                        {!brand.signatureUrl && (
                            <p className="text-muted-foreground text-xs">
                                No authorised signatory image yet, so the back shows a blank line{canManage ? ' (add one in Settings)' : ''}.
                            </p>
                        )}
                    </Panel>
                    {canManage && <BulkCards template={template} variant={variant} brand={brand} employees={employees} />}
                </>
            }
            preview={
                <div className="grid grid-cols-2 gap-3 sm:gap-6">
                    {Object.entries(template.sides).map(([side, s]) => (
                        <figure key={side} className="min-w-0 space-y-1">
                            <TemplateCanvas label={`ID card ${side}`} size={template.size!} layers={s.layers} {...opts} onAdjust={photo.setAdjust} />
                            <figcaption className="text-muted-foreground text-center text-xs capitalize">{side}</figcaption>
                        </figure>
                    ))}
                </div>
            }
        />
    );
}
