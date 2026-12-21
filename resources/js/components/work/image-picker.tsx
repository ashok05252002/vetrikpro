import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '@/components/work/image-attachments';
import { formatBytes } from '@/lib/files';
import { cn } from '@/lib/utils';
import { ImagePlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

export const MAX_IMAGES_PER_POINT = 20;

interface Props {
    value: File[];
    onChange: (files: File[]) => void;
    /** Server-side message, shown under the field. */
    error?: string;
    disabled?: boolean;
}

/**
 * Images picked before a bug is saved: click, drag and drop, or paste a
 * screenshot. Nothing is uploaded here; the form sends the files with the bug.
 * Non-images and anything over 2 MB are refused before they leave the browser.
 */
export default function ImagePicker({ value, onChange, error, disabled = false }: Props) {
    const input = useRef<HTMLInputElement>(null);
    const [clientError, setClientError] = useState<string | null>(null);
    const [dragging, setDragging] = useState(false);

    const previews = useMemo(() => value.map((file) => URL.createObjectURL(file)), [value]);
    useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

    const add = (incoming: File[]) => {
        if (incoming.length === 0) {
            return;
        }

        const wrongType = incoming.find((f) => !ALLOWED_IMAGE_TYPES.includes(f.type));
        const tooBig = incoming.find((f) => f.size > MAX_IMAGE_BYTES);
        const room = MAX_IMAGES_PER_POINT - value.length;

        if (wrongType) {
            setClientError(`“${wrongType.name}” isn’t an image. Only JPG, PNG, WebP or GIF — no videos or documents.`);
            return;
        }
        if (tooBig) {
            setClientError(`“${tooBig.name}” is ${formatBytes(tooBig.size)}. Each image must be 2 MB or smaller.`);
            return;
        }
        if (incoming.length > room) {
            setClientError(`A bug can have up to ${MAX_IMAGES_PER_POINT} images. You can add ${room} more.`);
            return;
        }

        setClientError(null);
        onChange([...value, ...incoming]);
    };

    // Ctrl/Cmd+V of a screenshot anywhere in the form; text pastes are left alone.
    useEffect(() => {
        if (disabled) {
            return;
        }

        const onPaste = (event: ClipboardEvent) => {
            const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
            if (files.length === 0) {
                return;
            }
            event.preventDefault();
            // A pasted screenshot is always called "image.png"; give each a distinct name.
            const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
            add(
                files.map(
                    (f, i) => new File([f], `screenshot-${stamp}${files.length > 1 ? `-${i + 1}` : ''}.${f.type.split('/')[1]}`, { type: f.type }),
                ),
            );
        };

        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, disabled]);

    const remove = (index: number) => {
        setClientError(null);
        onChange(value.filter((_, i) => i !== index));
    };

    const message = clientError ?? error;

    return (
        <div className="grid gap-2">
            <input
                ref={input}
                type="file"
                multiple
                accept={ALLOWED_IMAGE_TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                    add(Array.from(e.target.files ?? []));
                    e.target.value = '';
                }}
            />

            <button
                type="button"
                disabled={disabled}
                onClick={() => input.current?.click()}
                onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    add(Array.from(e.dataTransfer.files));
                }}
                className={cn(
                    'text-muted-foreground hover:bg-muted/50 flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-4 text-sm transition-colors disabled:opacity-50',
                    dragging && 'border-primary bg-muted/50',
                )}
            >
                <ImagePlus className="size-5" />
                <span>
                    <span className="text-foreground font-medium">Choose images</span>, drop them here, or paste a screenshot
                </span>
                <span className="text-xs">JPG, PNG, WebP or GIF · up to 2 MB each · {MAX_IMAGES_PER_POINT} at most</span>
            </button>

            {message && <p className="text-destructive text-sm">{message}</p>}

            {value.length > 0 && (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {value.map((file, index) => (
                        <li key={`${file.name}-${index}`} className="relative overflow-hidden rounded-md border">
                            <img src={previews[index]} alt={file.name} className="bg-muted aspect-video w-full object-cover" />
                            <div className="px-1.5 py-1">
                                <p className="text-muted-foreground truncate text-[11px]">{file.name}</p>
                                <p className="text-muted-foreground text-[10px]">{formatBytes(file.size)}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => remove(index)}
                                disabled={disabled}
                                className="bg-background/90 hover:text-destructive absolute top-1 right-1 rounded-full border p-0.5"
                                aria-label={`Remove ${file.name}`}
                            >
                                <X className="size-3" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
