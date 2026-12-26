/**
 * Guided-exercise logic for the Learn panel.
 *
 * Sessions are built from the decision points and injects stored in a phase,
 * so exercises work without any AI service. Agents connected over MCP can add
 * the decision points; learners work through them here.
 */
import type {
    DecisionPoint,
    LearnCard,
    LearnCardOption,
    LearnRubricCriterion,
    LearnRubricScore,
    LearnSessionState,
    LegalAssessment,
    ScenarioInject,
    Slide,
} from '../../types';

const LEARN_SESSION_SCHEMA_VERSION = 1;
const LEARN_RUBRIC_SCORES: LearnRubricScore[] = ['EXCELLENT', 'GOOD', 'DEVELOPING', 'MISSED'];

const LEGAL_FOCUS_TERMS = [
    'Distinction',
    'Proportionality',
    'Precautions',
    'Military Necessity',
    'Humanity',
] as const;

const extractLegalFocus = (text?: string): string[] => {
    const source = text?.toLowerCase() ?? '';
    const matches = LEGAL_FOCUS_TERMS.filter(term => source.includes(term.toLowerCase()));
    return matches.length > 0 ? [...matches] : ['Distinction', 'Precautions'];
};

const toLearnCardFromDecision = (decision: DecisionPoint): LearnCard => ({
    id: decision.id,
    kind: 'decision',
    source: 'scenario',
    title: decision.title,
    description: decision.description,
    phaseId: decision.phaseId,
    legalFocus: extractLegalFocus(decision.legalImplications),
    legalImplications: decision.legalImplications,
    timeConstraint: decision.timeConstraint,
    options: decision.options.map(option => ({
        id: option.id,
        label: option.label,
        description: option.description,
        legalAssessment: option.legalAssessment,
        consequences: option.consequences,
    })),
});

const toLearnCardFromInject = (inject: ScenarioInject): LearnCard => ({
    id: inject.id,
    kind: 'inject',
    source: 'scenario',
    title: inject.title,
    description: inject.description,
    phaseId: inject.phaseId,
    legalFocus: ['Adaptation', 'Precautions'],
    impact: inject.impact,
    requiresAction: inject.requiresAction,
});

export const buildScenarioLearnSession = (slide: Slide): LearnSessionState | null => {
    const decisionPoints = slide.state.decisionPoints || [];
    const injects = slide.state.injects || [];
    if (decisionPoints.length === 0 && injects.length === 0) return null;

    const usedInjectIds = new Set<string>();
    const cards: LearnCard[] = [];

    decisionPoints.forEach((decision) => {
        cards.push(toLearnCardFromDecision(decision));
        injects
            .filter(inject => inject.relatedDecisionPointId === decision.id)
            .forEach((inject) => {
                cards.push(toLearnCardFromInject(inject));
                usedInjectIds.add(inject.id);
            });
    });

    injects
        .filter(inject => !usedInjectIds.has(inject.id))
        .forEach(inject => cards.push(toLearnCardFromInject(inject)));

    const objectives = Array.from(new Set(cards.flatMap(card => card.legalFocus))).slice(0, 4);
    const slideLabel = slide.name || 'Current Phase';

    return {
        schemaVersion: 1,
        status: 'active',
        title: slideLabel,
        // The situation is what the questions are about, so it stands above them.
        summary: slide.state.operationalNotes?.trim() || 'Read each question and choose what you would do. The reasons follow after your answer.',
        objectives: objectives.length > 0 ? objectives : ['Distinction', 'Proportionality', 'Precautions'],
        currentCardIndex: 0,
        cards,
        responses: [],
    };
};

const formatAssessment = (assessment: LegalAssessment): string => assessment.replace(/_/g, ' ').toLowerCase();

/** Null means that the choice is not scored: the law or the facts are open, or the author gave no assessment. */
const legalAssessmentToRubricScore = (assessment?: LegalAssessment): LearnRubricScore | null => {
    switch (assessment) {
        case 'LAWFUL':
            return 'EXCELLENT';
        case 'LIKELY_LAWFUL':
            return 'GOOD';
        case 'LIKELY_UNLAWFUL':
        case 'UNLAWFUL':
            return 'MISSED';
        default:
            return null;
    }
};

const buildLearnDebrief = (card: LearnCard, option?: LearnCardOption): string => {
    if (card.kind === 'inject') {
        return `Inject acknowledged: ${card.description}${card.requiresAction ? ' Treat this as a change in the factual picture before making your next decision.' : ''}`;
    }

    if (!option) {
        return `Decision recorded for ${card.title}.`;
    }

    const legalLine = option.legalAssessment ? ` Scenario author's assessment: ${formatAssessment(option.legalAssessment)}.` : '';
    const consequenceLine = option.consequences ? ` Consequence: ${option.consequences}` : '';
    const implicationLine = card.legalImplications ? ` Legal focus: ${card.legalImplications}` : '';
    return `${option.label} selected.${legalLine}${consequenceLine}${implicationLine}`.trim();
};

