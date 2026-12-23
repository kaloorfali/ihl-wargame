/**
 * MilSymbol Service
 *
 * Provides military symbol generation using MIL-STD-2525 and NATO APP-6 standards.
 * Uses the milsymbol library for symbol rendering.
 */

// Namespace import + manual default resolution prevents Turbopack from tree-shaking
// milsymbol's `ms.Symbol = Symbol` side-effect assignment in src/milsymbol.js.
import * as milsymbolModule from 'milsymbol';
import type { SymbolOptions as UpstreamSymbolOptions } from 'milsymbol';
import type { MilSymbolColorMode, MilSymbolStyleOptions } from '../../types';
import { getCountryFlagDraw, normalizeCountryFlagCode } from './countryFlags';

const ms = ((milsymbolModule as unknown as { default?: unknown }).default ?? milsymbolModule) as Record<string, unknown>;

export interface SymbolColorSet {
    Civilian: string;
    Friend: string;
    Hostile: string;
    Neutral: string;
    Suspect: string;
    Unknown: string;
}

interface GeneratedSymbol {
    asCanvas?: () => HTMLCanvasElement;
    asDOM?: () => SVGSVGElement | HTMLElement;
    asOffscreenCanvas?: () => OffscreenCanvas;
    asSVG(): string;
    toDataURL(): string;
    getAnchor(): { x: number; y: number };
    getColors?: () => unknown;
    getOptions?: () => unknown;
    getOctagonAnchor?: () => { x: number; y: number };
    getSize(): { width: number; height: number };
    getStyle?: () => unknown;
    getMetadata?: () => unknown;
    isValid(extended?: boolean): boolean | object;
}

type RuntimeMilSymbolOptions = Record<string, unknown>;

interface RuntimeBBox {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    merge?: (box: Partial<RuntimeBBox>) => RuntimeBBox;
}

type SymbolDrawInstruction = Record<string, unknown>;

type SymbolPartFunction = ((this: RuntimeSymbolContext, runtimeMs: RuntimeMilSymbolModule) => SymbolPartResult) & {
    __ihlExtensionPart?: string;
};

interface SymbolPartResult {
    pre: SymbolDrawInstruction[];
    post: SymbolDrawInstruction[];
    bbox: RuntimeBBox;
}

interface RuntimeSymbolContext {
    bbox: RuntimeBBox;
    colors: {
        frameColor?: Record<string, string>;
    };
    metadata: {
        affiliation?: string;
        dimension?: string;
        baseGeometry?: {
            bbox?: Partial<RuntimeBBox>;
            g?: {
                type?: string;
                d?: string;
                cx?: number;
                cy?: number;
                r?: number;
            };
        };
    };
    options: {
        country_flag?: unknown;
        full_frame_flag?: unknown;
        generalStars?: unknown;
        signature?: unknown;
        stack?: unknown;
    };
    style: {
        outlineColor?: Record<string, string> | string;
        outlineWidth?: number | string;
        strokeWidth?: number | string;
    };
}

interface RuntimeMilSymbolModule extends Record<string, unknown> {
    BBox?: (box?: Partial<RuntimeBBox>) => RuntimeBBox;
    getSymbolParts?: () => SymbolPartFunction[];
    outline?: (geometry: SymbolDrawInstruction[], outlineWidth: number | string, strokeWidth: number | string, color: unknown) => SymbolDrawInstruction;
    setSymbolParts?: (parts: SymbolPartFunction[]) => unknown;
    __ihlGeneralStarsInstalled?: boolean;
    __ihlSymbolExtensionsInstalled?: boolean;
}

const FLAG_VIEWBOX_WIDTH = 640;
const FLAG_VIEWBOX_HEIGHT = 480;

const cloneBBox = (runtimeMs: RuntimeMilSymbolModule, box?: Partial<RuntimeBBox>): RuntimeBBox => (
    typeof runtimeMs.BBox === 'function'
        ? runtimeMs.BBox(box)
        : {
            x1: typeof box?.x1 === 'number' ? box.x1 : 100,
            y1: typeof box?.y1 === 'number' ? box.y1 : 100,
            x2: typeof box?.x2 === 'number' ? box.x2 : 100,
            y2: typeof box?.y2 === 'number' ? box.y2 : 100,
            merge(nextBox: Partial<RuntimeBBox>) {
                this.x1 = typeof nextBox.x1 === 'number' ? Math.min(this.x1, nextBox.x1) : this.x1;
                this.y1 = typeof nextBox.y1 === 'number' ? Math.min(this.y1, nextBox.y1) : this.y1;
                this.x2 = typeof nextBox.x2 === 'number' ? Math.max(this.x2, nextBox.x2) : this.x2;
                this.y2 = typeof nextBox.y2 === 'number' ? Math.max(this.y2, nextBox.y2) : this.y2;
                return this;
            },
        }
);

