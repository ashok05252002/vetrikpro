import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * One tooltip for the whole app, mounted once in the app layout, so no page
 * has to remember to add one. It shows, on mouse hover or keyboard focus:
 *
 *  - an icon-only button or link: its accessible name (aria-label, or the
 *    text of a `.sr-only` child), so "Edit", "Delete", "Back" are never a guess;
 *  - anything with `data-tip="…"`: that text (a real date behind "In 5 days",
 *    why a button is disabled; put it on a wrapper, since a disabled button
 *    gets no mouse events);
 *  - text cut off with an ellipsis: the full text.
 *
 * Controls that already have their own Radix tooltip (data-has-tooltip) or a
 * native `title` are left alone, so nothing shows two tooltips.
 */

const SHOW_DELAY = 350;
const CONTROL = 'button, a[href], [role="button"]';

type Tip = { text: string; x: number; y: number; below: boolean };

/** The text a control would be read out as, if it shows no text of its own. */
function iconOnlyLabel(el: HTMLElement): string | null {
    const hidden = [...el.querySelectorAll<HTMLElement>('.sr-only')].map((s) => s.textContent ?? '').join(' ');
    const visible = (el.textContent ?? '').replace(hidden, '').trim();
    if (visible !== '') {
        return null;
    }

    return (el.getAttribute('aria-label') ?? hidden).trim() || null;
}

function isCutOff(el: HTMLElement): boolean {
    return el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis' && (el.textContent ?? '').trim() !== '';
}

/** What to show for the element under the pointer or focus, and the element to anchor it to. */
function tipFor(target: EventTarget | null): { el: HTMLElement; text: string } | null {
    if (!(target instanceof Element)) {
        return null;
    }

    const explicit = target.closest<HTMLElement>('[data-tip]');
    if (explicit?.dataset.tip) {
        return { el: explicit, text: explicit.dataset.tip };
    }

    const control = target.closest<HTMLElement>(CONTROL);
    if (control && !control.hasAttribute('data-has-tooltip') && !control.title && control.getAttribute('aria-expanded') !== 'true') {
        const label = iconOnlyLabel(control);
        if (label) {
            return { el: control, text: label };
        }
    }

    // Cut-off text: the element itself or a parent a few levels up (the hover
    // often lands on an inner span).
    let node: Element | null = target;
    for (let i = 0; node && i < 4; i++, node = node.parentElement) {
        if (node instanceof HTMLElement && !node.title && !node.closest('[title]') && isCutOff(node)) {
            return { el: node, text: (node.textContent ?? '').trim() };
        }
    }

    return null;
}

function place(el: HTMLElement, text: string): Tip {
    const r = el.getBoundingClientRect();
    const below = r.top < 48;

    return { text, x: r.left + r.width / 2, y: below ? r.bottom + 6 : r.top - 6, below };
}

export default function AutoTooltip() {
    const [tip, setTip] = useState<Tip | null>(null);
    const anchor = useRef<HTMLElement | null>(null);
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => {
        const hide = () => {
            window.clearTimeout(timer.current);
            anchor.current = null;
            setTip(null);
        };

        const open = (target: EventTarget | null, delay: number) => {
            const found = tipFor(target);
            if (found?.el === anchor.current) {
                return;
            }
            hide();
            if (!found) {
                return;
            }
            anchor.current = found.el;
            timer.current = window.setTimeout(() => {
                if (anchor.current === found.el && found.el.isConnected) {
                    setTip(place(found.el, found.text));
                }
            }, delay);
        };

        const onOver = (e: PointerEvent) => {
            if (e.pointerType === 'mouse') {
                open(e.target, SHOW_DELAY);
            }
        };
        const onFocus = (e: FocusEvent) => {
            if (e.target instanceof Element && e.target.matches(':focus-visible')) {
                open(e.target, 0);
            }
        };
        const onOut = (e: PointerEvent) => {
            if (anchor.current && !(e.relatedTarget instanceof Node && anchor.current.contains(e.relatedTarget))) {
                hide();
            }
        };
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();

        document.addEventListener('pointerover', onOver);
        document.addEventListener('pointerout', onOut);
        document.addEventListener('focusin', onFocus);
        document.addEventListener('focusout', hide);
        document.addEventListener('pointerdown', hide, true);
        document.addEventListener('keydown', onKey);
        window.addEventListener('scroll', hide, true);

        return () => {
            hide();
            document.removeEventListener('pointerover', onOver);
            document.removeEventListener('pointerout', onOut);
            document.removeEventListener('focusin', onFocus);
            document.removeEventListener('focusout', hide);
            document.removeEventListener('pointerdown', hide, true);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', hide, true);
        };
    }, []);

    // Keep the box inside the window: shift it once its width is known.
    const box = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = box.current;
        if (!el || !tip) {
            return;
        }
        const r = el.getBoundingClientRect();
        const shift = r.left < 8 ? 8 - r.left : r.right > window.innerWidth - 8 ? window.innerWidth - 8 - r.right : 0;
        el.style.marginLeft = `${shift}px`;
    }, [tip]);

    if (!tip) {
        return null;
    }

    // aria-hidden: the label is already the control's accessible name, so a
    // screen reader should not hear it twice.
    return createPortal(
        <div
            ref={box}
            aria-hidden="true"
            data-auto-tooltip
            className="bg-popover text-popover-foreground animate-in fade-in-0 pointer-events-none fixed z-[100] max-w-xs rounded-md border px-2.5 py-1 text-xs break-words shadow-md"
            style={{ left: tip.x, top: tip.y, transform: `translate(-50%, ${tip.below ? '0' : '-100%'})` }}
        >
            {tip.text}
        </div>,
        document.body,
    );
}
