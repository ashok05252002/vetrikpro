import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useForm } from '@inertiajs/react';
import { Check, Copy, Download, ExternalLink, Loader2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState, type FormEventHandler } from 'react';
import { toast } from 'sonner';
import { downloadBlob } from './engine';
import { exportFilename } from './fit';
import { MakerLayout, Panel, PhotoControls, Segmented, usePhoto, type BrandProps, type Subject } from './shared';
import { canMakeGif, signatureGif, signaturePng } from './signature-image';
import TemplateCanvas from './template-canvas';
import type { Layer, Manifest, Variant } from './types';

/* ---------------------------------------------------------------- Digital card */

/** The public card's round photo, drawn by the same renderer so it can be moved and zoomed the same way. */
const CARD_PHOTO: Layer[] = [
    { type: 'fill', color: '#F2F7EA' },
    { type: 'photo', field: 'photo', shape: 'circle', cx: 300, cy: 300, r: 300, userAdjust: true },
];

export function DigitalCardTab({ subject, brand, isSelf }: { subject: Subject; brand: BrandProps; isSelf: boolean }) {
    const [qr, setQr] = useState<string | null>(null);
    const photo = usePhoto(subject);
    const { data, setData, put, processing, isDirty } = useForm({
        blood_group: subject.details.blood_group ?? '',
        emergency_contact_name: subject.details.emergency_contact_name ?? '',
        emergency_contact_phone: subject.details.emergency_contact_phone ?? '',
        id_valid_till: subject.details.id_valid_till ?? '',
        card_public: subject.details.card_public,
    });

    useEffect(() => {
        QRCode.toDataURL(subject.cardUrl, { margin: 1, width: 480, color: { dark: '#0E1410', light: '#FFFFFF' } }).then(setQr);
    }, [subject.cardUrl]);

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        put(route('brand-studio.details', subject.employeeId), { preserveScroll: true });
    };

    const toggles: { key: keyof typeof data.card_public; label: string; hint: string }[] = [
        { key: 'email', label: 'Work email', hint: subject.email || 'none on record' },
        { key: 'phone', label: 'Personal phone (Call button)', hint: subject.phone || 'none on record' },
        { key: 'whatsapp', label: 'WhatsApp button', hint: subject.phone ? 'uses the same phone number' : 'needs a phone number' },
    ];

    return (
        <MakerLayout
            controls={
                <>
                    <Panel title="Your card link">
                        <p className="bg-muted rounded-md px-3 py-2 font-mono text-xs break-all">{subject.cardUrl}</p>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => navigator.clipboard.writeText(subject.cardUrl).then(() => toast.success('Link copied'))}
                            >
                                <Copy className="size-4" /> Copy link
                            </Button>
                            <Button asChild variant="outline">
                                <a href={subject.cardUrl} target="_blank" rel="noopener">
                                    <ExternalLink className="size-4" /> Open
                                </a>
                            </Button>
                        </div>
                        {!subject.active && (
                            <p className="text-destructive text-sm">
                                This person is no longer active, so the card shows the company’s details instead.
                            </p>
                        )}
                    </Panel>
                    <PhotoControls subject={subject} brand={brand} isSelf={isSelf} photo={photo} />
                    {photo.photo && (
                        <Panel title="Card photo">
                            <div className="mx-auto w-40">
                                <TemplateCanvas
                                    label="Card photo"
                                    size={[600, 600]}
                                    layers={CARD_PHOTO}
                                    base={brand.assetBase}
                                    fields={{}}
                                    photo={photo.photo}
                                    adjust={photo.adjust}
                                    onAdjust={photo.setAdjust}
                                    className="[&_canvas]:rounded-full"
                                />
                            </div>
                            <p className="text-muted-foreground text-center text-xs">
                                Drag or zoom here, then save. The public card shows the saved photo in its saved position.
                            </p>
                        </Panel>
                    )}
                    <Panel title="What the public card shows">
                        <p className="text-muted-foreground text-xs">
                            Anyone with the link can see the card. Name, designation, company phone, website and office address are always on it.
                        </p>
                        <form onSubmit={submit} className="space-y-3">
                            {toggles.map((t) => (
                                <div key={t.key} className="flex items-start justify-between gap-3">
                                    <Label htmlFor={`pub-${t.key}`} className="grid gap-0.5 font-normal">
                                        <span className="font-medium">{t.label}</span>
                                        <span className="text-muted-foreground text-xs">{t.hint}</span>
                                    </Label>
                                    <Switch
                                        id={`pub-${t.key}`}
                                        checked={data.card_public[t.key]}
                                        onCheckedChange={(on) => setData('card_public', { ...data.card_public, [t.key]: on })}
                                    />
                                </div>
                            ))}
                            <Button type="submit" variant="outline" disabled={processing || !isDirty}>
                                {processing && <Loader2 className="size-4 animate-spin" />} Save
                            </Button>
                        </form>
                    </Panel>
                </>
            }
            preview={
                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                    <iframe
                        title="Digital card preview"
                        src={subject.cardUrl}
                        key={subject.cardUrl + JSON.stringify(subject.details.card_public) + JSON.stringify(subject.photoAdjust) + subject.photoUrl}
                        className="h-[640px] w-full max-w-[380px] rounded-xl border shadow-sm"
                    />
                    {qr && (
                        <figure className="space-y-2 text-center">
                            <img src={qr} alt="QR code for the card" className="size-44 rounded-md border" />
                            <figcaption className="text-muted-foreground text-xs">Scan to open {isSelf ? 'your' : 'the'} card</figcaption>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                    fetch(qr)
                                        .then((r) => r.blob())
                                        .then((b) => downloadBlob(b, exportFilename('{fullName}-card-qr.png', subject as never)))
                                }
                            >
                                <Download className="size-4" /> QR as PNG
                            </Button>
                        </figure>
                    )}
                </div>
            }
        />
    );
}

