import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CloudSaveSlotsModal from './CloudSaveSlotsModal';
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

describe('CloudSaveSlotsModal', () => {
    it('clicking a project row loads it', async () => {
        const onLoadSlot = vi.fn();

        render(
            <CloudSaveSlotsModal
                isOpen={true}
                uiTheme="DARK"
                slots={[
                    buildSlot({ id: 'slot-1', slotName: 'Alpha' }),
                    buildSlot({ id: 'slot-2', slotName: 'Bravo', updatedAt: '2026-02-12T12:05:00.000Z' }),
                ]}
                isLoading={false}
                activeSlotId="slot-1"
                autosaveEnabled={true}
                actionType={null}
                actionSlotId={null}
                onRefresh={() => {}}
                onClose={() => {}}
                onToggleAutosave={() => {}}
                onCreateSlot={() => {}}
                onSaveToSlot={() => {}}
                onLoadSlot={onLoadSlot}
                onRenameSlot={() => {}}
                onDeleteSlot={() => {}}
            />
        );

        const row = screen.getByTestId('cloud-slot-slot-2');
        fireEvent.click(row);

        expect(onLoadSlot).toHaveBeenCalledTimes(1);
        expect(onLoadSlot).toHaveBeenCalledWith('slot-2');
    });

    it('shows active badge on the active project', () => {
        render(
            <CloudSaveSlotsModal
                isOpen={true}
                uiTheme="DARK"
                slots={[
                    buildSlot({ id: 'slot-1', slotName: 'Alpha' }),
                    buildSlot({ id: 'slot-2', slotName: 'Bravo', updatedAt: '2026-02-12T12:05:00.000Z' }),
                ]}
                isLoading={false}
                activeSlotId="slot-1"
                autosaveEnabled={true}
                actionType={null}
                actionSlotId={null}
                onRefresh={() => {}}
                onClose={() => {}}
                onToggleAutosave={() => {}}
                onCreateSlot={() => {}}
                onSaveToSlot={() => {}}
                onLoadSlot={() => {}}
                onRenameSlot={() => {}}
                onDeleteSlot={() => {}}
            />
        );

        const row = screen.getByTestId('cloud-slot-slot-1');
        expect(row.textContent).toContain('Active');
    });

    it('does not show an empty-project state before projects are loaded', () => {
        const onRefresh = vi.fn();

        render(
            <CloudSaveSlotsModal
                isOpen={true}
                uiTheme="DARK"
                slots={[]}
                hasLoadedSlots={false}
                isLoading={false}
                activeSlotId={null}
                autosaveEnabled={true}
                actionType={null}
                actionSlotId={null}
                onRefresh={onRefresh}
                onClose={() => {}}
                onToggleAutosave={() => {}}
                onCreateSlot={() => {}}
                onSaveToSlot={() => {}}
                onLoadSlot={() => {}}
                onRenameSlot={() => {}}
                onDeleteSlot={() => {}}
            />
        );

        expect(screen.getByText('Cloud projects are not loaded yet.')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Load projects'));

        expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    it('clicking save button saves to that project and does not load it', () => {
        const onSaveToSlot = vi.fn();
        const onLoadSlot = vi.fn();

        render(
            <CloudSaveSlotsModal
                isOpen={true}
                uiTheme="DARK"
                slots={[
                    buildSlot({ id: 'slot-1', slotName: 'Alpha' }),
                    buildSlot({ id: 'slot-2', slotName: 'Bravo', updatedAt: '2026-02-12T12:05:00.000Z' }),
                ]}
                isLoading={false}
                activeSlotId="slot-1"
                autosaveEnabled={true}
                actionType={null}
                actionSlotId={null}
                onRefresh={() => {}}
                onClose={() => {}}
                onToggleAutosave={() => {}}
                onCreateSlot={() => {}}
                onSaveToSlot={onSaveToSlot}
                onLoadSlot={onLoadSlot}
                onRenameSlot={() => {}}
                onDeleteSlot={() => {}}
            />
        );

        const saveButton = screen.getByTestId('cloud-slot-save-slot-2');
        fireEvent.click(saveButton);

        expect(onSaveToSlot).toHaveBeenCalledTimes(1);
        expect(onSaveToSlot).toHaveBeenCalledWith('slot-2');
        expect(onLoadSlot).not.toHaveBeenCalled();
    });

    it('opens actions menu inline and delete action does not trigger load', () => {
        const onDeleteSlot = vi.fn();
        const onLoadSlot = vi.fn();

        render(
            <CloudSaveSlotsModal
                isOpen={true}
                uiTheme="DARK"
                slots={[
                    buildSlot({ id: 'slot-1', slotName: 'Alpha' }),
                    buildSlot({ id: 'slot-2', slotName: 'Bravo', updatedAt: '2026-02-12T12:05:00.000Z' }),
                ]}
                isLoading={false}
                activeSlotId="slot-1"
                autosaveEnabled={true}
                actionType={null}
                actionSlotId={null}
                onRefresh={() => {}}
                onClose={() => {}}
                onToggleAutosave={() => {}}
                onCreateSlot={() => {}}
                onSaveToSlot={() => {}}
                onLoadSlot={onLoadSlot}
                onRenameSlot={() => {}}
                onDeleteSlot={onDeleteSlot}
            />
        );

        fireEvent.click(screen.getByTestId('cloud-slot-menu-slot-2'));

        const menu = screen.getByTestId('cloud-slot-menu-panel-slot-2');
        expect(menu.className.includes('grid-cols-2')).toBe(true);
        expect(menu.className.includes('bottom-full')).toBe(false);

        fireEvent.click(screen.getByTestId('cloud-slot-delete-slot-2'));

        expect(onDeleteSlot).toHaveBeenCalledTimes(1);
        expect(onDeleteSlot).toHaveBeenCalledWith('slot-2');
        expect(onLoadSlot).not.toHaveBeenCalled();
    });

    it('renames a project from the actions menu', () => {
        const onRenameSlot = vi.fn();
        const onLoadSlot = vi.fn();

        render(
            <CloudSaveSlotsModal
                isOpen={true}
                uiTheme="DARK"
                slots={[
                    buildSlot({ id: 'slot-1', slotName: 'Alpha' }),
                    buildSlot({ id: 'slot-2', slotName: 'Bravo', updatedAt: '2026-02-12T12:05:00.000Z' }),
                ]}
                isLoading={false}
                activeSlotId="slot-1"
                autosaveEnabled={true}
                actionType={null}
                actionSlotId={null}
                onRefresh={() => {}}
                onClose={() => {}}
                onToggleAutosave={() => {}}
                onCreateSlot={() => {}}
                onSaveToSlot={() => {}}
                onLoadSlot={onLoadSlot}
                onRenameSlot={onRenameSlot}
                onDeleteSlot={() => {}}
            />
        );

        fireEvent.click(screen.getByTestId('cloud-slot-menu-slot-2'));
        fireEvent.click(screen.getByTestId('cloud-slot-rename-slot-2'));

        const renameInput = screen.getByDisplayValue('Bravo');
        fireEvent.change(renameInput, { target: { value: 'Bravo Updated' } });
        fireEvent.click(screen.getByText('Save'));

        expect(onRenameSlot).toHaveBeenCalledTimes(1);
        expect(onRenameSlot).toHaveBeenCalledWith('slot-2', 'Bravo Updated');
        expect(onLoadSlot).not.toHaveBeenCalled();
    });
});
