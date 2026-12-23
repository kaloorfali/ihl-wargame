import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ExportScenarioModal from './ExportScenarioModal';

describe('ExportScenarioModal', () => {
    it('lets users choose export sections before exporting', () => {
        const onExport = vi.fn();

        render(
            <ExportScenarioModal
                isOpen={true}
                uiTheme="DARK"
                onClose={() => {}}
                onExport={onExport}
            />
        );

        expect(screen.getByRole('checkbox', { name: /Core scenario/i })).toBeChecked();
        expect(screen.getByRole('checkbox', { name: /Core scenario/i })).toBeDisabled();

        fireEvent.click(screen.getByRole('checkbox', { name: /Unit libraries/i }));
        fireEvent.click(screen.getByRole('checkbox', { name: /Presenter setup/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Export' }));

        expect(onExport).toHaveBeenCalledWith(expect.objectContaining({
            includeMapState: true,
            includeLibraries: false,
            includePresenterSettings: false,
        }));
    });
});
