import { MAX_RADIUS_METERS } from '../../utils/request';

/** No query of this app comes near this length. */
export const MAX_OVERPASS_QUERY_LENGTH = 4 * 1024;
const MAX_TIMEOUT_SECONDS = 25;
/** Roads are fetched for routes of up to 30 km, with a margin around them. */
const MAX_BOX_SIDE_METERS = 40_000;
const METERS_PER_DEGREE = 111_320;

const NUMBER = String.raw`-?\d+(?:\.\d+)?(?:e-?\d+)?`;
const TAG_FILTER = String.raw`\[[^\[\]"]*(?:"[^"]*"[^\[\]"]*)*\]`;
const STATEMENT = String.raw`(?:node|way|relation)(?:${TAG_FILTER})+\([^()"]*\);`;
const QUERY_PATTERN = new RegExp(
    String.raw`^\s*\[out:json\]\[timeout:(\d{1,3})\];\s*\(\s*((?:${STATEMENT}\s*){1,8})\);\s*out(?: body)?(?: center| geom)?;\s*$`
);
const STATEMENT_AREA_PATTERN = new RegExp(String.raw`(?:${TAG_FILTER})\(([^()"]*)\);`, 'g');
const AROUND_PATTERN = new RegExp(String.raw`^around:(${NUMBER}),(${NUMBER}),(${NUMBER})$`);
const BOX_PATTERN = new RegExp(String.raw`^(${NUMBER}),(${NUMBER}),(${NUMBER}),(${NUMBER})$`);

function isPosition(lat: number, lng: number): boolean {
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function isSmallArea(area: string): boolean {
    const around = AROUND_PATTERN.exec(area);
    if (around) {
        const [radius, lat, lng] = around.slice(1).map(Number);
        return radius > 0 && radius <= MAX_RADIUS_METERS && isPosition(lat, lng);
    }

    const box = BOX_PATTERN.exec(area);
    if (!box) return false;
    const [south, west, north, east] = box.slice(1).map(Number);
    if (!isPosition(south, west) || !isPosition(north, east) || south > north || west > east) return false;
    const width = (east - west) * METERS_PER_DEGREE * Math.cos(((south + north) / 2) * Math.PI / 180);
    return (north - south) * METERS_PER_DEGREE <= MAX_BOX_SIDE_METERS && width <= MAX_BOX_SIDE_METERS;
}

/**
 * Whether the query is one this app asks: things with given tags in a small area. The
 * proxy passes nothing else on, so that it cannot be used as an open door to Overpass.
 */
export function isSupportedOverpassQuery(query: string): boolean {
    if (query.length > MAX_OVERPASS_QUERY_LENGTH) return false;
    const match = QUERY_PATTERN.exec(query);
    if (!match || Number(match[1]) > MAX_TIMEOUT_SECONDS) return false;
    return [...match[2].matchAll(STATEMENT_AREA_PATTERN)].every(([, area]) => isSmallArea(area));
}
