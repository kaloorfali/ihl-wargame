// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
    applyDocumentDisplayAccessibility,
    COLOR_MODE_ATTRIBUTE,
    getDocumentColorModeClassName,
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
        expect(document.documentElement).toHaveClass(getDocumentColorModeClassName('TRITANOPIA'));
        expect(document.body).toHaveClass(getDocumentColorModeClassName('TRITANOPIA'));

        cleanup();

        expect(document.documentElement).not.toHaveAttribute(COLOR_MODE_ATTRIBUTE);
        expect(document.body).not.toHaveAttribute(COLOR_MODE_ATTRIBUTE);
        expect(document.documentElement).not.toHaveClass('light-theme');
        expect(document.body).not.toHaveClass('light-theme');
        expect(document.documentElement).not.toHaveClass(getDocumentColorModeClassName('TRITANOPIA'));
        expect(document.body).not.toHaveClass(getDocumentColorModeClassName('TRITANOPIA'));
    });

    it('replaces the previous color mode class when settings change', () => {
        const cleanupStandard = applyDocumentDisplayAccessibility('DARK', 'STANDARD');
        cleanupStandard();
        applyDocumentDisplayAccessibility('DARK', 'HIGH_CONTRAST');

        expect(document.body).not.toHaveClass(getDocumentColorModeClassName('STANDARD'));
        expect(document.body).toHaveClass(getDocumentColorModeClassName('HIGH_CONTRAST'));
        expect(document.body).toHaveAttribute(COLOR_MODE_ATTRIBUTE, 'HIGH_CONTRAST');
    });
});