const createStarPath = (centerX: number, centerY: number, outerRadius = 8.5, innerRadius = 4): string => {
    const points = Array.from({ length: 10 }, (_, index) => {
        const angle = -Math.PI / 2 + (index * Math.PI) / 5;
        const radius = index % 2 === 0 ? outerRadius : innerRadius;
        return {
            x: Number((centerX + Math.cos(angle) * radius).toFixed(2)),
            y: Number((centerY + Math.sin(angle) * radius).toFixed(2)),
        };
    });

    return `M${points[0].x},${points[0].y} ${points.slice(1).map(point => `L${point.x},${point.y}`).join(' ')} Z`;
};

const rectanglePath = (x1: number, y1: number, x2: number, y2: number): string => (
    `M${x1} ${y1}H${x2}V${y2}H${x1}Z`
);

const circleToPath = (cx: number, cy: number, r: number): string => (
    `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`
);

const getGeometryClipPath = (context: RuntimeSymbolContext): string | undefined => {
    const geometry = context.metadata.baseGeometry?.g;
    if (geometry?.type === 'path' && typeof geometry.d === 'string') {
        return geometry.d;
    }

    if (
        geometry?.type === 'circle'
        && typeof geometry.cx === 'number'
        && typeof geometry.cy === 'number'
        && typeof geometry.r === 'number'
    ) {
        return circleToPath(geometry.cx, geometry.cy, geometry.r);
    }

    const box = context.metadata.baseGeometry?.bbox || context.bbox;
    if (
        typeof box.x1 === 'number'
        && typeof box.y1 === 'number'
        && typeof box.x2 === 'number'
        && typeof box.y2 === 'number'
    ) {
        return rectanglePath(box.x1, box.y1, box.x2, box.y2);
    }

    return undefined;
};

const getBaseGeometryBox = (context: RuntimeSymbolContext, runtimeMs: RuntimeMilSymbolModule): RuntimeBBox => (
    cloneBBox(runtimeMs, context.metadata.baseGeometry?.bbox || context.bbox)
);

const createGeometryStroke = (context: RuntimeSymbolContext): SymbolDrawInstruction | undefined => {
    const geometry = context.metadata.baseGeometry?.g;
    const affiliation = context.metadata.affiliation || 'Friend';
    const frameColor = context.colors.frameColor?.[affiliation] || 'black';
    const strokeWidth = Number(context.style.strokeWidth || 4);

    if (geometry?.type === 'path' && typeof geometry.d === 'string') {
        return {
            type: 'path',
            d: geometry.d,
            fill: 'rgba(0,0,0,0)',
            stroke: frameColor,
            strokewidth: Number.isFinite(strokeWidth) ? strokeWidth : 4,
        };
    }

    if (
        geometry?.type === 'circle'
        && typeof geometry.cx === 'number'
        && typeof geometry.cy === 'number'
        && typeof geometry.r === 'number'
    ) {
        return {
            type: 'circle',
            cx: geometry.cx,
            cy: geometry.cy,
            r: geometry.r,
            fill: 'rgba(0,0,0,0)',
            stroke: frameColor,
            strokewidth: Number.isFinite(strokeWidth) ? strokeWidth : 4,
        };
    }

    return undefined;
};