/* ---------------------------------------------------------------- Email signature */

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const HOW_TO: { app: string; steps: string[] }[] = [
    {
        app: 'Outlook on the web',
        steps: [
            'Click Copy signature here.',
            'In Outlook: Settings (gear) → Account → Signatures → New signature.',
            'Name it "Vetrik", click in the box and paste (Ctrl/Cmd + V).',
            'Choose it for new messages and replies, then Save.',
        ],
    },
    {
        app: 'Outlook desktop (Windows / Mac)',
        steps: [
            'Click Copy signature here.',
            'Windows: File → Options → Mail → Signatures → New. Mac: Outlook → Settings → Signatures → +.',
            'Paste into the edit box.',
            'Set it as the default for new messages and replies, then OK / Save.',
        ],
    },
    {
        app: 'Outlook with the PNG picture',
        steps: [
            'Click Download GIF (animated) or Download PNG here, or Copy as image (still).',
            'Open the signature editor as above (web: Settings → Account → Signatures; desktop: File → Options → Mail → Signatures).',
            'Use the picture button in the editor to insert the downloaded GIF or PNG, or paste the copied image.',
            'If it shows too big, click it and set its width to 600 px. Save, and choose it for new messages and replies.',
        ],
    },
    {
        app: 'Gmail',
        steps: [
            'Click Copy signature here.',
            'Gmail: Settings (gear) → See all settings → General → Signature → Create new.',
            'Paste into the box.',
            'Pick it under "Signature defaults", scroll down and click Save Changes.',
        ],
    },
    {
        app: 'Zoho Mail',
        steps: [
            'Click Copy signature here.',
            'Zoho Mail: Settings → Signature → Add signature.',
            'Paste into the editor and give it a name.',
            'Assign it to your address and Save.',
        ],
    },
];

