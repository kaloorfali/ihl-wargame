import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SIDCPreviewCard from './SIDCPreviewCard';

describe('SIDCPreviewCard', () => {
    it('lets the preview background switch between dark and light', () => {
        render(
            <SIDCPreviewCard
                sidc="300310001412110000000000000000"
                standard="APP-6"
                previewSize={96}
            />,
        );

        expect(screen.getByText('Valid')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'dark' })).toHaveClass('bg-sky-500/20');

        fireEvent.click(screen.getByRole('button', { name: 'light' }));

        expect(screen.getByRole('button', { name: 'light' })).toHaveClass('bg-sky-500/20');
    });

    it('uses a phone-first adaptive preview layout', () => {
        render(
            <SIDCPreviewCard
                sidc="300310001412110000000000000000"
                standard="APP-6"
                layout="adaptive"
                previewSize={96}
            />,
        );

        const adaptiveLayout = screen.getByTestId('sidc-preview-card').firstElementChild as HTMLElement;
        expect(adaptiveLayout).toHaveClass('flex-col');
        expect(adaptiveLayout).toHaveClass('sm:flex-row');
        expect(adaptiveLayout).toHaveClass('lg:flex-col');
    });

    it('renders yellow general stars when requested', () => {
        render(
            <SIDCPreviewCard
                sidc="300310001412110000000000000000"
                standard="APP-6"
                previewOptions={{ generalStars: 3 }}
                previewSize={96}
            />,
        );

        const preview = screen.getByAltText('Symbol Preview');
        expect(preview.getAttribute('src')).toContain('yellow');
    });

    it('renders selected country flags and full-frame flag fills', async () => {
        render(
            <SIDCPreviewCard
                sidc="300310001412110000000000000000"
                standard="APP-6"
                previewOptions={{ country_flag: 'SWE', full_frame_flag: true }}
                previewSize={96}
            />,
        );

        const preview = screen.getByAltText('Symbol Preview');
        // The flag artwork is fetched the first time a flag is drawn.
        await waitFor(() => {
            expect(decodeURIComponent(preview.getAttribute('src') || '')).toContain('ihl-flag-swe');
        });
        const decodedSrc = decodeURIComponent(preview.getAttribute('src') || '');
        expect(decodedSrc).toContain('#fecb00');
        expect(decodedSrc).toContain('#005293');
    });
});
