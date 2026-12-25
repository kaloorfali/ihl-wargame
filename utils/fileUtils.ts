import { FactionDefinition, UnitDefinition } from '../types';
import { compactScenarioFile } from '../services/scenario/compact';
import { compressScenarioJson, decompressScenarioJson, isCompressionSupported } from './compression';
import {
    createCurrentScenarioFile,
    CurrentScenarioFile,
} from '../services/scenario/schema';

// File size limits (in bytes)
export const FILE_SIZE_LIMITS = {
    /** Maximum size for scenario JSON files (5MB) */
    SCENARIO: 5 * 1024 * 1024,
    /** Maximum size for image files (10MB) */
    IMAGE: 10 * 1024 * 1024,
    /** Maximum size for document attachments (25MB) */
    DOCUMENT: 25 * 1024 * 1024,
    /** Maximum size for mission binder files (25MB) */
    MISSION_BINDER: 25 * 1024 * 1024,
} as const;

export type FileSizeCategory = keyof typeof FILE_SIZE_LIMITS;

export const IMAGE_FILE_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif';

const SUPPORTED_RASTER_IMAGE_MIME_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
]);

const SUPPORTED_RASTER_IMAGE_EXTENSIONS = new Set([
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.gif',
]);

type NormalizedRasterImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';

/**
 * Validates file size against a category limit.
 * @throws Error if file exceeds the limit
 */
export const validateFileSize = (file: File, category: FileSizeCategory): void => {
    const limit = FILE_SIZE_LIMITS[category];
    if (file.size > limit) {
        const limitMB = (limit / (1024 * 1024)).toFixed(1);
        const actualMB = (file.size / (1024 * 1024)).toFixed(1);
        throw new Error(
            `File "${file.name}" is too large (${actualMB}MB). Maximum allowed size is ${limitMB}MB.`
        );
    }
};

function getFileExtension(filename: string): string {
    const lastDotIndex = filename.lastIndexOf('.');
    return lastDotIndex >= 0 ? filename.slice(lastDotIndex).toLowerCase() : '';
}

function normalizeRasterImageMimeType(mimeType: string): NormalizedRasterImageMimeType | null {
    const normalized = mimeType.trim().toLowerCase();
    if (normalized === 'image/jpg') {
        return 'image/jpeg';
    }
    if (
        normalized === 'image/png' ||
        normalized === 'image/jpeg' ||
        normalized === 'image/webp' ||
        normalized === 'image/gif'
    ) {
        return normalized;
    }
    return null;
}

function detectRasterImageMimeType(bytes: Uint8Array): NormalizedRasterImageMimeType | null {
    if (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4E &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0D &&
        bytes[5] === 0x0A &&
        bytes[6] === 0x1A &&
        bytes[7] === 0x0A
    ) {
        return 'image/png';
    }

    if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
        return 'image/jpeg';
    }

    if (
        bytes.length >= 6 &&
        bytes[0] === 0x47 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x38 &&
        (bytes[4] === 0x37 || bytes[4] === 0x39) &&
        bytes[5] === 0x61
    ) {
        return 'image/gif';
    }

    if (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
    ) {
        return 'image/webp';
    }

    return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';

    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        const chunk = bytes.subarray(offset, offset + chunkSize);
        binary += String.fromCharCode(...chunk);
    }

    return btoa(binary);
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
    if (typeof file.arrayBuffer === 'function') {
        return file.arrayBuffer();
    }

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const result = event.target?.result;
            if (result instanceof ArrayBuffer) {
                resolve(result);
                return;
            }
            reject(new Error('Failed to read image file'));
        };
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsArrayBuffer(file);
    });
}

export const isSupportedRasterImageFile = (file: File): boolean => {
    const extension = getFileExtension(file.name);
    const fileType = file.type.trim().toLowerCase();
    const hasSupportedExtension = SUPPORTED_RASTER_IMAGE_EXTENSIONS.has(extension);
    const hasSupportedMimeType = !fileType || SUPPORTED_RASTER_IMAGE_MIME_TYPES.has(fileType);

    return hasSupportedExtension && hasSupportedMimeType;
};

