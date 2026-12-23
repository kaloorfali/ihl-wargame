import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdvancedMilsymbolModal from './AdvancedMilsymbolModal';

describe('AdvancedMilsymbolModal', () => {
    it('keeps a single preview summary and exposes direct milsymbol SIDC controls', async () => {
        render(
            <AdvancedMilsymbolModal
                isOpen
                onClose={vi.fn()}
                initialSidc="SFGPUCI--------"
                initialStandard="MIL-STD-2525"
                onApply={vi.fn()}
            />,
        );

        await screen.findByText('Resolved SIDC');

        expect(screen.getAllByText('Resolved SIDC')).toHaveLength(1);
        expect(screen.getAllByRole('img', { name: /symbol preview/i })).toHaveLength(1);
        expect(screen.getByLabelText(/standard/i)).toHaveValue('MIL-STD-2525');
        expect(screen.getByLabelText(/manual sidc/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/function id/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/^modifier$/i, { selector: 'input' })).toBeInTheDocument();
        expect(screen.getByLabelText(/country code/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/order of battle/i)).toBeInTheDocument();
    });

    it('updates the pinned summary when the SIDC becomes invalid', async () => {
        render(
            <AdvancedMilsymbolModal
                isOpen
                onClose={vi.fn()}
                initialSidc="SFGPUCI--------"
                initialStandard="MIL-STD-2525"
                onApply={vi.fn()}
            />,
        );

        const manualSidcInput = await screen.findByLabelText(/manual sidc/i);
        fireEvent.focus(manualSidcInput);
        fireEvent.change(manualSidcInput, { target: { value: 'SFGPUUF--------' } });
        fireEvent.blur(manualSidcInput);

        await waitFor(() => {
            expect(screen.getByText('Needs Review')).toBeInTheDocument();
        });

        expect(screen.getByText(/does not resolve in the bundled milsymbol tables/i)).toBeInTheDocument();
        expect(screen.getByText(/adjust it before applying/i)).toBeInTheDocument();
    });

    it('applies the selected milsymbol standard instead of a fixed app-owned one', async () => {
        const onApply = vi.fn();

        render(
            <AdvancedMilsymbolModal
                isOpen
                onClose={vi.fn()}
                initialSidc="SFGPUCI--------"
                initialStandard="MIL-STD-2525"
                onApply={onApply}
            />,
        );

        fireEvent.change(await screen.findByLabelText(/standard/i), { target: { value: 'APP-6' } });
        fireEvent.click(screen.getByRole('button', { name: /apply/i }));

        await waitFor(() => {
            expect(onApply).toHaveBeenCalledWith(expect.objectContaining({
                sidc: 'SFGPUCI--------',
                standard: 'APP-6',
            }));
        });
    }, 15000);
});