export function SignatureTab({ manifest, subject, brand }: { manifest: Manifest; subject: Subject; brand: BrandProps }) {
    const template = manifest.templates.find((t) => t.kind === 'html' && !brand.disabledTemplates.includes(t.id));
    const [variant, setVariant] = useState<Variant>(brand.defaultVariant);
    const [source, setSource] = useState<string | null>(null);
    const [values, setValues] = useState({
        fullName: subject.fullName,
        designation: subject.designation,
        phone: subject.phone || brand.company.phone,
        email: subject.email,
    });
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!template?.templateFile) return;
        fetch(brand.assetBase + template.templateFile)
            .then((r) => r.text())
            // The template's own leading comment is notes for us, not for the email.
            .then((text) => setSource(text.replace(/^\s*<!--[\s\S]*?-->\s*/, '')));
    }, [template?.templateFile, brand.assetBase]);

    const html = useMemo(() => {
        if (!source || !template) return '';
        const banner = template.assets?.[`banner-${variant}`] ?? '';
        const digits = values.phone.replace(/[^\d+]/g, '');
        const fill: Record<string, string> = {
            ...values,
            phoneDigits: digits.startsWith('+') ? digits : digits.length === 10 ? `+91${digits}` : digits,
            bannerUrl: `${brand.appUrl}${brand.assetBase}${banner}`,
            iconBase: `${brand.appUrl}${brand.assetBase}templates/email-signature/icons/`,
        };
        return source.replace(/\{\{(\w+)\}\}/g, (_, key: string) => escapeHtml(fill[key] ?? ''));
    }, [source, template, values, variant, brand]);

    if (!template) return <p className="text-muted-foreground text-sm">The email signature is switched off in Brand Studio settings.</p>;

    const copy = async () => {
        const plain = [
            values.fullName,
            `${values.designation} · ${brand.company.name}`,
            `M ${values.phone} | E ${values.email}`,
            `W ${brand.company.website}`,
        ].join('\n');
        try {
            await navigator.clipboard.write([
                new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) }),
            ]);
        } catch {
            // Older browsers: copy the rendered preview as a selection.
            const box = document.getElementById('signature-preview');
            if (!box) return;
            const range = document.createRange();
            range.selectNodeContents(box);
            const selection = window.getSelection()!;
            selection.removeAllRanges();
            selection.addRange(range);
            document.execCommand('copy');
            selection.removeAllRanges();
        }
        setCopied(true);
        toast.success('Signature copied. Paste it into your email app’s signature settings.');
        setTimeout(() => setCopied(false), 2000);
    };

    // The picture uses the pack's company lines, exactly as the HTML template prints them.
    const pack = manifest.brand.company;
    const imageCompany = { name: pack.name, website: pack.website, cin: pack.cin, office: `${pack.phone} · Nagercoil, Tamil Nadu` };
    const makePng = () => signaturePng(values, imageCompany, variant, brand.assetBase);

    const downloadPng = async () => {
        try {
            downloadBlob(await makePng(), exportFilename('{fullName}-email-signature.png', values));
        } catch {
            toast.error('Could not make the image.');
        }
    };

    const downloadGif = async () => {
        try {
            downloadBlob(await signatureGif(values, imageCompany, brand.assetBase), exportFilename('{fullName}-email-signature.gif', values));
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Could not make the GIF.');
        }
    };

    const copyPng = async () => {
        try {
            // Safari needs the promise handed straight to ClipboardItem.
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': makePng() })]);
            toast.success('Signature image copied. Paste it into the signature box.');
        } catch {
            toast.error('This browser cannot copy images. Use Download PNG instead.');
        }
    };

    const downloadHtml = () => {
        const doc = `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>Email signature</title></head><body>\n${html}\n</body></html>\n`;
        downloadBlob(new Blob([doc], { type: 'text/html' }), exportFilename('{fullName}-email-signature.html', values));
    };

    const field = (key: keyof typeof values, label: string, type = 'text') => (
        <div className="grid gap-1.5">
            <Label htmlFor={`sig-${key}`}>{label}</Label>
            <input
                id={`sig-${key}`}
                type={type}
                value={values[key]}
                onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                className="border-input bg-background h-9 rounded-md border px-3 text-sm"
            />
        </div>
    );

    const local = !brand.appUrl.startsWith('https://');

    return (
        <MakerLayout
            controls={
                <>
                    <Panel>
                        <Segmented<Variant>
                            label="Banner"
                            value={variant}
                            onChange={setVariant}
                            options={[
                                { value: 'dark', label: 'Dark (animated)' },
                                { value: 'light', label: 'Light' },
                            ]}
                        />
                    </Panel>
                    <Panel title="Details">
                        <p className="text-muted-foreground text-xs">Filled from the profile. Changes here only affect this signature.</p>
                        {field('fullName', 'Name')}
                        {field('designation', 'Designation')}
                        {field('phone', 'Phone', 'tel')}
                        {field('email', 'Email', 'email')}
                    </Panel>
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" className="bg-[#627E3A] text-white hover:bg-[#566f33]" onClick={copy} disabled={!html}>
                            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} Copy signature
                        </Button>
                        <Button type="button" variant="outline" onClick={downloadHtml} disabled={!html}>
                            <Download className="size-4" /> Download .html
                        </Button>
                    </div>
                    <Panel title="As a picture">
                        <p className="text-muted-foreground text-xs">
                            For Outlook desktop, or anywhere pasting the signature does not keep its look. A picture has no clickable links.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {variant === 'dark' && (
                                <Button type="button" variant="outline" onClick={downloadGif} disabled={!canMakeGif()}>
                                    <Download className="size-4" /> Download GIF (animated)
                                </Button>
                            )}
                            <Button type="button" variant="outline" onClick={downloadPng}>
                                <Download className="size-4" /> Download PNG
                            </Button>
                            <Button type="button" variant="outline" onClick={copyPng}>
                                <Copy className="size-4" /> Copy as image (still)
                            </Button>
                        </div>
                        <ul className="text-muted-foreground list-disc space-y-0.5 pl-4 text-xs">
                            {variant === 'dark' && (
                                <li>
                                    GIF keeps the moving banner (600 px wide). Browsers can only copy still images, so download the GIF and insert it
                                    as a picture in Outlook.{!canMakeGif() && ' This browser cannot make it: use Chrome or Edge.'}
                                </li>
                            )}
                            <li>PNG is sharper (1200 px wide, shown at 600) but the banner stands still.</li>
                            <li>
                                <b>Copy signature</b> above also keeps the moving banner and working links, once it is on the live site.
                            </li>
                        </ul>
                    </Panel>
                    {local && (
                        <p className="rounded-md border border-dashed p-3 text-xs">
                            This copy runs at {brand.appUrl}, which email apps can’t reach, so the banner won’t show in real emails sent from here. On
                            the live site the banner link is public HTTPS.
                        </p>
                    )}
                </>
            }
            preview={
                <div className="space-y-4">
                    <div className="overflow-x-auto rounded-xl border bg-white p-5 text-left shadow-sm">
                        {/* Every value in it is escaped above. */}
                        <div id="signature-preview" dangerouslySetInnerHTML={{ __html: html }} />
                    </div>
                    <Panel title="How to add it">
                        <div className="grid gap-4 sm:grid-cols-2">
                            {HOW_TO.map((h) => (
                                <div key={h.app}>
                                    <h3 className="text-sm font-medium">{h.app}</h3>
                                    <ol className="text-muted-foreground mt-1 list-decimal space-y-0.5 pl-5 text-xs">
                                        {h.steps.map((s) => (
                                            <li key={s}>{s}</li>
                                        ))}
                                    </ol>
                                </div>
                            ))}
                        </div>
                    </Panel>
                </div>
            }
        />
    );
}

