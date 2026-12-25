import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StartupModal from './StartupModal';

const renderModal = (savedScenarioName: string | null = null) => {
    const handlers = { onContinue: vi.fn(), onNewScenario: vi.fn(), onImportScenario: vi.fn() };
    const view = render(<StartupModal isOpen uiTheme="DARK" savedScenarioName={savedScenarioName} {...handlers} />);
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
});
