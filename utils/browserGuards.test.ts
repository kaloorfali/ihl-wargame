// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    safeAlert,
    safeClipboard,
    safeConfirm,
    safeLocalStorage,
    safeWindow,
} from './browserGuards';

describe('browserGuards', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        const store = new Map<string, string>();
        vi.mocked(window.localStorage.getItem).mockImplementation((key: string) => store.get(key) ?? null);
        vi.mocked(window.localStorage.setItem).mockImplementation((key: string, value: string) => {
            store.set(key, value);
        });
        vi.mocked(window.localStorage.removeItem).mockImplementation((key: string) => {
            store.delete(key);
        });
        vi.mocked(window.localStorage.clear).mockImplementation(() => {
            store.clear();
        });
        window.localStorage.clear();
    });

    it('returns the fallback when localStorage JSON is invalid', () => {
        window.localStorage.setItem('broken-json', '{invalid');

        expect(safeLocalStorage.getJSON('broken-json', { ok: true })).toEqual({ ok: true });
    });

    it('writes to the clipboard when available', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });

        await expect(safeClipboard.writeText('share-link')).resolves.toBe(true);
        expect(writeText).toHaveBeenCalledWith('share-link');
    });

    it('fails safely when the clipboard API is unavailable', async () => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: undefined,
        });

        await expect(safeClipboard.writeText('share-link')).resolves.toBe(false);
    });

    it('delegates window.open through the safe wrapper', () => {
        const openedWindow = { closed: false } as Window;
        const openSpy = vi.spyOn(window, 'open').mockReturnValue(openedWindow);

        expect(safeWindow.open('/view?channel=ABC123')).toBe(openedWindow);
        expect(openSpy).toHaveBeenCalledWith('/view?channel=ABC123', '_blank', 'noopener,noreferrer');
    });

    it('delegates confirm and alert calls', () => {
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
        const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

        expect(safeConfirm('Delete this poll?')).toBe(true);
        safeAlert('Attachment too large');

        expect(confirmSpy).toHaveBeenCalledWith('Delete this poll?');
        expect(alertSpy).toHaveBeenCalledWith('Attachment too large');
    });
});
