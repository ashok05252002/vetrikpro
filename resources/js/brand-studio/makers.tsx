import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useMemo, useState } from 'react';
import { editableLayers } from './engine';
import {
    DownloadButton,
    MakerLayout,
    Panel,
    PhotoControls,
    Segmented,
    downloadPng,
    fieldsOf,
    usePhoto,
    type BrandProps,
    type Subject,
} from './shared';
import TemplateCanvas from './template-canvas';
import type { Manifest, Template } from './types';

export interface MakerProps {
    manifest: Manifest;
    subject: Subject;
    brand: BrandProps;
    isSelf: boolean;
    canManage: boolean;
}

export function enabledTemplates(manifest: Manifest, brand: BrandProps, canManage: boolean, category: string): Template[] {
    return manifest.templates.filter((t) => t.category === category && !brand.disabledTemplates.includes(t.id) && (!t.adminOnly || canManage));
}

/** A one-canvas maker: pick a template, adjust the photo, edit any editable text, download a PNG. */
function SingleMaker({ manifest, subject, brand, isSelf, canManage, category, empty }: MakerProps & { category: string; empty: string }) {
    const templates = enabledTemplates(manifest, brand, canManage, category);
    const [id, setId] = useState(templates[0]?.id);
    const template = templates.find((t) => t.id === id) ?? templates[0];
    const photo = usePhoto(subject);
    const fields = useMemo(() => fieldsOf(subject, brand), [subject, brand]);
    const editable = useMemo(() => (template ? editableLayers(template.layers ?? [], fields) : []), [template, fields]);
    const [texts, setTexts] = useState<Record<string, Record<string, string>>>({});
    const overrides = useMemo(() => (template ? (texts[template.id] ?? {}) : {}), [texts, template]);

    if (!template) return <p className="text-muted-foreground text-sm">{empty}</p>;

    const opts = { base: brand.assetBase, fields, photo: photo.photo, adjust: photo.adjust, overrides };

    return (
        <MakerLayout
            controls={
                <>
                    {templates.length > 1 && (
                        <Panel>
                            <Segmented
                                label="Design"
                                value={template.id}
                                onChange={setId}
                                options={templates.map((t) => ({ value: t.id, label: t.name.split('·').pop()!.trim() }))}
                            />
                        </Panel>
                    )}
                    <PhotoControls subject={subject} brand={brand} isSelf={isSelf} photo={photo} />
                    {editable.map((e) => (
                        <Panel key={e.path} title="Text">
                            <Label htmlFor={`text-${e.path}`} className="sr-only">
                                Text
                            </Label>
                            <Textarea
                                id={`text-${e.path}`}
                                rows={4}
                                value={overrides[e.path] ?? e.text}
                                onChange={(ev) => setTexts((all) => ({ ...all, [template.id]: { ...overrides, [e.path]: ev.target.value } }))}
                            />
                            <p className="text-muted-foreground text-xs">Up to {e.maxLines} lines; the text gets smaller to fit.</p>
                        </Panel>
                    ))}
                    <DownloadButton onClick={() => downloadPng(template.size!, template.layers ?? [], opts, template.export!.filename)}>
                        Download PNG ({template.size![0]}×{template.size![1]})
                    </DownloadButton>
                </>
            }
            preview={
                <div className="mx-auto max-w-[560px]">
                    <TemplateCanvas
                        label={`${template.name} preview`}
                        size={template.size!}
                        layers={template.layers ?? []}
                        {...opts}
                        onAdjust={photo.setAdjust}
                    />
                </div>
            }
        />
    );
}

export function ProfileMaker(props: MakerProps) {
    return <SingleMaker {...props} category="profile" empty="Profile picture frames are switched off in Brand Studio settings." />;
}

export function PostsMaker(props: MakerProps) {
    return <SingleMaker {...props} category="social" empty="Social posts are switched off in Brand Studio settings." />;
}
