// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScenarioPersistence } from './useScenarioPersistence';
import { createDefaultScenarioTimeline } from '../services/timeline';

const {
    createCloudSaveSlotMock,
    getCloudSaveSlotMock,
    listCloudSaveSlotsMock,
    markCloudSaveSlotLoadedMock,
    removeChannelMock,
    channelMock,
} = vi.hoisted(() => ({
    createCloudSaveSlotMock: vi.fn(),
    getCloudSaveSlotMock: vi.fn(),
    listCloudSaveSlotsMock: vi.fn(),
    markCloudSaveSlotLoadedMock: vi.fn(),
    removeChannelMock: vi.fn(),
    channelMock: vi.fn(),
}));

let broadcastHandler: ((event: { payload: unknown }) => void) | null = null;

const createMockChannel = () => {
    const channel = {
        on: vi.fn((_type: string, filter: unknown, handler: (event: { payload: unknown }) => void) => {
            const eventName = typeof filter === 'object' && filter !== null && 'event' in filter
                ? String((filter as { event?: unknown }).event ?? '')
                : '';
            if (!broadcastHandler || eventName === 'cloud_slot_updated') {
                broadcastHandler = handler;
            }
            return channel;
        }),
        subscribe: vi.fn(() => channel),
    };
    return channel;
};

vi.mock('../services/cloudSaveService', () => ({
    createCloudSaveSlot: createCloudSaveSlotMock,
    deleteCloudSaveSlot: vi.fn(),
    getCloudSaveSlot: getCloudSaveSlotMock,
    listCloudSaveSlots: listCloudSaveSlotsMock,
    markCloudSaveSlotLoaded: markCloudSaveSlotLoadedMock,
    renameCloudSaveSlot: vi.fn(),
    updateCloudSaveSlot: vi.fn(),
}));

vi.mock('./useCloudAutosave', () => ({
    useCloudAutosave: () => ({
        saveStatus: 'idle',
        lastSavedAt: null,
        saveError: null,
        triggerSave: vi.fn(async () => ({ ok: true as const })),
    }),
}));

vi.mock('../lib/supabase', () => ({
    supabase: {
        channel: channelMock,
        removeChannel: removeChannelMock,
    },
}));

// Mock current schema helpers to keep these tests focused on cloud load control flow.
vi.mock('../services/scenario/schema', () => ({
    createCurrentScenarioFile: (input: Record<string, unknown>) => ({
        ...input,
        schemaVersion: '3.0',
        version: '3.0',
        timestamp: '2026-02-12T12:00:00.000Z',
    }),
    parseAndMigrateScenario: (jsonString: string) => JSON.parse(jsonString),
}));

