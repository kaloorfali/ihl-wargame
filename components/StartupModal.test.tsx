import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import StartupModal from './StartupModal';
import { CloudSaveSlotSummary } from '../types';

function buildSlot(overrides: Partial<CloudSaveSlotSummary> = {}): CloudSaveSlotSummary {
    return {
        id: 'slot-1',
        slotName: 'Alpha',
        createdAt: '2026-02-12T12:00:00.000Z',
        updatedAt: '2026-02-12T12:00:00.000Z',
        lastLoadedAt: null,
        ...overrides,
    };
}

function renderStartupModal(overrides: Partial<ComponentProps<typeof StartupModal>> = {}) {
    return render(
        <StartupModal
            isOpen={true}
            uiTheme="DARK"
            isLoggedIn={true}
            slots={[buildSlot()]}
            isLoading={false}
            error={null}
            activeSlotId={null}
            autosaveEnabled={false}
            actionType={null}
            actionSlotId={null}
            onRefresh={() => {}}
            onToggleAutosave={() => {}}
            onNewScenario={() => {}}
            onImportScenario={() => {}}
            onLoadSlot={() => {}}
            onRenameSlot={() => {}}
            onDeleteSlot={() => {}}
            {...overrides}
        />
    );
}

describe('StartupModal', () => {
    it('shows cloud autosave off by default and lets the user enable it', () => {
        const onToggleAutosave = vi.fn();

        renderStartupModal({ onToggleAutosave });

        const autosave = screen.getByLabelText('Cloud autosave');
        expect(autosave).not.toBeChecked();

        fireEvent.click(autosave);

        expect(onToggleAutosave).toHaveBeenCalledTimes(1);
        expect(onToggleAutosave).toHaveBeenCalledWith(true);
    });

    it('loads a project from the welcome screen', () => {
        const onLoadSlot = vi.fn();

        renderStartupModal({
            slots: [
                buildSlot({ id: 'slot-1', slotName: 'Alpha' }),
                buildSlot({ id: 'slot-2', slotName: 'Bravo', updatedAt: '2026-02-12T12:05:00.000Z' }),
            ],
            onLoadSlot,
        });

        fireEvent.click(screen.getByText('Bravo'));

        expect(onLoadSlot).toHaveBeenCalledTimes(1);
        expect(onLoadSlot).toHaveBeenCalledWith('slot-2');
    });

    it('renames and deletes projects without loading them', () => {
        const onRenameSlot = vi.fn();
        const onDeleteSlot = vi.fn();
        const onLoadSlot = vi.fn();

        renderStartupModal({
            slots: [
                buildSlot({ id: 'slot-1', slotName: 'Alpha' }),
                buildSlot({ id: 'slot-2', slotName: 'Bravo', updatedAt: '2026-02-12T12:05:00.000Z' }),
            ],
            onRenameSlot,
            onDeleteSlot,
            onLoadSlot,
        });

        fireEvent.click(screen.getByTestId('startup-cloud-slot-menu-slot-2'));
        fireEvent.click(screen.getByTestId('startup-cloud-slot-rename-slot-2'));

        const renameInput = screen.getByDisplayValue('Bravo');
        fireEvent.change(renameInput, { target: { value: 'Bravo Updated' } });
        fireEvent.click(screen.getByText('Save'));

        expect(onRenameSlot).toHaveBeenCalledTimes(1);
        expect(onRenameSlot).toHaveBeenCalledWith('slot-2', 'Bravo Updated');

        fireEvent.click(screen.getByTestId('startup-cloud-slot-menu-slot-2'));
        fireEvent.click(screen.getByTestId('startup-cloud-slot-delete-slot-2'));

        expect(onDeleteSlot).toHaveBeenCalledTimes(1);
        expect(onDeleteSlot).toHaveBeenCalledWith('slot-2');
        expect(onLoadSlot).not.toHaveBeenCalled();
    });
});