const buildLearnRubric = (session: LearnSessionState): { rubric: LearnRubricCriterion[]; finalAssessment: string } => {
    // Events are only acknowledged, so they are not scored.
    const decisions = session.cards.filter(card => card.kind === 'decision');
    const rubric = decisions.flatMap((card): LearnRubricCriterion[] => {
        const response = session.responses.find(item => item.cardId === card.id);
        const option = card.options?.find(item => item.id === response?.optionId);
        const score = legalAssessmentToRubricScore(option?.legalAssessment);
        if (!score) return [];

        return [{
            id: card.id,
            objective: card.title,
            score,
            feedback: option?.consequences || card.legalImplications || 'Decision recorded.',
        }];
    });

    const unscored = decisions.length - rubric.length;
    const unscoredLine = unscored > 0
        ? ` ${unscored === 1 ? 'One decision was' : `${unscored} decisions were`} not scored, because the author marked the choice as uncertain or gave no assessment. Discuss which facts or legal views would settle it.`
        : '';

    if (rubric.length === 0) {
        return {
            rubric,
            finalAssessment: `Exercise completed. Nothing was scored.${unscoredLine}`,
        };
    }

    const scoreWeight: Record<LearnRubricScore, number> = {
        EXCELLENT: 4,
        GOOD: 3,
        DEVELOPING: 2,
        MISSED: 1,
    };
    const average = rubric.reduce((sum, item) => sum + scoreWeight[item.score], 0) / rubric.length;
    const summary = average >= 3
        ? 'Your choices were mostly ones that the scenario author assessed as lawful or likely lawful.'
        : average >= 2
            ? 'Your choices were mixed: the scenario author assessed some of them as unlawful or likely unlawful.'
            : 'The scenario author assessed most of your choices as unlawful or likely unlawful. Go back to target verification, expected civilian harm and feasible precautions.';

    return { rubric, finalAssessment: `${summary}${unscoredLine}` };
};

export const isValidLearnSession = (obj: unknown): obj is LearnSessionState => {
    if (!obj || typeof obj !== 'object') return false;

    const session = obj as Record<string, unknown>;
    if (typeof session.title !== 'string' || typeof session.summary !== 'string') return false;
    if (!Array.isArray(session.objectives) || !Array.isArray(session.cards) || !Array.isArray(session.responses)) return false;
    if (typeof session.currentCardIndex !== 'number') return false;
    if (!['idle', 'active', 'completed'].includes(String(session.status ?? ''))) return false;

    const cards = session.cards as Array<Record<string, unknown>>;
    if (!cards.every(card => (
        typeof card.id === 'string'
        && (card.kind === 'decision' || card.kind === 'inject')
        && (card.source === 'scenario' || card.source === 'ai')
        && typeof card.title === 'string'
        && typeof card.description === 'string'
        && Array.isArray(card.legalFocus)
    ))) {
        return false;
    }

    if (session.rubric !== undefined) {
        if (!Array.isArray(session.rubric)) return false;
        const rubric = session.rubric as Array<Record<string, unknown>>;
        if (!rubric.every(item => (
            typeof item.id === 'string'
            && typeof item.objective === 'string'
            && typeof item.feedback === 'string'
            && LEARN_RUBRIC_SCORES.includes(item.score as LearnRubricScore)
        ))) {
            return false;
        }
    }

    return true;
};

const normalizeLearnSession = (session: LearnSessionState): LearnSessionState => {
    const cards = session.cards.map(card => ({
        ...card,
        legalFocus: card.legalFocus
            .filter((item): item is string => typeof item === 'string')
            .map(item => item.trim())
            .filter(Boolean)
            .slice(0, 6),
    }));
    const maxCardIndex = cards.length;

    return {
        ...session,
        schemaVersion: LEARN_SESSION_SCHEMA_VERSION,
        status: session.status || 'active',
        objectives: session.objectives
            .filter((item): item is string => typeof item === 'string')
            .map(item => item.trim())
            .filter(Boolean)
            .slice(0, 8),
        cards,
        currentCardIndex: Math.min(maxCardIndex, Math.max(0, Math.floor(session.currentCardIndex))),
        responses: session.responses.filter(response => cards.some(card => card.id === response.cardId)),
    };
};

/** Validates a stored session; returns null for anything malformed. */
export const restoreLearnSession = (value: unknown): LearnSessionState | null =>
    isValidLearnSession(value) ? normalizeLearnSession(value) : null;

/** Records the answer to a card and moves on, scoring the session after the last card. */
export const advanceLearnSession = (
    session: LearnSessionState,
    card: LearnCard,
    option?: LearnCardOption,
    rationale?: string,
): LearnSessionState => {
    const nextIndex = Math.min(session.currentCardIndex + 1, session.cards.length);
    const next: LearnSessionState = {
        ...session,
        responses: [
            ...session.responses.filter((response) => response.cardId !== card.id),
            { cardId: card.id, optionId: option?.id, rationale: rationale || undefined, submittedAt: Date.now() },
        ],
        currentCardIndex: nextIndex,
        status: nextIndex >= session.cards.length ? 'completed' : 'active',
        debrief: buildLearnDebrief(card, option),
    };
    return next.status === 'completed' ? { ...next, ...buildLearnRubric(next) } : next;
};