/* ---------------------------------------------------------------- Downloads */

export interface DownloadFolder {
    folder: string;
    label: string;
    files: { name: string; url: string; size: number; image: boolean }[];
}

const prettySize = (bytes: number) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function DownloadsTab({ folders }: { folders: DownloadFolder[] }) {
    return (
        <div className="space-y-6">
            {folders.map((f) => (
                <section key={f.folder} className="space-y-3">
                    <h2 className="font-semibold">{f.label}</h2>
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {f.files.map((file) => (
                            <li key={file.name} className="bg-card flex flex-col overflow-hidden rounded-xl border">
                                <div
                                    className={
                                        /white|reversed/.test(file.name)
                                            ? 'flex aspect-video items-center justify-center bg-[#0E1410] p-2'
                                            : 'flex aspect-video items-center justify-center bg-[repeating-conic-gradient(#f2f7ea_0_25%,#fff_0_50%)] bg-[length:16px_16px] p-2'
                                    }
                                >
                                    {file.image ? (
                                        <img src={file.url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                                    ) : (
                                        <span className="text-muted-foreground text-sm font-semibold uppercase">{file.name.split('.').pop()}</span>
                                    )}
                                </div>
                                <div className="flex flex-1 flex-col gap-2 p-3">
                                    <p className="text-xs break-all">{file.name}</p>
                                    <div className="mt-auto flex items-center justify-between">
                                        <span className="text-muted-foreground text-xs">{prettySize(file.size)}</span>
                                        <Button asChild size="sm" variant="outline">
                                            <a href={file.url} download>
                                                <Download className="size-4" /> Download
                                            </a>
                                        </Button>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}

/* ---------------------------------------------------------------- Settings (HR) */

export function SettingsTab({ brand, templates }: { brand: BrandProps; templates: { id: string; name: string }[] }) {
    const { data, setData, post, processing, errors } = useForm<{
        default_variant: Variant;
        disabled_templates: string[];
        signature: File | null;
        remove_signature: boolean;
    }>({
        default_variant: brand.defaultVariant,
        disabled_templates: brand.disabledTemplates,
        signature: null,
        remove_signature: false,
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('brand-studio.settings.update'), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => setData({ ...data, signature: null, remove_signature: false }),
        });
    };

    return (
        <form onSubmit={submit} className="grid max-w-3xl gap-4">
            <Panel title="Authorised signatory (ID card back)">
                <div className="flex items-center gap-4">
                    <div className="flex h-20 w-64 items-center justify-center rounded-md border bg-[repeating-conic-gradient(#f2f7ea_0_25%,#fff_0_50%)] bg-[length:12px_12px]">
                        {brand.signatureUrl && !data.remove_signature ? (
                            <img src={brand.signatureUrl} alt="Current signature" className="max-h-full max-w-full" />
                        ) : (
                            <span className="text-muted-foreground text-xs">None — a blank line</span>
                        )}
                    </div>
                    {brand.canEditSignature ? (
                        <div className="space-y-2 text-sm">
                            <input
                                type="file"
                                accept="image/png"
                                aria-label="Signature image"
                                onChange={(e) => setData('signature', e.target.files?.[0] ?? null)}
                                className="text-sm"
                            />
                            {brand.signatureUrl && (
                                <label className="flex items-center gap-2">
                                    <Checkbox checked={data.remove_signature} onCheckedChange={(on) => setData('remove_signature', on === true)} />{' '}
                                    Remove it
                                </label>
                            )}
                        </div>
                    ) : (
                        <p className="text-muted-foreground text-sm">Only an administrator can change the signatory image.</p>
                    )}
                </div>
                <p className="text-muted-foreground text-xs">
                    One transparent PNG, up to 2 MB. It is drawn in a 260 × 80 box above “Authorised Signatory”.
                </p>
                {errors.signature && <p className="text-destructive text-sm">{errors.signature}</p>}
            </Panel>
            <Panel title="Default design">
                <Segmented<Variant>
                    label="ID card and signature open in"
                    value={data.default_variant}
                    onChange={(v) => setData('default_variant', v)}
                    options={[
                        { value: 'dark', label: 'Dark' },
                        { value: 'light', label: 'Light' },
                    ]}
                />
            </Panel>
            <Panel title="Templates people can use">
                <ul className="space-y-2">
                    {templates.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-3">
                            <Label htmlFor={`tpl-${t.id}`} className="font-normal">
                                {t.name}
                            </Label>
                            <Switch
                                id={`tpl-${t.id}`}
                                checked={!data.disabled_templates.includes(t.id)}
                                onCheckedChange={(on) =>
                                    setData(
                                        'disabled_templates',
                                        on ? data.disabled_templates.filter((x) => x !== t.id) : [...data.disabled_templates, t.id],
                                    )
                                }
                            />
                        </li>
                    ))}
                </ul>
            </Panel>
            <div>
                <Button type="submit" disabled={processing}>
                    {processing && <Loader2 className="size-4 animate-spin" />} Save settings
                </Button>
            </div>
        </form>
    );
}