export const readImageFileAsDataUrl = async (file: File): Promise<string> => {
    validateFileSize(file, 'IMAGE');

    if (!isSupportedRasterImageFile(file)) {
        throw new Error(
            `Unsupported image type for "${file.name}". Use PNG, JPEG, WebP, or GIF files.`
        );
    }

    const buffer = await readFileAsArrayBuffer(file);
    const detectedMimeType = detectRasterImageMimeType(new Uint8Array(buffer));

    if (!detectedMimeType) {
        throw new Error(
            `Could not verify "${file.name}" as a supported raster image. Use PNG, JPEG, WebP, or GIF files.`
        );
    }

    const declaredMimeType = normalizeRasterImageMimeType(file.type);
    if (declaredMimeType && declaredMimeType !== detectedMimeType) {
        throw new Error(
            `Image file type mismatch for "${file.name}". The file content does not match its declared type.`
        );
    }

    return `data:${detectedMimeType};base64,${arrayBufferToBase64(buffer)}`;
};

export const sanitizeScenarioFilename = (filename: string): string => {
    const normalized = filename
        .replace(/[^a-z0-9._-]/gi, '_')
        .replace(/_+/g, '_')
        .replace(/^[._-]+|[._-]+$/g, '')
        .slice(0, 80);

    return normalized || 'scenario';
};

/**
 * Reads a JSON file and parses its contents.
 * Validates file size before reading.
 */
export const readFileAsJSON = <T = unknown>(file: File, sizeCategory: FileSizeCategory = 'SCENARIO'): Promise<T> => {
    return new Promise((resolve, reject) => {
        // Validate file size first
        try {
            validateFileSize(file, sizeCategory);
        } catch (error) {
            reject(error);
            return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target?.result as string);
                resolve(data);
            } catch {
                reject(new Error('Failed to parse JSON file'));
            }
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsText(file);
    });
};

export const exportScenarioAsCurrent = (
    scenarioName: string,
    slides: Parameters<typeof createCurrentScenarioFile>[0]['slides'],
    factions: FactionDefinition[],
    settings?: unknown,
    viewSettings?: unknown,
    presenterSettings?: Parameters<typeof createCurrentScenarioFile>[0]['presenterSettings'],
    scenarioTimeline?: Parameters<typeof createCurrentScenarioFile>[0]['scenarioTimeline'],
    unitDefinitions?: UnitDefinition[]
): CurrentScenarioFile => createCurrentScenarioFile({
    scenarioName,
    slides,
    factions,
    unitDefinitions,
    settings,
    viewSettings,
    presenterSettings,
    scenarioTimeline,
});

// ===== Scenario Download Functions =====

/**
 * Downloads scenario data as a JSON file.
 * @param scenarioData The scenario data object
 * @param filename The filename (without extension)
 */
export const downloadScenarioAsJson = (scenarioData: unknown, filename: string): void => {
    const json = JSON.stringify(compactScenarioFile(scenarioData), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sanitizeScenarioFilename(filename)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

/**
 * Downloads scenario data as a compressed .wargame file.
 * Falls back to uncompressed JSON if compression is not supported.
 * @param scenarioData The scenario data object
 * @param filename The filename (without extension)
 * @returns Promise that resolves when download completes
 */
export const downloadScenarioCompressed = async (
    scenarioData: unknown,
    filename: string
): Promise<void> => {
    if (!isCompressionSupported()) {
        // Fallback to uncompressed
        downloadScenarioAsJson(scenarioData, filename);
        return;
    }

    const compressed = await compressScenarioJson(compactScenarioFile(scenarioData));
    const isActuallyCompressed = compressed.startsWith('COMPRESSED:');

    if (!isActuallyCompressed) {
        // Compression didn't help, use regular JSON
        downloadScenarioAsJson(scenarioData, filename);
        return;
    }

    const blob = new Blob([compressed], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sanitizeScenarioFilename(filename)}.wargame`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

/**
 * Reads a scenario file (either JSON or compressed .wargame format).
 * Automatically detects format and decompresses if needed.
 * @param file The file to read
 * @returns Promise with the parsed scenario data
 */
export const readScenarioFile = async <T = unknown>(file: File): Promise<T> => {
    // Validate file size
    validateFileSize(file, 'SCENARIO');

    if (!isScenarioFile(file)) {
        throw new Error('Invalid scenario file type. Use a .json or .wargame file.');
    }

    const text = await file.text();

    // Check if it's compressed format
    if (text.startsWith('COMPRESSED:')) {
        return decompressScenarioJson<T>(text, FILE_SIZE_LIMITS.SCENARIO);
    }

    // Regular JSON
    try {
        return JSON.parse(text) as T;
    } catch {
        throw new Error('Failed to parse scenario file. Invalid JSON format.');
    }
};

/**
 * Checks if a file appears to be a valid scenario file.
 */
export const isScenarioFile = (file: File): boolean => {
    const name = file.name.toLowerCase();
    return name.endsWith('.json') || name.endsWith('.wargame');
};
