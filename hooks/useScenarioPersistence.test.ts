// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FACTIONS, DEFAULT_PRESENTER_SETTINGS, INITIAL_STATE } from '../constants';
import { createDefaultScenarioTimeline } from '../services/timeline';
import type { MapUnit, Slide } from '../types';
import { useScenarioPersistence } from './useScenarioPersistence';

const KEY = 'ihl_guest_scenario_v1';
const UNREADABLE_KEY = 'ihl_guest_scenario_unreadable_v1';

const unit = (id: string): MapUnit => ({ id, faction: 'BLUE', type: 'INFANTRY', position: { lat: 59.3, lng: 18.1 } });
const slidesWith = (...units: MapUnit[]): Slide[] => [{ id: 'phase-1', name: 'Phase 1', state: { ...INITIAL_STATE, units } }];

let stored: Record<string, string>;

beforeEach(() => {
    vi.useFakeTimers();
    stored = {};
    vi.mocked(localStorage.getItem).mockImplementation((key) => stored[key] ?? null);
    vi.mocked(localStorage.setItem).mockImplementation((key, value) => { stored[key] = value; });
    vi.mocked(localStorage.removeItem).mockImplementation((key) => { delete stored[key]; });
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

const createOptions = () => ({
    scenarioName: 'Atlas',
    slides: slidesWith(unit('a')),
    scenarioTimeline: createDefaultScenarioTimeline(),
    unitDefinitions: [],
    factions: DEFAULT_FACTIONS,
    getCurrentSettings: () => ({}),
    leftOpen: true,
    rightOpen: true,
    bottomOpen: true,
    presenterSettings: DEFAULT_PRESENTER_SETTINGS,
    addToast: vi.fn(),
    applyScenarioData: vi.fn(),
    onUnreadableCopy: vi.fn(),
});

const render = (options = createOptions()) => ({ options, ...renderHook((props) => useScenarioPersistence(props), { initialProps: options }) });
const leavePage = () => {
    const event = new Event('beforeunload', { cancelable: true });
    act(() => { window.dispatchEvent(event); });
    return event.defaultPrevented;
};

describe('useScenarioPersistence', () => {
    it('saves shortly after a change, and opens the same scenario next time', () => {
        const first = render();
        expect(stored[KEY]).toBeUndefined();
        act(() => { vi.advanceTimersByTime(3000); });
        expect(first.result.current.saveStatus).toBe('saved');
        first.unmount();

        const second = render();
        expect(second.result.current.restoredScenarioName).toBe('Atlas');
        const [data] = second.options.applyScenarioData.mock.calls[0];
        expect(data.slides[0].state.units).toMatchObject([{ id: 'a' }]);
        expect(second.options.addToast).not.toHaveBeenCalled();
    });

    it('does not offer to continue with an empty scenario', () => {
        render({ ...createOptions(), slides: slidesWith() });
        act(() => { vi.advanceTimersByTime(3000); });
        expect(render().result.current.restoredScenarioName).toBeNull();
    });

    it('saves at once when the page is left, and does not ask when that worked', () => {
        render();
        expect(leavePage()).toBe(false);
        expect(JSON.parse(stored[KEY]).scenarioName).toBe('Atlas');
    });

    it('asks before leaving when the browser would not save', () => {
        const { result } = render();
        vi.mocked(localStorage.setItem).mockImplementation(() => { throw new Error('full'); });
        expect(leavePage()).toBe(true);
        expect(result.current.saveStatus).toBe('error');
    });

    it('does not replace what another tab has saved since, unless asked to', () => {
        const { result, rerender, options } = render();
        act(() => { vi.advanceTimersByTime(3000); });

        // The other tab goes on.
        const other = render({ ...createOptions(), slides: slidesWith(unit('a'), unit('b')) });
        act(() => { vi.advanceTimersByTime(3000); });
        const newer = stored[KEY];
        expect(JSON.parse(newer).slides[0].state.units).toHaveLength(2);

        // Nothing is lost when only the look of this one has changed.
        rerender({ ...options, leftOpen: false });
        act(() => { vi.advanceTimersByTime(3000); });
        expect(stored[KEY]).toBe(newer);
        expect(options.addToast).not.toHaveBeenCalled();

        rerender({ ...options, slides: slidesWith(unit('c')) });
        act(() => { vi.advanceTimersByTime(3000); });
        expect(stored[KEY]).toBe(newer);
        expect(result.current.saveStatus).toBe('error');
        expect(options.addToast).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: expect.stringContaining('Another tab') }));
        expect(leavePage()).toBe(true);

        act(() => { expect(result.current.saveOnThisDevice()).toBe(true); });
        expect(JSON.parse(stored[KEY]).slides[0].state.units).toMatchObject([{ id: 'c' }]);
        other.unmount();
    });

    it('saves on when another tab only has the same scenario, or an empty one', () => {
        const { rerender, options } = render();
        act(() => { vi.advanceTimersByTime(3000); });
        stored[KEY] = JSON.stringify({ ...JSON.parse(stored[KEY]), viewSettings: { leftPanelOpen: false } });
        rerender({ ...options, slides: slidesWith(unit('c')) });
        act(() => { vi.advanceTimersByTime(3000); });
        expect(JSON.parse(stored[KEY]).slides[0].state.units).toMatchObject([{ id: 'c' }]);

        const empty = JSON.parse(stored[KEY]);
        delete empty.slides[0].state.units;
        stored[KEY] = JSON.stringify(empty);
        rerender({ ...options, slides: slidesWith(unit('d')) });
        act(() => { vi.advanceTimersByTime(3000); });
        expect(JSON.parse(stored[KEY]).slides[0].state.units).toMatchObject([{ id: 'd' }]);
        expect(options.addToast).not.toHaveBeenCalled();
    });

    it('knows whether the work also exists as a file', () => {
        const { result, rerender, options } = render();
        expect(result.current.hasUnsavedWork()).toBe(true);
        act(() => { result.current.markAsInFile(); vi.advanceTimersByTime(10); });
        expect(result.current.hasUnsavedWork()).toBe(false);
        rerender({ ...options, leftOpen: false });
        expect(result.current.hasUnsavedWork()).toBe(false);
        // The app notes by itself who placed each item.
        rerender({ ...options, slides: slidesWith({ ...unit('a'), createdByViewerId: 'viewer-1', createdAt: 1 }) });
        expect(result.current.hasUnsavedWork()).toBe(false);
        rerender({ ...options, slides: slidesWith(unit('a'), unit('b')) });
        expect(result.current.hasUnsavedWork()).toBe(true);
    });

    it('keeps a copy that cannot be opened, until it is downloaded', () => {
        stored[KEY] = 'damaged';
        const { options, unmount } = render();
        unmount();
        expect(options.onUnreadableCopy).toHaveBeenCalledExactlyOnceWith('damaged', expect.any(Function));
        expect(stored[UNREADABLE_KEY]).toBe('damaged');

        const again = render();
        again.unmount();
        again.options.onUnreadableCopy.mock.calls[0][1]();
        expect(render().options.onUnreadableCopy).not.toHaveBeenCalled();
    });

    it('says what was left out of a damaged scenario', () => {
        render();
        act(() => { vi.advanceTimersByTime(3000); });
        const file = JSON.parse(stored[KEY]);
        file.slides[0].state.units.push({ id: 'broken' });
        stored[KEY] = JSON.stringify(file);

        const { options } = render();
        expect(options.applyScenarioData.mock.calls[0][0].slides[0].state.units).toHaveLength(1);
        expect(options.addToast).toHaveBeenCalledWith(expect.objectContaining({
            type: 'warning', message: expect.stringContaining('1 damaged item'),
        }));
    });
});
