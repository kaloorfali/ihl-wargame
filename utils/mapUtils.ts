/**
 * Map Utilities - Re-exports from domain-specific modules
 *
 * This file re-exports all utilities for backward compatibility.
 * New code should import directly from domain-specific modules:
 * - utils/grid.ts - Grid snapping functions
 * - utils/geometry.ts - Geometric calculations
 * - utils/colors.ts - Color and HTML utilities
 */

import { Faction, UnitDefinition, ColorMode, MapTheme, UnitStatus, FactionDefinition, SymbolStandard } from '../types';
import { SVG_SYMBOLS, SVG_FRAMES } from '../constants';
import { buildMilsymbolDataUrl, getLegacySymbolAsset, getUnitSymbolPalette, shouldRenderWithMilsymbol } from './symbology';
import { escapeHtml } from './colors';
import { STATUS_SHADOW, SYMBOL_SHADOW, buildSvgMarkerImage, readSvgDataUrl } from './markerImage';
import { sanitizeImageSourceUrl } from './sanitize';
import { findKnownFactionUnitDefinition } from './toolGuards';

// Re-export from domain modules
export { getSmartGridPosition, snapUnitsToGrid } from './grid';
export { getFactionColor } from './colors';

/**
 * Create custom unit icon for map display
 */
export const createCustomIcon = (
    faction: string,
    typeId: string,
    unitDefinitions: UnitDefinition[],
    isSelected: boolean,
    symbolSize: number,
    _isPreview: boolean,
    isDragging: boolean,
    showLabels: boolean,
    typeLabel: string,
    showUnitLabel: boolean,
    unitLabel: string,
    standard: SymbolStandard,
    colorMode: ColorMode,
    mapTheme: MapTheme,
    status?: UnitStatus,
    showStatus?: boolean,
    factions: FactionDefinition[] = []
) => {
    const symbolPalette = getUnitSymbolPalette(faction, factions, colorMode, mapTheme);
    const color = symbolPalette.accentColor;
    const def = findKnownFactionUnitDefinition(typeId, faction, factions, unitDefinitions);
    const type = def ? def.type : 'LAND';
    const legacyAsset = def ? getLegacySymbolAsset(def.symbol) : getLegacySymbolAsset('INFANTRY');
    const shouldUseMilsymbol = shouldRenderWithMilsymbol(def, standard);
    const milsymbolDataUrl = shouldUseMilsymbol
        ? buildMilsymbolDataUrl(def, faction, standard, symbolSize, colorMode, mapTheme, factions)
        : undefined;

    // SVG Paths
    const frameSet = SVG_FRAMES[faction] || SVG_FRAMES[Faction.BLUE];
    const framePath = frameSet[type] || frameSet['LAND'];
    const symbolPath = legacyAsset.svgKey ? (SVG_SYMBOLS[legacyAsset.svgKey] || SVG_SYMBOLS['INFANTRY']) : undefined;

    // Status Indicator
    let statusIndicator = '';
    if (showStatus) {
        const currentStatus = status || 'ACTIVE';
        let statusColor = '#ffffff';
        let svgContent = '';

        switch (currentStatus) {
            case 'ACTIVE':
                statusColor = '#4ade80';
                svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>`;
                break;
            case 'DAMAGED':
                statusColor = '#facc15';
                svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`;
                break;
            case 'INCAPACITATED':
                statusColor = '#f87171';
                svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><path d="M8 20v2h8v-2"/><path d="m12.5 17-.5-1-.5 1h1z"/><path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"/></svg>`;
                break;
            case 'SURRENDERING':
                statusColor = '#ffffff';
                svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" y1="22" x2="4" y2="15"></line></svg>`;
                break;
            case 'MEDICAL':
                statusColor = '#60a5fa';
                svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>`;
                break;
        }

        const badgeSize = Math.max(8, Math.round(symbolSize * 0.45));
        const badgeOffset = -Math.round(badgeSize * 0.3);

        statusIndicator = `<div style="position:absolute; top:${badgeOffset}px; right:${badgeOffset}px; width:${badgeSize}px; height:${badgeSize}px; z-index:10;">${buildSvgMarkerImage(svgContent.replace('currentColor', statusColor), badgeSize, '', STATUS_SHADOW)}</div>`;
    }

    const fontSize = Math.max(4, Math.round(symbolSize * 0.35));

    // Centred without a transform: see utils/markerImage.ts.
    const labelRowStyle = 'position: absolute; left: 50%; width: 0; display: flex; justify-content: center; pointer-events: none;';
    const labelTextStyle = `flex: none; font-size: ${fontSize}px; white-space: nowrap; font-weight: 800; text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 2px 4px rgba(0,0,0,0.9); font-family: 'Inter', sans-serif; letter-spacing: 0.5px;`;

    const safeCustomSymbolUrl = legacyAsset.type === 'CUSTOM'
        ? sanitizeImageSourceUrl(legacyAsset.customData)
        : '';

    const milsymbolSvg = milsymbolDataUrl ? readSvgDataUrl(milsymbolDataUrl) : null;
    const imageUrl = milsymbolDataUrl && !milsymbolSvg ? milsymbolDataUrl : safeCustomSymbolUrl;
    const usesPlainImage = !milsymbolSvg && Boolean(imageUrl);
    const symbolMarkup = usesPlainImage
        ? `<div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center;">
                <img src="${imageUrl}" alt="${escapeHtml(typeLabel)}" draggable="false" style="width:100%; height:100%; object-fit:contain; pointer-events:none; user-select:none; -webkit-user-select:none; -webkit-user-drag:none; -webkit-touch-callout:none;" />
           </div>`
        : buildSvgMarkerImage(
            milsymbolSvg ?? `<svg viewBox="0 0 100 100">
                    <path d="${framePath}" fill="${symbolPalette.fillColor}" stroke="${color}" stroke-width="4" />
                    ${symbolPath
                        ? `<svg x="20" y="20" width="60" height="60" viewBox="0 0 24 24">
                             <path d="${symbolPath}" fill="none" stroke="${symbolPalette.foregroundColor}" stroke-width="2.5" />
                           </svg>`
                        : `<text x="50" y="58" text-anchor="middle" fill="${symbolPalette.foregroundColor}" font-size="32" font-weight="bold" font-family="monospace">${escapeHtml(legacyAsset.text || '?')}</text>`}
               </svg>`,
            symbolSize,
            typeLabel,
            isSelected ? undefined : SYMBOL_SHADOW,
        );
    const markerFilter = isSelected
        ? ' filter: drop-shadow(0 0 5px rgba(255, 255, 255, 0.6));'
        : usesPlainImage ? ' filter: drop-shadow(0 2px 2px rgba(0,0,0,0.5));' : '';

    const html = `
    <div class="ihl-map-drag-target" style="position: relative; width: ${symbolSize}px; height: ${symbolSize}px; opacity: ${isDragging ? 0.6 : 1.0};${markerFilter}">
        ${symbolMarkup}
        ${statusIndicator}
        ${(showLabels || isSelected) ? `<div style="${labelRowStyle} top: 100%; margin-top: 2px;"><span style="${labelTextStyle} color: white;">${escapeHtml(typeLabel)}</span></div>` : ''}
        ${(showUnitLabel && unitLabel) ? `<div style="${labelRowStyle} bottom: 100%; margin-bottom: 2px;"><span style="${labelTextStyle} color: #e0e7ff;">${escapeHtml(unitLabel)}</span></div>` : ''}
    </div>
    `;

    return {
        options: {
            html,
            className: 'ihl-map-drag-target bg-transparent',
            iconSize: [symbolSize, symbolSize],
            iconAnchor: [symbolSize / 2, symbolSize / 2],
        },
    };
};
