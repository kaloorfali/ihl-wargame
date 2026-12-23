// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./compression', () => ({
    compressScenarioJson: vi.fn(),
    decompressScenarioJson: vi.fn(),
    isCompressionSupported: vi.fn(),
}));

import {
    FILE_SIZE_LIMITS,
    downloadScenarioCompressed,
    exportScenarioAsCurrent,
    IMAGE_FILE_ACCEPT,
    isScenarioFile,
    isSupportedRasterImageFile,
    readImageFileAsDataUrl,
    readFileAsJSON,
    readScenarioFile,
} from './fileUtils';
import {
    compressScenarioJson,
    decompressScenarioJson,
    isCompressionSupported,
} from './compression';

const compressScenarioJsonMock = vi.mocked(compressScenarioJson);
const decompressScenarioJsonMock = vi.mocked(decompressScenarioJson);
const isCompressionSupportedMock = vi.mocked(isCompressionSupported);

describe('fileUtils', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Object.defineProperty(URL, 'createObjectURL', {
            configurable: true,
            writable: true,
            value: vi.fn(() => 'blob:test'),
        });
        Object.defineProperty(URL, 'revokeObjectURL', {
            configurable: true,
            writable: true,
            value: vi.fn(),
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('readFileAsJSON', () => {
        it('parses a valid JSON file', async () => {
            const content = { name: 'test', value: 123 };
            const file = new File([JSON.stringify(content)], 'test.json', {
                type: 'application/json',
            });

            await expect(readFileAsJSON(file)).resolves.toEqual(content);
        });

        it('rejects invalid JSON', async () => {
            const file = new File(['not valid json {'], 'invalid.json', {
                type: 'application/json',
            });

            await expect(readFileAsJSON(file)).rejects.toThrow('Failed to parse JSON file');
        });
    });

    describe('scenario file helpers', () => {
        it('exports current scenario files with per-faction and global unit libraries', () => {
            const file = exportScenarioAsCurrent(
                'Library Round Trip',
                [{
                    id: 'slide-1',
                    state: {
                        units: [],
                        arrows: [],
                        annotations: [],
                        rulers: [],
                        drawings: [],
                        mapImages: [],
                        zones: [],
                        environment: {
                            time: '1200',
                            weather: 'CLEAR',
                            windSpeed: 0,
                            visibility: 1000,
                            civilianPattern: 'NORMAL',
                            civilianDensity: 'SPARSE',
                        },
                        notes: '',
                    },
                }],
                [{
                    id: 'BLUE',
                    label: 'Blue',
                    color: '#2563eb',
                    unitLibrary: {
                        units: [{
                            id: 'LIB_RECON',
                            label: 'Library Recon',
                            symbol: { type: 'SVG', svgKey: 'RECON' },
                            type: 'LAND',
                        }],
                        categories: [],
                    },
                }],
                {},
                {},
                undefined,
                undefined,
                [{
                    id: 'GLOBAL_RECON',
                    label: 'Global Recon',
                    symbol: { type: 'SVG', svgKey: 'RECON' },
                    type: 'LAND',
                }],
            );

            expect(file.factions[0]?.unitLibrary.units[0]?.id).toBe('LIB_RECON');
            expect(file.unitDefinitions?.[0]?.id).toBe('GLOBAL_RECON');
        });

        it('accepts both .json and .wargame scenario files', () => {
            expect(
                isScenarioFile(new File(['{}'], 'scenario.json', { type: 'application/json' }))
            ).toBe(true);
            expect(
                isScenarioFile(new File(['COMPRESSED:data'], 'scenario.wargame', { type: 'application/json' }))
            ).toBe(true);
            expect(
                isScenarioFile(new File(['{}'], 'scenario.txt', { type: 'text/plain' }))
            ).toBe(false);
        });

        it('parses regular JSON scenario files directly', async () => {
            const scenario = { scenarioName: 'Plain JSON' };
            const file = new File([JSON.stringify(scenario)], 'plain.json', {
                type: 'application/json',
            });
            Object.defineProperty(file, 'text', {
                value: vi.fn(async () => JSON.stringify(scenario)),
            });

            await expect(readScenarioFile(file)).resolves.toEqual(scenario);
            expect(decompressScenarioJsonMock).not.toHaveBeenCalled();
        });

        it('uses decompression for compressed scenario files', async () => {
            const scenario = { scenarioName: 'Compressed' };
            decompressScenarioJsonMock.mockResolvedValue(scenario);
            const file = new File(['COMPRESSED:payload'], 'compressed.wargame', {
                type: 'application/json',
            });
            Object.defineProperty(file, 'text', {
                value: vi.fn(async () => 'COMPRESSED:payload'),
            });

            await expect(readScenarioFile(file)).resolves.toEqual(scenario);
            expect(decompressScenarioJsonMock).toHaveBeenCalledWith(
                'COMPRESSED:payload',
                FILE_SIZE_LIMITS.SCENARIO
            );
        });

        it('rejects invalid scenario file extensions', async () => {
            const file = new File(['{}'], 'scenario.txt', { type: 'text/plain' });
            Object.defineProperty(file, 'text', {
                value: vi.fn(async () => '{}'),
            });

            await expect(readScenarioFile(file)).rejects.toThrow('Invalid scenario file type');
        });

        it('reports invalid scenario JSON consistently', async () => {
            const file = new File(['{'], 'scenario.json', { type: 'application/json' });
            Object.defineProperty(file, 'text', {
                value: vi.fn(async () => '{'),
            });

            await expect(readScenarioFile(file)).rejects.toThrow('Invalid JSON format');
        });
    });

    describe('image file helpers', () => {
        it('documents the raster-only image accept list', () => {
            expect(IMAGE_FILE_ACCEPT).toBe('.png,.jpg,.jpeg,.webp,.gif');
        });

        it('reads verified raster images as normalized data URLs', async () => {
            const pngBytes = new Uint8Array([
                0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00,
            ]);
            const file = new File([pngBytes], 'overlay.png', { type: 'image/png' });

            await expect(readImageFileAsDataUrl(file)).resolves.toMatch(/^data:image\/png;base64,/);
            expect(isSupportedRasterImageFile(file)).toBe(true);
        });

        it('rejects SVG images before they can become map overlays', async () => {
            const file = new File(['<svg onload="alert(1)"></svg>'], 'overlay.svg', {
                type: 'image/svg+xml',
            });

            await expect(readImageFileAsDataUrl(file)).rejects.toThrow('Unsupported image type');
            expect(isSupportedRasterImageFile(file)).toBe(false);
        });

        it('rejects files whose extension and content do not match', async () => {
            const jpegBytes = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00]);
            const file = new File([jpegBytes], 'overlay.png', { type: 'image/png' });

            await expect(readImageFileAsDataUrl(file)).rejects.toThrow('does not match');
        });
    });

    describe('downloadScenarioCompressed', () => {
        it('downloads .wargame when compression succeeds', async () => {
            isCompressionSupportedMock.mockReturnValue(true);
            compressScenarioJsonMock.mockResolvedValue('COMPRESSED:payload');
            const clickSpy = vi
                .spyOn(HTMLAnchorElement.prototype, 'click')
                .mockImplementation(() => {});
            const appendSpy = vi.spyOn(document.body, 'appendChild');
            const removeSpy = vi.spyOn(document.body, 'removeChild');

            await downloadScenarioCompressed({ scenarioName: 'Alpha' }, 'mission');

            const link = appendSpy.mock.calls[0]?.[0] as HTMLAnchorElement;
            expect(link.download).toBe('mission.wargame');
            expect(clickSpy).toHaveBeenCalledTimes(1);
            expect(removeSpy).toHaveBeenCalledWith(link);
            expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
            expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
        });

        it('falls back to .json when compression is unsupported', async () => {
            isCompressionSupportedMock.mockReturnValue(false);
            const clickSpy = vi
                .spyOn(HTMLAnchorElement.prototype, 'click')
                .mockImplementation(() => {});
            const appendSpy = vi.spyOn(document.body, 'appendChild');

            await downloadScenarioCompressed({ scenarioName: 'Bravo' }, 'mission');

            const link = appendSpy.mock.calls[0]?.[0] as HTMLAnchorElement;
            expect(link.download).toBe('mission.json');
            expect(clickSpy).toHaveBeenCalledTimes(1);
            expect(compressScenarioJsonMock).not.toHaveBeenCalled();
        });

        it('falls back to .json when compression output is not actually compressed', async () => {
            isCompressionSupportedMock.mockReturnValue(true);
            compressScenarioJsonMock.mockResolvedValue('{"scenarioName":"Charlie"}');
            const clickSpy = vi
                .spyOn(HTMLAnchorElement.prototype, 'click')
                .mockImplementation(() => {});
            const appendSpy = vi.spyOn(document.body, 'appendChild');

            await downloadScenarioCompressed({ scenarioName: 'Charlie' }, 'mission');

            const link = appendSpy.mock.calls[0]?.[0] as HTMLAnchorElement;
            expect(link.download).toBe('mission.json');
            expect(clickSpy).toHaveBeenCalledTimes(1);
        });
    });
});