const installMilsymbolExtensions = (): void => {
    const runtimeMs = ms as RuntimeMilSymbolModule;
    if (
        runtimeMs.__ihlSymbolExtensionsInstalled
        || typeof runtimeMs.getSymbolParts !== 'function'
        || typeof runtimeMs.setSymbolParts !== 'function'
    ) {
        return;
    }

    const countryFlagPart = function countryFlagPart(this: RuntimeSymbolContext, partMs: RuntimeMilSymbolModule): SymbolPartResult {
        const flagDraw = getCountryFlagDraw(this.options.country_flag);
        const emptyBox = cloneBBox(partMs);
        const baseBox = getBaseGeometryBox(this, partMs);

        if (!flagDraw?.length) {
            return { pre: [], post: [], bbox: emptyBox };
        }

        if (this.options.full_frame_flag) {
            const clipPath = getGeometryClipPath(this);
            if (!clipPath) {
                return { pre: [], post: [], bbox: emptyBox };
            }

            const width = Math.max(1, baseBox.x2 - baseBox.x1);
            const height = Math.max(1, baseBox.y2 - baseBox.y1);
            const factor = Math.max(width / FLAG_VIEWBOX_WIDTH, height / FLAG_VIEWBOX_HEIGHT);
            const offsetX = baseBox.x1 + (width - FLAG_VIEWBOX_WIDTH * factor) / 2;
            const offsetY = baseBox.y1 + (height - FLAG_VIEWBOX_HEIGHT * factor) / 2;
            const frameStroke = createGeometryStroke(this);
            const post: SymbolDrawInstruction[] = [
                {
                    type: 'clip',
                    clipId: `ihl-flag-${normalizeCountryFlagCode(this.options.country_flag).toLowerCase()}`,
                    d: clipPath,
                    draw: [
                        {
                            type: 'translate',
                            x: offsetX,
                            y: offsetY,
                            draw: [
                                {
                                    type: 'scale',
                                    factor,
                                    draw: flagDraw,
                                },
                            ],
                        },
                    ],
                },
            ];

            if (frameStroke) {
                post.push(frameStroke);
            }

            return { pre: [], post, bbox: cloneBBox(partMs, baseBox) };
        }

        const factor = 0.09;
        const flagWidth = FLAG_VIEWBOX_WIDTH * factor;
        const flagHeight = FLAG_VIEWBOX_HEIGHT * factor;
        const stackOffset = Math.max(0, Math.trunc(Number(this.options.stack || 0))) * 15;
        const signatureOffset = this.options.signature === '!' ? 30 : 0;
        const x = baseBox.x2 + 18 + stackOffset + signatureOffset;
        const y = baseBox.y1 + Math.max(0, (baseBox.y2 - baseBox.y1 - flagHeight) / 2);
        const border: SymbolDrawInstruction = {
            type: 'path',
            d: rectanglePath(0, 0, FLAG_VIEWBOX_WIDTH, FLAG_VIEWBOX_HEIGHT),
            fill: 'rgba(0,0,0,0)',
            stroke: 'black',
            strokewidth: 12,
        };
        const bbox = cloneBBox(partMs, baseBox);
        bbox.merge?.({
            x1: x,
            y1: y,
            x2: x + flagWidth,
            y2: y + flagHeight,
        });

        return {
            pre: [],
            post: [
                {
                    type: 'translate',
                    x,
                    y,
                    draw: [
                        {
                            type: 'scale',
                            factor,
                            draw: [...flagDraw, border],
                        },
                    ],
                },
            ],
            bbox,
        };
    } as SymbolPartFunction;
    countryFlagPart.__ihlExtensionPart = 'countryFlag';

    const generalStarsPart = function generalStarsPart(this: RuntimeSymbolContext, partMs: RuntimeMilSymbolModule): SymbolPartResult {
        const emptyBox = cloneBBox(partMs);
        const count = Math.max(0, Math.min(5, Math.trunc(Number(this.options.generalStars || 0))));
        const affiliation = this.metadata.affiliation || 'Friend';
        const frameColor = this.colors.frameColor?.[affiliation] || 'black';

        if (!this.metadata.baseGeometry?.g || !Number.isFinite(count) || count <= 0 || !frameColor) {
            return { pre: [], post: [], bbox: emptyBox };
        }

        const spacing = 18;
        const centerY = this.bbox.y1 - 22;
        const startX = 100 - ((count - 1) * spacing) / 2;
        const post = Array.from({ length: count }, (_, index) => ({
            type: 'path',
            d: createStarPath(startX + index * spacing, centerY),
            fill: 'yellow',
            stroke: 'black',
            strokewidth: 2,
        }));
        const bbox = cloneBBox(partMs, this.bbox);
        bbox.merge?.({
            x1: startX - 12,
            y1: centerY - 12,
            x2: startX + (count - 1) * spacing + 12,
            y2: centerY + 12,
        });

        const outlineColor = typeof this.style.outlineColor === 'object' && this.style.outlineColor !== null
            ? this.style.outlineColor[affiliation]
            : this.style.outlineColor;
        const pre = Number(this.style.outlineWidth || 0) > 0 && typeof partMs.outline === 'function'
            ? [partMs.outline(post, this.style.outlineWidth || 0, this.style.strokeWidth || 0, outlineColor)]
            : [];

        return { pre, post, bbox };
    } as SymbolPartFunction;
    generalStarsPart.__ihlExtensionPart = 'generalStars';

    const parts = runtimeMs.getSymbolParts().filter(part => (
        part.__ihlExtensionPart !== 'countryFlag'
        && part.__ihlExtensionPart !== 'generalStars'
        && part.name !== 'countryFlagPart'
        && part.name !== 'generalStarsPart'
    ));
    runtimeMs.setSymbolParts([
        ...parts.slice(0, 2),
        countryFlagPart,
        ...parts.slice(2, 5),
        generalStarsPart,
        ...parts.slice(5),
    ]);
    runtimeMs.__ihlGeneralStarsInstalled = true;
    runtimeMs.__ihlSymbolExtensionsInstalled = true;
};

