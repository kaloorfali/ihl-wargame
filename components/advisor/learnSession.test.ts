import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '../../constants';
import type { DecisionPoint, ScenarioInject, Slide } from '../../types';
import { advanceLearnSession, buildScenarioLearnSession, restoreLearnSession } from './learnSession';

const decision = (id: string): DecisionPoint => ({
    id,
    phaseId: 'slide-1',
    title: `Decision ${id}`,
    description: 'Movement near a clinic.',
    legalImplications: 'Distinction and proportionality',
    options: [
        { id: `${id}-hold`, label: 'Hold fire', description: 'Verify first.', legalAssessment: 'LAWFUL' },
        { id: `${id}-strike`, label: 'Strike now', description: 'Engage.', legalAssessment: 'UNLAWFUL', consequences: 'Clinic damaged.' },
    ],
});

const inject = (id: string, relatedDecisionPointId?: string): ScenarioInject => ({
    id,
    phaseId: 'slide-1',
    type: 'CIVILIAN',
    title: `Inject ${id}`,
    description: 'Civilians enter the street.',
    impact: 'HIGH',
    requiresAction: true,
    relatedDecisionPointId,
});

const slide = (decisionPoints: DecisionPoint[], injects: ScenarioInject[] = []): Slide => ({
    id: 'slide-1',
    name: 'Phase 1',
    state: { ...INITIAL_STATE, decisionPoints, injects },
});

describe('learnSession', () => {
    it('returns null for a phase without decision points or injects', () => {
        expect(buildScenarioLearnSession(slide([]))).toBeNull();
    });

    it('places related injects after their decision and loose injects last', () => {
        const session = buildScenarioLearnSession(slide([decision('a'), decision('b')], [inject('loose'), inject('x', 'a')]));
        expect(session?.cards.map((card) => card.id)).toEqual(['a', 'x', 'b', 'loose']);
    });

    it('scores the exercise after the last card', () => {
        const start = buildScenarioLearnSession(slide([decision('a'), decision('b')]))!;
        const first = advanceLearnSession(start, start.cards[0], start.cards[0].options![0], 'Need positive identification');
        expect(first.status).toBe('active');
        expect(first.responses[0].rationale).toBe('Need positive identification');
        expect(first.debrief).toContain('Hold fire selected');

        const done = advanceLearnSession(first, first.cards[1], first.cards[1].options![1]);
        expect(done.status).toBe('completed');
        expect(done.rubric?.map((item) => item.score)).toEqual(['EXCELLENT', 'MISSED']);
        expect(done.finalAssessment).toBeTruthy();
    });

    it('restores valid stored sessions and rejects malformed ones', () => {
        const session = buildScenarioLearnSession(slide([decision('a')]))!;
        expect(restoreLearnSession(JSON.parse(JSON.stringify(session)))?.cards).toHaveLength(1);
        expect(restoreLearnSession({ ...session, currentCardIndex: 99 })?.currentCardIndex).toBe(1);
        expect(restoreLearnSession({ title: 'broken' })).toBeNull();
        expect(restoreLearnSession(null)).toBeNull();
    });
});