describe('useScenarioPersistence cloud load', () => {
    beforeEach(() => {
        getCloudSaveSlotMock.mockReset();
        listCloudSaveSlotsMock.mockReset();
        markCloudSaveSlotLoadedMock.mockReset();
        removeChannelMock.mockReset();
        channelMock.mockReset();
        channelMock.mockImplementation(() => createMockChannel());
        broadcastHandler = null;
        listCloudSaveSlotsMock.mockResolvedValue([]);
        markCloudSaveSlotLoadedMock.mockResolvedValue(null);
        vi.mocked(localStorage.getItem).mockReset();
        vi.mocked(localStorage.getItem).mockReturnValue(null);
        vi.mocked(localStorage.setItem).mockReset();
        vi.mocked(localStorage.removeItem).mockReset();
        localStorage.clear();
        vi.stubGlobal('confirm', vi.fn(() => true));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    const createHookOptions = () => ({
        userId: null,
        scenarioName: 'Current Scenario',
        setScenarioName: vi.fn(),
        slides: [{
            id: 'existing-slide',
            state: {
                units: [],
                arrows: [],
                rulers: [],
                annotations: [],
                drawings: [],
                mapImages: [],
                zones: [],
                environment: { time: '1200', weather: 'CLEAR', windSpeed: 10, visibility: 10000, civilianPattern: 'NORMAL', civilianDensity: 'MODERATE' } as const,
                notes: '',
            },
        }],
        scenarioTimeline: createDefaultScenarioTimeline(),
        unitDefinitions: [],
        factions: [],
        getCurrentSettings: () => ({}),
        leftOpen: true,
        rightOpen: true,
        bottomOpen: true,
        presenterSettings: {} as never,
        addToast: vi.fn(),
        applyScenarioData: vi.fn(),
    });

    it('defaults cloud autosave to off when no preference has been stored', () => {
        const { result } = renderHook(() => useScenarioPersistence(createHookOptions()));

        expect(result.current.autosaveEnabled).toBe(false);
    });

    it('keeps cloud autosave enabled when the user has opted in before', () => {
        vi.mocked(localStorage.getItem).mockImplementation((key: string) => (
            key === 'ihl_cloud_autosave_enabled' ? '1' : null
        ));

        const { result } = renderHook(() => useScenarioPersistence(createHookOptions()));

        expect(result.current.autosaveEnabled).toBe(true);
    });

    it('gives the scenario the name chosen for a new project', async () => {
        const now = '2026-02-12T12:00:00.000Z';
        createCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-9', ownerId: 'user-1', slotName: 'My Project', payload: {}, createdAt: now, updatedAt: now, lastLoadedAt: null,
        });
        const options = { ...createHookOptions(), userId: 'user-1' };
        const { result } = renderHook(() => useScenarioPersistence(options));

        await act(async () => {
            await result.current.createCloudSaveFromCurrent('My Project');
        });

        expect(options.setScenarioName).toHaveBeenCalledWith('My Project');
    });

    it('treats mark-cloud-loaded metadata update as non-blocking', async () => {
        // Use minimal payload since validation is mocked
        getCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-1',
            ownerId: 'user-1',
            slotName: 'Alpha',
            payload: {
                scenarioName: 'Cloud Scenario',
                slides: [{
                    id: 'slide-1',
                    notes: 'Presenter note',
                    camera: { center: { lat: 51.5, lng: -0.09 }, zoom: 12 },
                    state: {
                        units: [],
                        arrows: [],
                        rulers: [],
                        missionBinder: [{ name: 'ROE.pdf', mimeType: 'application/pdf', data: 'base64' }],
                    },
                }],
                settings: {
                    uiScale: 110,
                    selectedZoneShape: 'RECTANGLE',
                    selectedZoneColor: '#00ff00',
                },
                viewSettings: {},
                presenterSettings: {},
                unitDefinitions: [],
                factions: [],
            },
            createdAt: '2026-02-12T12:00:00.000Z',
            updatedAt: '2026-02-12T12:00:00.000Z',
            lastLoadedAt: null,
        });
        markCloudSaveSlotLoadedMock.mockRejectedValue(new Error('mark failed'));

        const addToast = vi.fn();
        const applyScenarioData = vi.fn();
        const { result } = renderHook(() => useScenarioPersistence({
            userId: 'user-1',
            scenarioName: 'Current Scenario',
            setScenarioName: vi.fn(),
            slides: [{
                id: 'existing-slide',
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                    annotations: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    environment: { time: '1200', weather: 'CLEAR', windSpeed: 10, visibility: 10000, civilianPattern: 'NORMAL', civilianDensity: 'MODERATE' },
                    notes: '',
                },
            }],
            scenarioTimeline: createDefaultScenarioTimeline(),
            unitDefinitions: [],
            factions: [],
            getCurrentSettings: () => ({}),
            leftOpen: true,
            rightOpen: true,
            bottomOpen: true,
            // Using type assertion to avoid specifying all PresenterSettings fields
            presenterSettings: {} as never,
            addToast,
            applyScenarioData,
        }));

        // Wait for initial slot fetch to complete
        await act(async () => {
            await Promise.resolve();
        });

        await act(async () => {
            await result.current.loadFromCloudSlot('slot-1');
        });

        // Allow any remaining promises to settle
        await act(async () => {
            await Promise.resolve();
        });

        expect(applyScenarioData).toHaveBeenCalledWith(expect.objectContaining({
            scenarioName: 'Alpha',
            settings: expect.objectContaining({
                uiScale: 110,
                selectedZoneShape: 'RECTANGLE',
                selectedZoneColor: '#00ff00',
            }),
        }), 'saved');
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({
            type: 'success',
            message: 'Loaded cloud save "Alpha".',
        }));
        expect(result.current.activeProjectName).toBe('Alpha');
        expect(result.current.lastSavedAt?.toISOString()).toBe('2026-02-12T12:00:00.000Z');
    });

    it('does not load cloud save slots on mount, then refreshes when opening the modal', async () => {
        listCloudSaveSlotsMock.mockResolvedValueOnce([
            {
                id: 'slot-2',
                slotName: 'Bravo',
                createdAt: '2026-02-12T12:00:00.000Z',
                updatedAt: '2026-02-12T12:10:00.000Z',
                lastLoadedAt: null,
            },
        ]);
        const addToast = vi.fn();
        const applyScenarioData = vi.fn();
        const { result } = renderHook(() => useScenarioPersistence({
            userId: 'user-1',
            scenarioName: 'Current Scenario',
            setScenarioName: vi.fn(),
            slides: [{
                id: 'existing-slide',
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                    annotations: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    environment: { time: '1200', weather: 'CLEAR', windSpeed: 10, visibility: 10000, civilianPattern: 'NORMAL', civilianDensity: 'MODERATE' },
                    notes: '',
                },
            }],
            scenarioTimeline: createDefaultScenarioTimeline(),
            unitDefinitions: [],
            factions: [],
            getCurrentSettings: () => ({}),
            leftOpen: true,
            rightOpen: true,
            bottomOpen: true,
            presenterSettings: {} as never,
            addToast,
            applyScenarioData,
        }));

        await act(async () => {
            await Promise.resolve();
        });

        expect(listCloudSaveSlotsMock).not.toHaveBeenCalled();

        await act(async () => {
            await result.current.openCloudSaves();
        });

        expect(result.current.isCloudSavesModalOpen).toBe(true);
        expect(listCloudSaveSlotsMock).toHaveBeenCalledTimes(1);
        expect(result.current.cloudSaveSlots).toEqual([
            expect.objectContaining({
                id: 'slot-2',
                slotName: 'Bravo',
            }),
        ]);
    });

    it('refreshes a persisted active project on mount so cloud autosave can resume', async () => {
        vi.mocked(localStorage.getItem).mockImplementation((key: string) => (
            key === 'ihl_active_cloud_slot_user-1' ? 'slot-3' : null
        ));
        listCloudSaveSlotsMock.mockResolvedValueOnce([
            {
                id: 'slot-3',
                slotName: 'Charlie',
                createdAt: '2026-02-12T12:00:00.000Z',
                updatedAt: '2026-02-12T12:20:00.000Z',
                lastLoadedAt: null,
            },
        ]);
        const addToast = vi.fn();
        const applyScenarioData = vi.fn();

        const { result } = renderHook(() => useScenarioPersistence({
            userId: 'user-1',
            scenarioName: 'Current Scenario',
            setScenarioName: vi.fn(),
            slides: [{
                id: 'existing-slide',
                state: {
                    units: [],
                    arrows: [],
                    rulers: [],
                    annotations: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    environment: { time: '1200', weather: 'CLEAR', windSpeed: 10, visibility: 10000, civilianPattern: 'NORMAL', civilianDensity: 'MODERATE' },
                    notes: '',
                },
            }],
            scenarioTimeline: createDefaultScenarioTimeline(),
            unitDefinitions: [],
            factions: [],
            getCurrentSettings: () => ({}),
            leftOpen: true,
            rightOpen: true,
            bottomOpen: true,
            presenterSettings: {} as never,
            addToast,
            applyScenarioData,
        }));

        await waitFor(() => expect(listCloudSaveSlotsMock).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(result.current.activeProjectName).toBe('Charlie'));

        expect(result.current.lastSavedAt?.toISOString()).toBe('2026-02-12T12:20:00.000Z');
    });

    it('auto-loads a clean active project after an MCP broadcast', async () => {
        vi.mocked(localStorage.getItem).mockImplementation((key: string) => (
            key === 'ihl_active_cloud_slot_user-1' ? 'slot-4' : null
        ));
        getCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-4',
            ownerId: 'user-1',
            slotName: 'Delta',
            payload: {
                scenarioName: 'MCP Updated Scenario',
                slides: [{ id: 'slide-1', state: { units: [], arrows: [], rulers: [] } }],
                settings: {},
                viewSettings: {},
                presenterSettings: {},
                unitDefinitions: [],
                factions: [],
            },
            createdAt: '2026-02-12T12:00:00.000Z',
            updatedAt: '2026-02-12T12:30:00.000Z',
            lastLoadedAt: null,
        });
        listCloudSaveSlotsMock.mockResolvedValueOnce([
            {
                id: 'slot-4',
                slotName: 'Delta',
                createdAt: '2026-02-12T12:00:00.000Z',
                updatedAt: '2026-02-12T12:25:00.000Z',
                lastLoadedAt: null,
            },
        ]);
        const addToast = vi.fn();
        const applyScenarioData = vi.fn();

        renderHook(() => useScenarioPersistence({
            ...createHookOptions(),
            userId: 'user-1',
            addToast,
            applyScenarioData,
        }));

        await waitFor(() => expect(channelMock).toHaveBeenCalledWith('mcp-cloud:user-1:slot-4', expect.any(Object)));
        expect(broadcastHandler).toBeTruthy();

        await act(async () => {
            broadcastHandler?.({
                payload: {
                    source: 'mcp',
                    slotId: 'slot-4',
                    updatedAt: '2026-02-12T12:30:00.000Z',
                },
            });
            await Promise.resolve();
        });

        await waitFor(() => expect(getCloudSaveSlotMock).toHaveBeenCalledWith('user-1', 'slot-4'));
        expect(applyScenarioData).toHaveBeenCalledWith(expect.objectContaining({
            scenarioName: 'Delta',
        }), 'saved');
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({
            type: 'info',
            message: 'MCP update detected. Refreshing cloud project...',
        }));
    });

    it('ignores unrelated MCP broadcasts for other cloud slots', async () => {
        vi.mocked(localStorage.getItem).mockImplementation((key: string) => (
            key === 'ihl_active_cloud_slot_user-1' ? 'slot-5' : null
        ));
        const addToast = vi.fn();
        const applyScenarioData = vi.fn();

        renderHook(
            () => useScenarioPersistence({
                ...createHookOptions(),
                userId: 'user-1',
                addToast,
                applyScenarioData,
            }),
        );

        await waitFor(() => expect(channelMock).toHaveBeenCalledWith('mcp-cloud:user-1:slot-5', expect.any(Object)));
        expect(broadcastHandler).toBeTruthy();

        await act(async () => {
            broadcastHandler?.({
                payload: {
                    source: 'mcp',
                    slotId: 'slot-other',
                    updatedAt: '2026-02-12T12:40:00.000Z',
                },
            });
            await Promise.resolve();
        });

        expect(getCloudSaveSlotMock).not.toHaveBeenCalled();
        expect(applyScenarioData).not.toHaveBeenCalled();
        expect(addToast).not.toHaveBeenCalledWith(expect.objectContaining({
            message: expect.stringContaining('MCP update'),
        }));
    });
});
