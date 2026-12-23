import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SIDCBuilder from './SIDCBuilder';

describe('SIDCBuilder', () => {
    it('updates the SIDC immediately from manual input without an apply button', async () => {
        const onSidcChange = vi.fn();

        render(
            <SIDCBuilder
                initialSidc="SFGPUCI--------"
                onSidcChange={onSidcChange}
                standard="MIL-STD-2525"
            />,
        );

        onSidcChange.mockClear();

        fireEvent.focus(screen.getByLabelText(/manual sidc/i));
        fireEvent.change(screen.getByLabelText(/manual sidc/i), { target: { value: 'SHGPUCI--------' } });

        await waitFor(() => {
            expect(onSidcChange).toHaveBeenLastCalledWith('SHGPUCI--------');
        });
        expect(screen.queryByRole('button', { name: /apply/i })).not.toBeInTheDocument();
    });

    it('does not overwrite the resolved SIDC from partial manual input', () => {
        const onSidcChange = vi.fn();

        render(
            <SIDCBuilder
                initialSidc="SFGPUCI--------"
                onSidcChange={onSidcChange}
                standard="MIL-STD-2525"
            />,
        );

        onSidcChange.mockClear();

        fireEvent.focus(screen.getByLabelText(/manual sidc/i));
        fireEvent.change(screen.getByLabelText(/manual sidc/i), { target: { value: 'SFG' } });

        expect(onSidcChange).not.toHaveBeenCalled();
        expect(screen.getByText('SFGPUCI--------')).toBeInTheDocument();
    });

    it('accepts modern numeric SIDCs without converting them to legacy length', async () => {
        const onSidcChange = vi.fn();
        const modernSidc = '130315003611010300000000000000';

        render(
            <SIDCBuilder
                initialSidc="SFGPUCI--------"
                onSidcChange={onSidcChange}
                standard="MIL-STD-2525"
            />,
        );

        onSidcChange.mockClear();

        fireEvent.focus(screen.getByLabelText(/manual sidc/i));
        fireEvent.change(screen.getByLabelText(/manual sidc/i), { target: { value: modernSidc } });

        await waitFor(() => {
            expect(onSidcChange).toHaveBeenLastCalledWith(modernSidc);
        });
        expect(screen.getByText(modernSidc)).toBeInTheDocument();
        expect(screen.queryByText(/legacy/i)).not.toBeInTheDocument();
    });

    it('can hide the inline preview card when embedded elsewhere', () => {
        render(
            <SIDCBuilder
                initialSidc="SFGPUCI--------"
                onSidcChange={vi.fn()}
                standard="MIL-STD-2525"
                showPreviewCard={false}
            />,
        );

        expect(screen.queryByRole('img', { name: /symbol preview/i })).not.toBeInTheDocument();
        expect(screen.queryByText('Resolved SIDC')).not.toBeInTheDocument();
        expect(screen.getByLabelText(/manual sidc/i)).toBeInTheDocument();
    });

    it('rebuilds the SIDC from raw structural fields instead of app-owned presets', async () => {
        const onSidcChange = vi.fn();

        render(
            <SIDCBuilder
                initialSidc="SFGPUCI--------"
                onSidcChange={onSidcChange}
                standard="MIL-STD-2525"
            />,
        );

        onSidcChange.mockClear();

        expect(screen.getByLabelText(/function id/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/modifier/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/country code/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/order of battle/i)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/function id/i), { target: { value: 'UCA---' } });

        await waitFor(() => {
            expect(onSidcChange).toHaveBeenLastCalledWith('SFGPUCA--------');
        });
    });
});