installMilsymbolExtensions();

// ===== SIDC Components =====

/**
 * Standard Identity/Affiliation codes (Position 2)
 * Determines the color/shape of the symbol frame
 */
export const AFFILIATION = {
    PENDING: 'P',
    UNKNOWN: 'U',
    ASSUMED_FRIEND: 'A',
    FRIEND: 'F',
    NEUTRAL: 'N',
    SUSPECT: 'S',
    HOSTILE: 'H',
    EXERCISE_PENDING: 'G',
    EXERCISE_UNKNOWN: 'W',
    EXERCISE_FRIEND: 'D',
    EXERCISE_NEUTRAL: 'L',
    EXERCISE_ASSUMED_FRIEND: 'M',
    JOKER: 'J',
    FAKER: 'K',
} as const;

export type AffiliationCode = typeof AFFILIATION[keyof typeof AFFILIATION];

/**
 * Battle Dimension codes (Position 3)
 * Determines the symbol category (land, air, sea, etc.)
 */
export const BATTLE_DIMENSION = {
    SPACE: 'P',
    AIR: 'A',
    GROUND: 'G',
    SEA_SURFACE: 'S',
    SEA_SUBSURFACE: 'U',
    SOF: 'F',
    OTHER: 'X',
} as const;

export type BattleDimensionCode = typeof BATTLE_DIMENSION[keyof typeof BATTLE_DIMENSION];

/**
 * Status codes (Position 4)
 * Present/Anticipated/Known/Etc.
 */
export const STATUS = {
    PRESENT: 'P',
    ANTICIPATED: 'A',
    PRESENT_FULLY_CAPABLE: 'C',
    PRESENT_DAMAGED: 'D',
    PRESENT_DESTROYED: 'X',
    PRESENT_FULL_TO_CAPACITY: 'F',
} as const;

export type StatusCode = typeof STATUS[keyof typeof STATUS];

// ===== Symbol Generation =====

export type SymbolOptions = Omit<
    MilSymbolStyleOptions,
    'colorMode' | 'frameColor' | 'iconColor' | 'infoColor' | 'infoBackground' | 'infoBackgroundFrame' | 'outlineColor'
> & Omit<
    UpstreamSymbolOptions,
    keyof MilSymbolStyleOptions | 'size' | 'standard' | 'colorMode' | 'frameColor' | 'iconColor' | 'infoColor' | 'infoBackground' | 'infoBackgroundFrame' | 'outlineColor'
> & {
    size?: number;
    standard?: '2525' | 'APP6';
    colorMode?: MilSymbolColorMode | SymbolColorSet;
    frameColor?: SymbolColorSet | string;
    iconColor?: SymbolColorSet | string;
    infoColor?: SymbolColorSet | string;
    infoBackground?: SymbolColorSet | string;
    infoBackgroundFrame?: SymbolColorSet | string;
    outlineColor?: SymbolColorSet | string;
};

const toRuntimeOptions = (options: SymbolOptions): RuntimeMilSymbolOptions => ({ ...options } as RuntimeMilSymbolOptions);

/**
 * Generate a military symbol SVG element using SIDC code
 */
export const generateSymbol = (sidc: string, options: SymbolOptions = {}): GeneratedSymbol => {
    const defaultOptions: RuntimeMilSymbolOptions = {
        size: 40,
        fill: true,
        frame: true,
    };

    return new ((ms as unknown as { Symbol: new (sidc: string, options: RuntimeMilSymbolOptions) => GeneratedSymbol }).Symbol)(sidc, {
        ...defaultOptions,
        ...toRuntimeOptions(options),
    } as RuntimeMilSymbolOptions);
};

/**
 * Generate a military symbol and return as SVG string
 */
export const generateSymbolSVG = (sidc: string, options: SymbolOptions = {}): string => {
    const symbol = generateSymbol(sidc, options);
    return symbol.asSVG();
};

/**
 * Generate a military symbol and return as data URL (for use in img src or CSS)
 */
export const generateSymbolDataUrl = (sidc: string, options: SymbolOptions = {}): string => {
    const symbol = generateSymbol(sidc, options);
    return symbol.toDataURL();
};

