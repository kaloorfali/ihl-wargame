import { describe, expect, it } from 'vitest';
import {
    applyFactionAffiliationToSidc,
    buildMilsymbolDataUrl,
    buildUnitSymbologyMetadata,
    getUnitSymbolPalette,
    getRenderableSidc,
    normalizeSidc,
    resolveMilsymbolStandardOption,
    sanitizeMilSymbolOptions,
    shouldRenderWithMilsymbol,
} from './symbology';
import { generateSymbolDataUrl } from '../services/milsymbol';
import { DEFAULT_APP6_SYMBOL_OPTIONS, DEFAULT_UNIT_DEFINITIONS, migrateLegacyFactionDefinition } from '../constants';
import type { UnitDefinition } from '../types';

describe('symbology helpers', () => {
    it('normalizes SIDCs to the canonical 15-character format', () => {
        expect(normalizeSidc('sfgpuci----')).toBe('SFGPUCI--------');
    });

    it('strips empty milsymbol option values while preserving upstream-supported options', () => {
        expect(sanitizeMilSymbolOptions({
            stack: 2,
            uniqueDesignation: 'RAVEN',
            country: '   ',
            hostile: undefined,
        })).toEqual({
            stack: 2,
            uniqueDesignation: 'RAVEN',
        });
    });

    it('defines every built-in default as an APP-6 milsymbol with the Light palette', () => {
        expect(DEFAULT_UNIT_DEFINITIONS.length).toBeGreaterThan(0);

        DEFAULT_UNIT_DEFINITIONS.forEach((definition) => {
            expect(definition.standard).toBe('APP-6');
            expect(definition.symbol).toMatchObject({
                type: 'MILSYMBOL',
                colorStrategy: 'CUSTOM',
                milsymbolOptions: DEFAULT_APP6_SYMBOL_OPTIONS,
            });

            if (typeof definition.symbol === 'string') {
                throw new Error(`${definition.id} uses a legacy symbol`);
            }

            const sidc = definition.symbol.sidc;
            if (!sidc) {
                throw new Error(`${definition.id} is missing a SIDC`);
            }

            expect(sidc).toMatch(/^\d{30}$/);
            expect(definition.canonicalSidc).toBe(sidc);
            expect(sidc.slice(8, 10)).toBe('00');
        });
    });

    it('preserves stored faction libraries instead of refreshing built-in unit ids', () => {
        const faction = migrateLegacyFactionDefinition({
            id: 'BLUE',
            label: 'Blue',
            color: '#3b82f6',
            unitLibrary: {
                categories: [],
                units: [{ id: 'INFANTRY', label: 'Saved Infantry', symbol: 'I', type: 'LAND' }],
            },
        });

        const savedUnit = faction.unitLibrary.units[0];
        expect(savedUnit.label).toBe('Saved Infantry');
        expect(savedUnit.symbol).toMatchObject({
            type: 'TEXT',
            text: 'I',
        });
        expect(savedUnit.standard).toBeUndefined();
        expect(savedUnit.canonicalSidc).toBeUndefined();
    });

    it('rewrites SIDC affiliation from the owning faction', () => {
        expect(applyFactionAffiliationToSidc('SFGPUCI--------', 'RED')).toBe('SHGPUCI--------');
        expect(applyFactionAffiliationToSidc('SFGPUCI--------', 'CIV')).toBe('SNGPUCI--------');
        expect(applyFactionAffiliationToSidc('130310001412110000000000000000', 'RED')).toBe('130610001412110000000000000000');
        expect(applyFactionAffiliationToSidc('130310001412110000000000000000', 'CIV')).toBe('130410001412110000000000000000');
    });

    it('renders canonical SIDCs even when the shared app setting is simplified', () => {
        const unit: UnitDefinition = {
            id: 'INFANTRY',
            label: 'Infantry',
            symbol: 'INFANTRY',
            type: 'LAND',
            standard: 'APP-6',
            canonicalSidc: 'SFGPUCI--------',
        };

        expect(shouldRenderWithMilsymbol(unit, 'SIMPLIFIED')).toBe(true);
        expect(getRenderableSidc(unit, 'BLUE', 'SIMPLIFIED')).toBe('SFGPUCI--------');
        expect(getRenderableSidc(unit, 'RED', 'MIL-STD-2525')).toBe('SFGPUCI--------');
    });

    it('always renders explicit MILSYMBOL-authored units through milsymbol', () => {
        const unit: UnitDefinition = {
            id: 'CUSTOM_DRONE',
            label: 'Custom Drone',
            symbol: {
                type: 'MILSYMBOL',
                sidc: 'SFGPUCI--------',
                lastModified: 'MILSYMBOL',
            },
            type: 'AIR',
            standard: 'APP-6',
        };

        expect(shouldRenderWithMilsymbol(unit, 'SIMPLIFIED')).toBe(true);
        expect(getRenderableSidc(unit, 'RED', 'SIMPLIFIED')).toBe('SFGPUCI--------');
    });

    it('applies faction affiliation and palette colors to standards symbols by default', () => {
        const unit: UnitDefinition = {
            id: 'CUSTOM_DRONE',
            label: 'Custom Drone',
            symbol: {
                type: 'MILSYMBOL',
                sidc: 'SFGPUCI--------',
                lastModified: 'MILSYMBOL',
            },
            type: 'AIR',
            standard: 'APP-6',
        };

        const palette = getUnitSymbolPalette('RED', [], 'HIGH_CONTRAST', 'DARK');

        expect(buildMilsymbolDataUrl(unit, 'RED', 'MIL-STD-2525', 56, 'HIGH_CONTRAST', 'DARK')).toBe(
            generateSymbolDataUrl('SHGPUCI--------', {
                size: 56,
                standard: 'APP6',
                ...palette.milsymbolOptions,
            }),
        );
    });

    it('keeps saved custom milsymbol colors when the symbol opts out of faction colors', () => {
        const unit: UnitDefinition = {
            id: 'CUSTOM_SIGNAL',
            label: 'Signal',
            symbol: {
                type: 'MILSYMBOL',
                sidc: 'SFGPUCI--------',
                colorStrategy: 'CUSTOM',
                milsymbolOptions: {
                    fillColor: '#0f172a',
                    frameColor: '#22c55e',
                    iconColor: '#f8fafc',
                    infoFields: true,
                    uniqueDesignation: 'RAVEN',
                    colorMode: 'Dark',
                },
                lastModified: 'MILSYMBOL',
            },
            type: 'LAND',
            standard: 'MIL-STD-2525',
        };

        expect(buildMilsymbolDataUrl(unit, 'RED', 'APP-6', 60, 'STANDARD', 'LIGHT')).toBe(
            generateSymbolDataUrl('SHGPUCI--------', {
                size: 60,
                standard: '2525',
                fillColor: '#0f172a',
                frameColor: '#22c55e',
                iconColor: '#f8fafc',
                infoFields: true,
                uniqueDesignation: 'RAVEN',
                colorMode: 'Dark',
            }),
        );
    });

    it('keeps saved text colors while using faction symbol colors', () => {
        const unit: UnitDefinition = {
            id: 'FACTION_SIGNAL',
            label: 'Signal',
            symbol: {
                type: 'MILSYMBOL',
                sidc: 'SFGPUCI--------',
                colorStrategy: 'FACTION',
                milsymbolOptions: {
                    frameColor: '#22c55e',
                    iconColor: '#f8fafc',
                    infoColor: '#ffcc00',
                    infoOutlineColor: '#111827',
                    uniqueDesignation: 'RAVEN',
                },
                lastModified: 'MILSYMBOL',
            },
            type: 'LAND',
            standard: 'MIL-STD-2525',
        };
        const palette = getUnitSymbolPalette('RED', [], 'STANDARD', 'DARK');

        expect(buildMilsymbolDataUrl(unit, 'RED', 'MIL-STD-2525', 60, 'STANDARD', 'DARK')).toBe(
            generateSymbolDataUrl('SHGPUCI--------', {
                ...palette.milsymbolOptions,
                infoColor: '#ffcc00',
                infoOutlineColor: '#111827',
                uniqueDesignation: 'RAVEN',
                size: 60,
                standard: '2525',
            }),
        );
    });

    it('keeps each unit definition standard even when a different app-wide standard is requested', () => {
        const app6Unit: UnitDefinition = {
            id: 'APP6_UNIT',
            label: 'APP6 Unit',
            symbol: {
                type: 'MILSYMBOL',
                sidc: 'SFGPUCI--------',
                lastModified: 'MILSYMBOL',
            },
            type: 'LAND',
            standard: 'APP-6',
        };

        const milUnit: UnitDefinition = {
            ...app6Unit,
            id: 'MIL_UNIT',
            label: 'MIL Unit',
            standard: 'MIL-STD-2525',
        };

        expect(resolveMilsymbolStandardOption(app6Unit, 'MIL-STD-2525')).toBe('APP6');
        expect(resolveMilsymbolStandardOption(milUnit, 'APP-6')).toBe('2525');
    });

    it('surfaces canonical and explicit standards metadata for AI/search', () => {
        const canonicalUnit: UnitDefinition = {
            id: 'INFANTRY',
            label: 'Infantry',
            symbol: 'INFANTRY',
            type: 'LAND',
            canonicalSidc: 'SFGPUCI--------',
        };
        const explicitUnit: UnitDefinition = {
            id: 'DIRECT',
            label: 'Direct SIDC',
            symbol: {
                type: 'MILSYMBOL',
                sidc: 'SFGPUCA--------',
                lastModified: 'MILSYMBOL',
            },
            type: 'LAND',
        };

        expect(buildUnitSymbologyMetadata(canonicalUnit, 'RED')).toMatchObject({
            sourceType: 'SVG',
            canonicalSidc: 'SFGPUCI--------',
            factionSidc: 'SHGPUCI--------',
            standardsCapable: true,
        });
        expect(buildUnitSymbologyMetadata(explicitUnit, 'BLUE')).toMatchObject({
            sourceType: 'MILSYMBOL',
            explicitSidc: 'SFGPUCA--------',
            factionSidc: 'SFGPUCA--------',
            standardsCapable: true,
        });
    });

    it('builds an accessibility-aware unit palette for rendered symbols', () => {
        expect(getUnitSymbolPalette('RED', [], 'HIGH_CONTRAST', 'DARK')).toMatchObject({
            accentColor: '#f59e0b',
            foregroundColor: '#0f172a',
            cacheKey: '#f59e0b|rgba(245, 158, 11, 0.18)|#0f172a',
        });
    });

    it('varies the symbology palette cache key by accessibility mode for custom symbols', () => {
        const standardPalette = getUnitSymbolPalette('RED', [], 'STANDARD', 'DARK');
        const protanopiaPalette = getUnitSymbolPalette('RED', [], 'PROTANOPIA', 'DARK');
        const standardFrameColor = standardPalette.milsymbolOptions.frameColor as { Friend: string };
        const protanopiaFrameColor = protanopiaPalette.milsymbolOptions.frameColor as { Friend: string };

        expect(standardPalette.cacheKey).not.toBe(protanopiaPalette.cacheKey);
        expect(standardFrameColor.Friend).toBe('#ef4444');
        expect(protanopiaFrameColor.Friend).toBe('#eab308');
    });
});
