import { describe, expect, it } from 'vitest';
import { exportFilename, fillTemplate, fitText, layoutStack, wrap, type Measure } from './fit';
import type { TextLayer } from './types';

// Every character is half the font size wide: easy numbers to reason about.
const measure: Measure = (text, size) => text.length * size * 0.5;

const layer = (over: Partial<TextLayer> = {}): TextLayer => ({
    type: 'text',
    font: 'heading',
    weight: 700,
    fontSize: 40,
    color: '#000',
    maxWidth: 400,
    ...over,
});

describe('fitText', () => {
    it('keeps the full size when one line fits', () => {
        const fit = fitText('Short name', layer(), measure); // 10 chars × 20 = 200
        expect(fit).toMatchObject({ size: 40, lines: ['Short name'] });
    });

    it('shrinks toward minFontSize on one line before it wraps', () => {
        // 24 chars: one line fits at 33px (24 × 16.5 = 396), not at 34.
        const fit = fitText('Arunachallam Chenbagavel', layer({ minFontSize: 30, maxLines: 2 }), measure);
        expect(fit.lines).toHaveLength(1);
        expect(fit.size).toBe(33);
    });

    it('wraps at the largest size where every line fits, only when one line cannot', () => {
        const name = 'Arunachallampillai Chenbagavelli Maharasi'; // 41 chars
        const fit = fitText(name, layer({ minFontSize: 30, maxLines: 2, lineHeight: 1.1 }), measure);
        expect(fit.lines.length).toBe(2);
        expect(fit.lines.join(' ')).toBe(name);
        fit.lines.forEach((line) => expect(measure(line, fit.size)).toBeLessThanOrEqual(400));
        // The largest such size: one more pixel would break the rule.
        const bigger = wrap(name, fit.size + 1, 400, measure);
        expect(bigger.length > 2 || bigger.some((l) => measure(l, fit.size + 1) > 400) || fit.size === 40).toBe(true);
        expect(fit.height).toBeCloseTo(2 * fit.size * 1.1);
    });

    it('never cuts words or overflows, even below minFontSize', () => {
        const fit = fitText('Supercalifragilisticexpialidocious', layer({ maxWidth: 200, minFontSize: 30 }), measure);
        expect(fit.lines).toEqual(['Supercalifragilisticexpialidocious']);
        expect(measure(fit.lines[0], fit.size)).toBeLessThanOrEqual(200);
        expect(fit.lines[0]).not.toContain('…');
    });

    it('treats empty text as no lines', () => {
        expect(fitText('', layer(), measure).lines).toEqual([]);
    });
});

describe('layoutStack', () => {
    const items: TextLayer[] = [
        layer({ field: 'fullName', minFontSize: 30, maxLines: 2, lineHeight: 1.1, gapAfter: 12 }),
        layer({ field: 'designation', fontSize: 28, gapAfter: 26 }),
        layer({ template: 'BLOOD {bloodGroup}', fontSize: 22, hideIfEmpty: 'bloodGroup' }),
    ];

    it('puts each item below the previous one plus its gap', () => {
        const placed = layoutStack(650, items, { fullName: 'Maria', designation: 'Dev', bloodGroup: 'B+' }, () => measure);
        expect(placed.map((p) => p.top)).toEqual([650, 650 + 40 * 1.1 + 12, 650 + 44 + 12 + 28 * 1.2 + 26]);
    });

    it('pushes later items down when the name takes two lines', () => {
        const one = layoutStack(650, items, { fullName: 'Maria', designation: 'Dev', bloodGroup: 'B+' }, () => measure);
        const two = layoutStack(
            650,
            items,
            { fullName: 'Arunachallampillai Chenbagavelli Maharasi', designation: 'Dev', bloodGroup: 'B+' },
            () => measure,
        );
        expect(two[0].fitted.lines).toHaveLength(2);
        expect(two[1].top).toBeGreaterThan(one[1].top);
    });

    it('leaves out an item whose hideIfEmpty field is empty', () => {
        const placed = layoutStack(0, items, { fullName: 'Maria', designation: 'Dev', bloodGroup: '' }, () => measure);
        expect(placed).toHaveLength(2);
    });
});

describe('helpers', () => {
    it('fills templates and names files safely', () => {
        expect(fillTemplate('EMP ID  {employeeCode}', { employeeCode: 'VSPL-0007' })).toBe('EMP ID  VSPL-0007');
        expect(exportFilename('{fullName}-vetrik-profile.png', { fullName: 'Maria Peter Rufin M' })).toBe('maria-peter-rufin-m-vetrik-profile.png');
    });
});
