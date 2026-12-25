// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
    applyDocumentDisplayAccessibility,
    COLOR_MODE_ATTRIBUTE,
} from './documentAccessibility';

describe('applyDocumentDisplayAccessibility', () => {
    afterEach(() => {
        document.documentElement.removeAttribute(COLOR_MODE_ATTRIBUTE);
        document.body.removeAttribute(COLOR_MODE_ATTRIBUTE);
        document.documentElement.className = '';
        document.body.className = '';
    });

    it('applies theme and color accessibility state to the document shell', () => {
        const cleanup = applyDocumentDisplayAccessibility('LIGHT', 'TRITANOPIA');

        expect(document.documentElement).toHaveAttribute(COLOR_MODE_ATTRIBUTE, 'TRITANOPIA');
        expect(document.body).toHaveAttribute(COLOR_MODE_ATTRIBUTE, 'TRITANOPIA');
        expect(document.documentElement).toHaveClass('light-theme');
        expect(document.body).toHaveClass('light-theme');
        expect(document.documentElement).toHaveClass('ihl-color-mode-tritanopia');
        expect(document.body).toHaveClass('ihl-color-mode-tritanopia');

        cleanup();

        expect(document.documentElement).not.toHaveAttribute(COLOR_MODE_ATTRIBUTE);
        expect(document.body).not.toHaveAttribute(COLOR_MODE_ATTRIBUTE);
        expect(document.documentElement).not.toHaveClass('light-theme');
        expect(document.body).not.toHaveClass('light-theme');
        expect(document.documentElement).not.toHaveClass('ihl-color-mode-tritanopia');
        expect(document.body).not.toHaveClass('ihl-color-mode-tritanopia');
    });

    it('replaces the previous color mode class when settings change', () => {
        const cleanupStandard = applyDocumentDisplayAccessibility('DARK', 'STANDARD');
        cleanupStandard();
        applyDocumentDisplayAccessibility('DARK', 'HIGH_CONTRAST');

        expect(document.body).not.toHaveClass('ihl-color-mode-standard');
        expect(document.body).toHaveClass('ihl-color-mode-high-contrast');
        expect(document.body).toHaveAttribute(COLOR_MODE_ATTRIBUTE, 'HIGH_CONTRAST');
    });
});