/**
 * Get the symbol's anchor point (center)
 */
export const getSymbolAnchor = (sidc: string, options: SymbolOptions = {}): { x: number; y: number } => {
    const symbol = generateSymbol(sidc, options);
    return symbol.getAnchor();
};

/**
 * Get the symbol's bounding box size
 */
export const getSymbolSize = (sidc: string, options: SymbolOptions = {}): { width: number; height: number } => {
    const symbol = generateSymbol(sidc, options);
    return symbol.getSize();
};

export const getSymbolMetadata = (sidc: string, options: SymbolOptions = {}): unknown => {
    const symbol = generateSymbol(sidc, options) as unknown as GeneratedSymbol;
    return symbol.getMetadata?.();
};

export const getSymbolColors = (sidc: string, options: SymbolOptions = {}): unknown => {
    const symbol = generateSymbol(sidc, options) as unknown as GeneratedSymbol;
    return symbol.getColors?.();
};

export const getSymbolOptions = (sidc: string, options: SymbolOptions = {}): unknown => {
    const symbol = generateSymbol(sidc, options) as unknown as GeneratedSymbol;
    return symbol.getOptions?.();
};

export const getSymbolStyle = (sidc: string, options: SymbolOptions = {}): unknown => {
    const symbol = generateSymbol(sidc, options) as unknown as GeneratedSymbol;
    return symbol.getStyle?.();
};

export const getMilsymbolVersion = (): string | undefined => {
    const maybeGetVersion = (ms as unknown as { getVersion?: () => string }).getVersion;
    try {
        return maybeGetVersion?.call(ms);
    } catch {
        return undefined;
    }
};

export const isValidSidc = (sidc: string, options: SymbolOptions = {}): boolean => {
    const symbol = generateSymbol(sidc, options);
    return Boolean(symbol.isValid());
};

// ===== SIDC Builder Helpers =====

/**
 * Build a basic SIDC code from components
 * Format: S-G-UUUUUU--
 * Position 1: Coding scheme (S = Warfighting)
 * Position 2: Affiliation
 * Position 3: Battle dimension
 * Position 4: Status
 * Positions 5-10: Function ID
 * Positions 11-12: Size/Mobility modifier
 * Positions 13-14: Country code
 * Position 15: Order of battle
 */
export const buildSIDC = (
    affiliation: AffiliationCode,
    battleDimension: BattleDimensionCode,
    status: StatusCode,
    functionId: string,
    modifiers?: {
        sizeModifier?: string;
        countryCode?: string;
        orderOfBattle?: string;
    }
): string => {
    // Start with warfighting coding scheme
    let sidc = 'S';

    // Add affiliation
    sidc += affiliation;

    // Add battle dimension
    sidc += battleDimension;

    // Add status
    sidc += status;

    // Add function ID (pad to 6 characters)
    sidc += functionId.padEnd(6, '-');

    // Add size/mobility modifier (2 characters)
    sidc += (modifiers?.sizeModifier || '--').padEnd(2, '-').slice(0, 2);

    // Add country code (2 characters)
    sidc += (modifiers?.countryCode || '--').padEnd(2, '-').slice(0, 2);

    // Add order of battle (1 character)
    sidc += modifiers?.orderOfBattle || '-';

    return sidc;
};

export const factionToAffiliation = (factionId: string): AffiliationCode => {
    switch (factionId.toUpperCase()) {
        case 'BLUE':
        case 'BLUEFOR':
            return AFFILIATION.FRIEND;
        case 'RED':
        case 'REDFOR':
        case 'OPFOR':
            return AFFILIATION.HOSTILE;
        case 'CIV':
        case 'CIVILIAN':
            return AFFILIATION.NEUTRAL;
        default:
            return AFFILIATION.UNKNOWN;
    }
};

/**
 * Parse SIDC into components
 */
export const parseSIDC = (sidc: string): {
    codingScheme: string;
    affiliation: string;
    battleDimension: string;
    status: string;
    functionId: string;
    sizeModifier: string;
    countryCode: string;
    orderOfBattle: string;
} => {
    return {
        codingScheme: sidc[0] || 'S',
        affiliation: sidc[1] || 'U',
        battleDimension: sidc[2] || 'G',
        status: sidc[3] || 'P',
        functionId: sidc.slice(4, 10) || '------',
        sizeModifier: sidc.slice(10, 12) || '--',
        countryCode: sidc.slice(12, 14) || '--',
        orderOfBattle: sidc[14] || '-',
    };
};
