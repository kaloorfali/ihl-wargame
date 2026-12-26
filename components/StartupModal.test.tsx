import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StartupModal from './StartupModal';

const renderModal = (savedScenarioName: string | null = null, startWithExercises = false) => {
    const handlers = { onContinue: vi.fn(), onNewScenario: vi.fn(), onOpenExercise: vi.fn(), onImportScenario: vi.fn() };
    const view = render(<StartupModal isOpen uiTheme="DARK" savedScenarioName={savedScenarioName} startWithExercises={startWithExercises} {...handlers} />);
    return { ...handlers, ...view };
};

describe('StartupModal', () => {
    it('offers to continue only when there is something to continue', () => {
        renderModal().unmount();
        expect(screen.queryByRole('button', { name: /Continue/ })).not.toBeInTheDocument();

        const { onContinue } = renderModal('Atlas');
        fireEvent.click(screen.getByRole('button', { name: /Continue.*Atlas/ }));
        expect(onContinue).toHaveBeenCalledOnce();
    });

    it('starts a new scenario, or opens a file', () => {
        const { container, onNewScenario, onImportScenario } = renderModal();
        fireEvent.click(screen.getByRole('button', { name: /New Scenario/ }));
        expect(onNewScenario).toHaveBeenCalledOnce();

        fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [new File(['{}'], 'a.json')] } });
        expect(onImportScenario).toHaveBeenCalledOnce();
    });

    it('lists the exercises, and opens the one that is chosen', () => {
        const { onOpenExercise } = renderModal();
        fireEvent.click(screen.getByRole('button', { name: /Learn the Law of War/ }));
        expect(screen.getAllByRole('region')).toHaveLength(5);

        fireEvent.click(screen.getByRole('button', { name: /3\.1 The hospital/ }));
        expect(onOpenExercise).toHaveBeenCalledWith(expect.objectContaining({ id: '3-1-the-hospital' }));

        fireEvent.click(screen.getByRole('button', { name: 'Back' }));
        expect(screen.getByRole('button', { name: /New Scenario/ })).toBeInTheDocument();
    });

    it('goes back to the open scenario when the list was opened from the menu', () => {
        const { onContinue } = renderModal('Atlas', true);
        fireEvent.click(screen.getByRole('button', { name: 'Back' }));
        expect(onContinue).toHaveBeenCalledOnce();
    });
});
