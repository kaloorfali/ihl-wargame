import { describe, expect, it } from 'vitest';
import type { Poll, PollVote, Team } from '../types';
import { getPollScores, getResultsForAudience, isValidVote } from './pollResults';

const makePoll = (change: Partial<Poll> = {}): Poll => ({
    id: 'q1',
    question: 'May it be attacked?',
    type: 'quiz',
    options: [{ id: 'a', text: 'Yes' }, { id: 'b', text: 'No', isCorrect: true }, { id: 'c', text: 'Maybe' }],
    allowMultiple: false,
    showResults: 'after_close',
    resultsMode: 'individuals',
    individualDisplay: 'anonymous',
    status: 'closed',
    createdAt: 0,
    closedAt: 1_000,
    ...change,
});
const vote = (pollId: string, viewerName: string, selectedOptions: string[], teamId?: string): PollVote => ({
    id: `${pollId}-${viewerName}`, pollId, viewerId: viewerName, viewerName, selectedOptions, teamId, timestamp: 0,
});
const teams = [
    { id: 't1', name: 'Alpha', color: '#ff0000', members: [] },
    { id: 't2', name: 'Bravo', color: '#0000ff', members: [] },
] as Team[];

describe('quiz scores', () => {
    it('leave out polls, which have no right answer', () => {
        const polls = [makePoll(), makePoll({ id: 'p', type: 'poll' })];
        const { viewers } = getPollScores(polls, { q1: [vote('q1', 'Ann', ['b'])], p: [vote('p', 'Ann', ['a'])] }, []);
        expect(viewers).toEqual([expect.objectContaining({ name: 'Ann', correct: 1, total: 1, percent: 100 })]);
    });

    it('count questions somebody did not answer', () => {
        const polls = [makePoll(), makePoll({ id: 'q2' })];
        const { viewers } = getPollScores(polls, {
            q1: [vote('q1', 'Ann', ['b']), vote('q1', 'Bo', ['b'])],
            q2: [vote('q2', 'Bo', ['b'])],
        }, []);
        expect(viewers.map(({ name, percent }) => [name, percent])).toEqual([['Bo', 100], ['Ann', 50]]);
    });

    it('need every right answer and no wrong one', () => {
        const poll = makePoll({
            allowMultiple: true,
            options: [{ id: 'a', text: 'A', isCorrect: true }, { id: 'b', text: 'B', isCorrect: true }, { id: 'c', text: 'C' }],
        });
        const { viewers } = getPollScores([poll], {
            q1: [vote('q1', 'All', ['a', 'b']), vote('q1', 'Half', ['a']), vote('q1', 'Extra', ['a', 'b', 'c'])],
        }, []);
        expect(viewers.filter(({ correct }) => correct === 1).map(({ name }) => name)).toEqual(['All']);
    });

    it('compare teams of different size', () => {
        const { teams: scores } = getPollScores([makePoll()], {
            q1: [vote('q1', 'Ann', ['b'], 't1'), vote('q1', 'Bo', ['b'], 't2'), vote('q1', 'Cy', ['a'], 't2')],
        }, teams);
        expect(scores.map(({ name, percent }) => [name, percent])).toEqual([['Alpha', 100], ['Bravo', 50]]);
    });
});

describe('results for viewers', () => {
    const votes = { q1: [vote('q1', 'Ann', ['b'], 't1'), vote('q1', 'Bo', ['a'], 't2')] };

    it('follow the choice of when to show them', () => {
        const get = (change: Partial<Poll>) => getResultsForAudience(makePoll(change), [makePoll(change)], votes, teams);
        expect(get({ showResults: 'never' })).toBeNull();
        expect(get({ status: 'active' })).toBeNull();
        expect(get({ status: 'active', showResults: 'immediate' })).toMatchObject({ isFinal: false, totalVotes: 2 });
        expect(get({})).toMatchObject({ isFinal: true, totalVotes: 2 });
    });

    it('do not give the right answer away while the poll is open', () => {
        const poll = makePoll({ status: 'active', showResults: 'immediate', individualDisplay: 'named' });
        const results = getResultsForAudience(poll, [poll], votes, teams);
        expect(JSON.stringify(results)).not.toContain('isCorrect');
        expect(results).not.toHaveProperty('leaderboard');
    });

    it('have names only when the presenter chose that', () => {
        expect(JSON.stringify(getResultsForAudience(makePoll(), [makePoll()], votes, teams))).not.toContain('Ann');
        const named = makePoll({ individualDisplay: 'named' });
        const results = getResultsForAudience(named, [named], votes, teams)!;
        expect(results.options.map(({ names }) => names)).toEqual([['Bo'], ['Ann'], []]);
        expect(results.leaderboard?.map(({ name }) => name)).toEqual(['Ann', 'Bo']);
    });

    it('are split by team', () => {
        const poll = makePoll({ resultsMode: 'teams' });
        const results = getResultsForAudience(poll, [poll], votes, teams)!;
        expect(results.teams?.map(({ name, votes: counts }) => [name, counts])).toEqual([
            ['Alpha', { a: 0, b: 1, c: 0 }],
            ['Bravo', { a: 1, b: 0, c: 0 }],
        ]);
        expect(JSON.stringify(results)).not.toContain('Ann');
    });
});

describe('votes the host counts', () => {
    it('are for an open poll and its own options', () => {
        const open = makePoll({ status: 'active' });
        expect(isValidVote(open, vote('q1', 'Ann', ['b']))).toBe(true);
        expect(isValidVote(open, vote('q1', 'Ann', ['x']))).toBe(false);
        expect(isValidVote(open, vote('q1', 'Ann', ['a', 'b']))).toBe(false);
        expect(isValidVote(undefined, vote('q1', 'Ann', ['b']))).toBe(false);
        expect(isValidVote(makePoll(), vote('q1', 'Ann', ['b']), 2_000)).toBe(true);
        expect(isValidVote(makePoll(), vote('q1', 'Ann', ['b']), 9_000)).toBe(false);
    });
});
