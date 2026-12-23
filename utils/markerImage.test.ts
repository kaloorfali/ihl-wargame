// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DEFAULT_UNIT_DEFINITIONS } from '../constants';
import type { UnitDefinition, UnitStatus } from '../types';
import { createCustomIcon } from './mapUtils';
import { SYMBOL_SHADOW, buildSvgMarkerImage } from './markerImage';

const readPicture = (html: string): Document => {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const source = holder.querySelector('img')!.getAttribute('src')!;
    return new DOMParser().parseFromString(decodeURIComponent(source.replace(/^data:image\/svg\+xml,/, '')), 'image/svg+xml');
};

const createIcon = (units: UnitDefinition[], typeId: string, status?: UnitStatus, selected = false) => String(createCustomIcon(
    'BLUE', typeId, units, selected, 40, false, false, true, 'A & <B>', true, "1st 'Alpha'", 'SIMPLIFIED', 'STANDARD', 'DARK', status, Boolean(status), [],
).options.html);

describe('marker images', () => {
    it('fits the symbol inside a picture with room for the shadow', () => {
        const picture = readPicture(buildSvgMarkerImage('<svg width="47" height="32" viewBox="21 46 158 108" stroke-width="3"><path d="M0 0"/></svg>', 40, 'Tank', SYMBOL_SHADOW));
        const symbol = picture.querySelector('g > svg')!;

        expect(picture.querySelector('parsererror')).toBeNull();
        expect(picture.documentElement.getAttribute('width')).toBe('52');
        expect(symbol.getAttribute('width')).toBe('40');
        expect(symbol.getAttribute('viewBox')).toBe('21 46 158 108');
        expect(symbol.getAttribute('stroke-width')).toBe('3');
        expect(picture.querySelector('feDropShadow')).not.toBeNull();
    });

    it('gives every built-in unit a valid picture', () => {
        for (const unit of DEFAULT_UNIT_DEFINITIONS) {
            expect(readPicture(createIcon(DEFAULT_UNIT_DEFINITIONS, unit.id)).querySelector('parsererror'), unit.id).toBeNull();
        }
    });

    it('draws text symbols and statuses as pictures too', () => {
        const units: UnitDefinition[] = [{ id: 'OWN', label: 'Own', symbol: { type: 'TEXT', text: '<&' }, type: 'LAND' }];
        const holder = document.createElement('div');
        holder.innerHTML = createIcon(units, 'OWN', 'SURRENDERING');

        expect(readPicture(holder.innerHTML).querySelector('text')?.textContent).toBe('<&');
        expect(holder.querySelectorAll('img')).toHaveLength(2);
        expect(holder.textContent).toContain('A & <B>');
        expect(holder.textContent).toContain("1st 'Alpha'");
    });

    it('keeps markers free of effects that make the browser treat each one as a layer', () => {
        const html = createIcon(DEFAULT_UNIT_DEFINITIONS, 'INFANTRY', 'ACTIVE').replace(/src="[^"]*"/g, '');
        expect(html).not.toMatch(/filter:|transform:/);
        expect(createIcon(DEFAULT_UNIT_DEFINITIONS, 'INFANTRY', 'ACTIVE', true)).toContain('filter: drop-shadow');
    });
});
