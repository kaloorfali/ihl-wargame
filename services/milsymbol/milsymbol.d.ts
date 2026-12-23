/**
 * Type declarations for milsymbol
 * @see https://www.spatialillusions.com/milsymbol/docs/
 */

declare module 'milsymbol' {
    export interface SymbolOptions {
        /** Symbol size in pixels (default: 100) */
        size?: number;
        /** Draw symbol fill (default: true) */
        fill?: boolean;
        /** Draw symbol frame (default: true) */
        frame?: boolean;
        /** Draw symbol icon (default: true) */
        icon?: boolean;
        /** Stroke width (default: 3) */
        strokeWidth?: number;
        /** Color mode: 'Light', 'Medium', 'Dark', 'FrameColor', or 'IconColor' */
        colorMode?: 'Light' | 'Medium' | 'Dark' | 'FrameColor' | 'IconColor';
        /** Override colors with a single color */
        monoColor?: string;
        /** Use civilian color (default: false) */
        civilianColor?: boolean;
        /** Draw text fields (default: false) */
        infoFields?: boolean;
        /** Unique designation field (T) */
        uniqueDesignation?: string;
        /** Higher formation field (M) */
        higherFormation?: string;
        /** Special headquarters field (AA) */
        specialHeadquarters?: string;
        /** Additional information field (H) */
        additionalInformation?: string;
        /** Direction of travel in degrees */
        direction?: number;
        /** Staff comments field (G) */
        staffComments?: string;
        /** Combat effectiveness field (K) */
        combatEffectiveness?: string;
        /** Signal intelligence field (R2) */
        signatureEquipment?: string;
        /** Country code field (CC) */
        country?: string;
        /** Quantity field (C) */
        quantity?: string;
        /** Reinforced/Reduced field (F) */
        reinforcedReduced?: string;
        /** Evaluation rating field (J) */
        evaluationRating?: string;
        /** IFF/SIF field (P) */
        iffSif?: string;
        /** Hostile engagement status field (AO) */
        engagementType?: string;
        /** Equipment teardown time field (AE) */
        equipmentTeardownTime?: string;
        /** Common identifier field (AF) */
        commonIdentifier?: string;
        /** Override fill color */
        fillColor?: string;
        /** Override frame color */
        frameColor?: string;
        /** Override icon color */
        iconColor?: string;
        /** Use info color for civilian (default: false) */
        infoColor?: string;
        /** Use outline fill (default: false) */
        outlineColor?: string;
        /** Use alternate amplifiers (default: false) */
        alternateMedal?: boolean;
        /** Battle Staff Tools extension: draw 1-5 general officer stars above the frame */
        generalStars?: number | string;
        /** Battle Staff Tools extension: reinforced/reduced marker text */
        reinforced?: string;
        /** Battle Staff Tools extension: flag country selector */
        country_flag?: string;
        /** Battle Staff Tools extension: draw a full-frame flag fill where supported */
        full_frame_flag?: boolean;
    }

    export interface SymbolColors {
        fillColor: string;
        frameColor: string;
        iconColor: string;
        black: string;
        white: string;
    }

    export interface BBox {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
    }

    export class Symbol {
        /**
         * Create a new military symbol
         * @param sidc Symbol Identification Code (15 characters)
         * @param options Optional symbol options
         */
        constructor(sidc: string, options?: SymbolOptions);

        /** Get the symbol as an SVG string */
        asSVG(): string;

        /** Get the symbol as a canvas element */
        asCanvas(ratio?: number): HTMLCanvasElement;

        /** Get the symbol as a Data URL (base64 encoded) */
        toDataURL(): string;

        /** Get the symbol's anchor point */
        getAnchor(): { x: number; y: number };

        /** Get the symbol's octagon anchor point */
        getOctagonAnchor(): { x: number; y: number };

        /** Get the symbol's size */
        getSize(): { width: number; height: number };

        /** Get the symbol's colors */
        getColors(): SymbolColors;

        /** Get the symbol's bounding box */
        getBBox(): BBox;

        /** Check if the symbol is valid */
        isValid(): boolean;

        /** Get validation errors */
        validIcon: boolean;

        /** The SIDC for this symbol */
        SIDC: string;

        /** Symbol options */
        options: SymbolOptions;
    }

    /** Default export is the Symbol class */
    const ms: {
        Symbol: typeof Symbol;
    };

    export default ms;
}
