/**
 * Pictures for map markers, with the shadow drawn inside the picture.
 *
 * A CSS filter or transform on a marker makes the browser handle it as a layer
 * of its own. It then sorts all of those layers in every frame, which with 500
 * units took longer than drawing the map. A picture costs nothing extra.
 * `overflow: visible` spares the browser one clipping area for each picture.
 */
import { escapeHtml } from './colors';

/** Room around the symbol for its shadow. */
const MARGIN_PX = 6;
const MAX_CACHED_IMAGES = 2000;
const cache = new Map<string, string>();

interface MarkerShadow {
    offsetY: number;
    blur: number;
    opacity: number;
}

export const SYMBOL_SHADOW: MarkerShadow = { offsetY: 2, blur: 2, opacity: 0.5 };
export const STATUS_SHADOW: MarkerShadow = { offsetY: 1, blur: 2, opacity: 1 };

const SVG_DATA_URL = /^data:image\/svg\+xml;utf8,/;

export const readSvgDataUrl = (url: string): string | null => {
    if (!SVG_DATA_URL.test(url)) return null;
    try {
        return decodeURIComponent(url.replace(SVG_DATA_URL, ''));
    } catch {
        return null;
    }
};

/** `svg` is one complete <svg> element. It fills a square of `size` pixels, like an image with object-fit: contain. */
export const buildSvgMarkerImage = (svg: string, size: number, alt: string, shadow?: MarkerShadow): string => {
    const key = `${size}|${shadow ? `${shadow.offsetY},${shadow.blur},${shadow.opacity}` : ''}|${svg}`;
    const fullSize = size + MARGIN_PX * 2;
    let url = cache.get(key);
    if (!url) {
        const placed = svg.replace(/^\s*<svg([^>]*)>/, (_match, attributes: string) => (
            `<svg${attributes.replace(/\s(?:x|y|width|height|style)="[^"]*"/g, '')} x="${MARGIN_PX}" y="${MARGIN_PX}" width="${size}" height="${size}">`
        ));
        const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="${fullSize}" height="${fullSize}" viewBox="0 0 ${fullSize} ${fullSize}">${shadow
            ? `<filter id="marker-shadow" filterUnits="userSpaceOnUse" x="0" y="0" width="${fullSize}" height="${fullSize}" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="${shadow.offsetY}" stdDeviation="${shadow.blur}" flood-color="#000" flood-opacity="${shadow.opacity}"/></filter><g filter="url(#marker-shadow)">${placed}</g>`
            : placed}</svg>`;
        url = `data:image/svg+xml,${encodeURIComponent(picture)}`;
        if (cache.size >= MAX_CACHED_IMAGES) cache.clear();
        cache.set(key, url);
    }

    return `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" draggable="false" style="position:absolute; left:${-MARGIN_PX}px; top:${-MARGIN_PX}px; width:${fullSize}px; height:${fullSize}px; max-width:none; overflow:visible; pointer-events:none; user-select:none; -webkit-user-select:none; -webkit-user-drag:none; -webkit-touch-callout:none;" />`;
};
