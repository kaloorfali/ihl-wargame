import { describe, expect, it } from 'vitest';
import {
    MOBILE_BREAKPOINT,
    clampPanelVisibilityForMobile,
    getDefaultPanelVisibility,
    resolvePanelVisibility,
} from './panelVisibility';

describe('panelVisibility', () => {
    it('uses desktop-open and mobile-collapsed defaults', () => {
        expect(getDefaultPanelVisibility(false)).toEqual({
            leftOpen: true,
            rightOpen: true,
            bottomOpen: true,
        });
        expect(getDefaultPanelVisibility(true)).toEqual({
            leftOpen: false,
            rightOpen: false,
            bottomOpen: false,
        });
    });

    it('uses a tablet-aware compact breakpoint', () => {
        expect(MOBILE_BREAKPOINT).toBeGreaterThan(1024);
    });

    it('prefers explicit scenario view settings over stored state', () => {
        expect(resolvePanelVisibility({
            isMobile: false,
            storedState: {
                leftOpen: true,
                rightOpen: false,
                bottomOpen: false,
            },
            viewSettings: {
                leftPanelOpen: false,
                rightPanelOpen: true,
                bottomPanelOpen: false,
            },
        })).toEqual({
            leftOpen: false,
            rightOpen: true,
            bottomOpen: false,
        });
    });

    it('falls back to stored state when scenario settings are absent', () => {
        expect(resolvePanelVisibility({
            isMobile: false,
            storedState: {
                leftOpen: false,
                rightOpen: true,
                bottomOpen: false,
            },
        })).toEqual({
            leftOpen: false,
            rightOpen: true,
            bottomOpen: false,
        });
    });

    it('clamps to a single open panel on mobile', () => {
        expect(clampPanelVisibilityForMobile({
            leftOpen: true,
            rightOpen: true,
            bottomOpen: true,
        }, true)).toEqual({
            leftOpen: true,
            rightOpen: false,
            bottomOpen: false,
        });
    });
});
