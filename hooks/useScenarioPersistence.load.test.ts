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
    setAuthMock,
    updateCloudSaveSlotMock,
    openScenarioMock,
} = vi.hoisted(() => ({
    createCloudSaveSlotMock: vi.fn(),
    getCloudSaveSlotMock: vi.fn(),
    listCloudSaveSlotsMock: vi.fn(),
    markCloudSaveSlotLoadedMock: vi.fn(),
    removeChannelMock: vi.fn(),
    channelMock: vi.fn(),
    setAuthMock: vi.fn(async () => undefined),
    updateCloudSaveSlotMock: vi.fn(),
    openScenarioMock: vi.fn(),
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
    updateCloudSaveSlot: updateCloudSaveSlotMock,
}));

vi.mock('./useCloudSave', () => ({
    useCloudSave: () => ({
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
        realtime: { setAuth: setAuthMock },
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
    openScenario: openScenarioMock,
}));

describe('useScenarioPersistence cloud load', () => {
    beforeEach(() => {
        openScenarioMock.mockReset();
        openScenarioMock.mockImplementation((jsonString: string) => ({ data: JSON.parse(jsonString), repair: null }));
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

    it('refreshes a persisted active project on mount', async () => {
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

    const store = (values: Record<string, string>) => {
        vi.mocked(localStorage.getItem).mockImplementation((key) => values[key] ?? null);
        vi.mocked(localStorage.setItem).mockImplementation((key, value) => { values[key] = value; });
        vi.mocked(localStorage.removeItem).mockImplementation((key) => { delete values[key]; });
        return values;
    };
    const guestFile = JSON.stringify({ scenarioName: 'Guest work', slides: [{ id: 'a', state: { units: [{ id: 'u' }] } }] });

    it('keeps a copy on this device that cannot be opened, until it is downloaded', () => {
        const values = store({ ihl_guest_scenario_v1: 'damaged' });
        openScenarioMock.mockImplementation(() => { throw new Error('damaged'); });
        const onUnreadableGuestCopy = vi.fn();
        const options = { ...createHookOptions(), isGuest: true, onUnreadableGuestCopy };
        renderHook(() => useScenarioPersistence(options)).unmount();

        expect(onUnreadableGuestCopy).toHaveBeenCalledExactlyOnceWith('damaged', expect.any(Function));
        expect(values.ihl_guest_scenario_v1).toBeUndefined();
        expect(values.ihl_guest_scenario_unreadable_v1).toBe('damaged');

        renderHook(() => useScenarioPersistence(options)).unmount();
        expect(onUnreadableGuestCopy).toHaveBeenCalledTimes(2);
        onUnreadableGuestCopy.mock.calls[1][1]();
        renderHook(() => useScenarioPersistence(options)).unmount();
        expect(onUnreadableGuestCopy).toHaveBeenCalledTimes(2);
    });

    it('says what was left out of a damaged scenario', () => {
        store({ ihl_guest_scenario_v1: guestFile });
        openScenarioMock.mockImplementation((text: string) => ({
            data: JSON.parse(text), repair: { removedItems: 1, correctedValues: 0 },
        }));
        const options = { ...createHookOptions(), isGuest: true };
        renderHook(() => useScenarioPersistence(options));

        expect(options.applyScenarioData).toHaveBeenCalledOnce();
        expect(options.addToast).toHaveBeenCalledWith(expect.objectContaining({
            type: 'warning', message: expect.stringContaining('1 damaged item'),
        }));
    });

    it('asks once whether to bring a guest scenario along after signing in', () => {
        store({ ihl_guest_scenario_v1: guestFile });
        const onGuestScenarioFound = vi.fn();
        const options = { ...createHookOptions(), userId: 'user-1', onGuestScenarioFound };
        renderHook(() => useScenarioPersistence(options)).unmount();
        renderHook(() => useScenarioPersistence(options)).unmount();

        expect(onGuestScenarioFound).toHaveBeenCalledExactlyOnceWith('Guest work', expect.any(Function));
        expect(options.applyScenarioData).not.toHaveBeenCalled();
        act(() => onGuestScenarioFound.mock.calls[0][1]());
        expect(options.applyScenarioData).toHaveBeenCalledOnce();
    });

    it('does not ask about a guest scenario that is empty', () => {
        store({ ihl_guest_scenario_v1: JSON.stringify({ scenarioName: 'New', slides: [{ id: 'a', state: { units: [] } }] }) });
        const onGuestScenarioFound = vi.fn();
        const options = { ...createHookOptions(), userId: 'user-1', onGuestScenarioFound };
        renderHook(() => useScenarioPersistence(options));
        expect(onGuestScenarioFound).not.toHaveBeenCalled();
    });

    it('counts what was changed during a save as unsaved', async () => {
        const now = '2026-02-12T12:00:00.000Z';
        let finishSave: (slot: unknown) => void = () => undefined;
        updateCloudSaveSlotMock.mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
        const { result, rerender } = renderHook((options) => useScenarioPersistence(options), {
            initialProps: { ...createHookOptions(), userId: 'user-1' },
        });

        let saving: Promise<void> = Promise.resolve();
        act(() => { saving = result.current.saveCurrentToCloudSlot('slot-1'); });
        rerender({ ...createHookOptions(), userId: 'user-1', scenarioName: 'Changed meanwhile' });
        await act(async () => {
            finishSave({ id: 'slot-1', slotName: 'Alpha', createdAt: now, updatedAt: now, lastLoadedAt: null });
            await saving;
        });
        expect(result.current.hasUnsavedCloudChanges).toBe(true);

        rerender({ ...createHookOptions(), userId: 'user-1' });
        expect(result.current.hasUnsavedCloudChanges).toBe(false);
    });

    it('listens for updates on a private channel, signed in', async () => {
        const channel = createMockChannel();
        channelMock.mockImplementation(() => channel);
        store({ 'ihl_active_cloud_slot_user-1': 'slot-1' });
        const options = { ...createHookOptions(), userId: 'user-1' };
        renderHook(() => useScenarioPersistence(options));

        await waitFor(() => expect(channel.subscribe).toHaveBeenCalled());
        expect(channelMock).toHaveBeenCalledWith('mcp-cloud:user-1:slot-1', {
            config: expect.objectContaining({ private: true }),
        });
        expect(setAuthMock.mock.invocationCallOrder[0]).toBeLessThan(channel.subscribe.mock.invocationCallOrder[0]);
    });
});
