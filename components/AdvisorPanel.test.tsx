import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_STATE } from '../constants';
import type { ScenarioState } from '../types';
import AdvisorPanel from './AdvisorPanel';

const exerciseState: ScenarioState = {
    ...INITIAL_STATE,
    decisionPoints: [{
        id: 'decision-1',
        phaseId: 'slide-1',
        title: 'Engage or hold?',
        description: 'Enemy movement is observed near a civilian structure.',
        options: [
            { id: 'opt-hold', label: 'Hold fire', description: 'Wait for better target discrimination.', legalAssessment: 'LAWFUL' },
            { id: 'opt-strike', label: 'Strike', description: 'Engage immediately.', legalAssessment: 'UNLAWFUL' },
        ],
        legalImplications: 'Distinction and precautions',
    }],
};

const buildProps = (overrides: Partial<ComponentProps<typeof AdvisorPanel>> = {}): ComponentProps<typeof AdvisorPanel> => {
    const currentState = overrides.currentState ?? INITIAL_STATE;
    return {
        currentState,
        slides: [{ id: 'slide-1', name: 'Phase 1', state: currentState }],
        currentSlideIndex: 0,
        onUpdateState: vi.fn(),
        defaultOpen: true,
        ...overrides,
    };
};

describe('AdvisorPanel', () => {
    beforeEach(() => {
        vi.mocked(window.localStorage.getItem).mockReset();
        vi.mocked(window.localStorage.setItem).mockReset();
    });

    it('records a learner choice, stores progress and shows the assessment', async () => {
        const onUpdateState = vi.fn();
        render(<AdvisorPanel {...buildProps({ currentState: exerciseState, onUpdateState })} />);

        expect(await screen.findByText('Phase 1')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Hold fire/i }));

        expect(onUpdateState).toHaveBeenCalledWith(expect.objectContaining({
            decisionPoints: [expect.objectContaining({ id: 'decision-1', selectedOptionId: 'opt-hold' })],
        }));
        expect(await screen.findByText(/mostly ones that the scenario author assessed as lawful/)).toBeInTheDocument();
        expect(window.localStorage.setItem).toHaveBeenCalledWith('ihl-learn-session-slide-1', expect.stringContaining('opt-hold'));
    });

    it('shows the situation, and goes on to the next phase when the questions are answered', async () => {
        const onNextPhase = vi.fn();
        const slides = [{ ...buildProps().slides[0], state: { ...exerciseState, operationalNotes: 'A bridge with two users.' } }];
        render(<AdvisorPanel {...buildProps({ currentState: slides[0].state, slides, onNextPhase })} />);

        expect(await screen.findByText('A bridge with two users.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Next phase' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Hold fire/i }));
        fireEvent.click(await screen.findByRole('button', { name: 'Next phase' }));
        expect(onNextPhase).toHaveBeenCalledOnce();
    });

    it('can restart a finished exercise', async () => {
        render(<AdvisorPanel {...buildProps({ currentState: exerciseState })} />);
        fireEvent.click(await screen.findByRole('button', { name: /Hold fire/i }));
        fireEvent.click(await screen.findByRole('button', { name: 'Restart exercise' }));
        expect(await screen.findByRole('button', { name: /Hold fire/i })).toBeInTheDocument();
    });

    it('points to MCP when the phase has no exercise and offers no chat input', () => {
        render(<AdvisorPanel {...buildProps()} />);
        expect(screen.getByText('No exercise in this phase')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Connect AI assistant' })).toBeInTheDocument();
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    it('sends a decision to the class as a poll only while presenting', async () => {
        const onPushPoll = vi.fn();
        const props = buildProps({ currentState: exerciseState });
        const { rerender } = render(<AdvisorPanel {...props} />);
        await screen.findByText('Phase 1');
        expect(screen.queryByRole('button', { name: 'Ask class' })).not.toBeInTheDocument();

        rerender(<AdvisorPanel {...props} onPushPoll={onPushPoll} />);
        fireEvent.click(screen.getByRole('button', { name: 'Ask class' }));
        expect(onPushPoll).toHaveBeenCalledWith(expect.objectContaining({ question: 'Engage or hold?', status: 'draft' }));
    });

    it('shows what agents have changed', () => {
        render(<AdvisorPanel {...buildProps({
            mcpEditLog: [{
                id: 'edit-1',
                timestamp: new Date().toISOString(),
                toolName: 'deploy_unit',
                summary: 'Deployed one unit',
                clientName: 'Claude',
            } as NonNullable<ComponentProps<typeof AdvisorPanel>['mcpEditLog']>[number]],
        })} />);

        fireEvent.click(screen.getByRole('button', { name: 'Open AI activity log' }));
        expect(screen.getByText('Deployed one unit')).toBeInTheDocument();
    });

    it('mirrors the presenter session to viewers without letting them answer', async () => {
        const onMirrorStateChange = vi.fn();
        const { unmount } = render(<AdvisorPanel {...buildProps({ currentState: exerciseState, onMirrorStateChange })} />);
        await waitFor(() => expect(onMirrorStateChange).toHaveBeenLastCalledWith({ learnSession: expect.objectContaining({ title: 'Phase 1' }) }));
        const mirroredState = onMirrorStateChange.mock.lastCall![0];
        unmount();

        render(<AdvisorPanel {...buildProps({ interactionMode: 'readOnlyMirror', mirroredState })} />);
        expect(screen.getByRole('button', { name: /Hold fire/i })).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'Connect AI assistant via MCP' })).not.toBeInTheDocument();
    });

    it('opens on request, maximizes and closes', () => {
        const props = buildProps({ defaultOpen: false });
        const { rerender } = render(<AdvisorPanel {...props} />);
        expect(screen.queryByText('No exercise in this phase')).not.toBeInTheDocument();
        rerender(<AdvisorPanel {...props} openRequestId={1} />);
        fireEvent.click(screen.getByRole('button', { name: 'Maximize panel' }));
        expect(screen.getByRole('button', { name: 'Minimize panel' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Close IHL Advisor panel' }));
        expect(screen.queryByText('No exercise in this phase')).not.toBeInTheDocument();
    });
});
