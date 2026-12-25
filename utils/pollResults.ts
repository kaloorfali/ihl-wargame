import type { Poll, PollVote, Team } from '../types';

/** How long after closing a vote still counts. It may have been on its way. */
export const LATE_VOTE_MS = 3_000;
const MAX_NAMES = 200;
const MAX_LEADERBOARD_ENTRIES = 10;

export interface PollScore {
    id: string;
    name: string;
    color?: string;
    correct: number;
    /** Questions asked, whether or not they were answered. For a team, times its members who took part. */
    total: number;
    percent: number;
}

/** The results of one poll as viewers get them. */
export interface PollResultsForAudience {
    pollId: string;
    question: string;
    isFinal: boolean;
    totalVotes: number;
    options: { id: string; text: string; votes: number; isCorrect?: boolean; names?: string[] }[];
    teams?: { id: string; name: string; color: string; totalVotes: number; votes: Record<string, number> }[];
    leaderboard?: { name: string; color?: string; correct: number; total: number }[];
}

const getCorrectIds = (poll: Poll): string[] => (
    poll.type === 'quiz' ? poll.options.filter((option) => option.isCorrect).map((option) => option.id) : []
);

export function isCorrectVote(poll: Poll, vote: PollVote): boolean {
    const correctIds = getCorrectIds(poll);
    return correctIds.length > 0
        && correctIds.length === new Set(vote.selectedOptions).size
        && correctIds.every((id) => vote.selectedOptions.includes(id));
}

/** Whether the host should count a vote. Viewers can send anything. */
export function isValidVote(poll: Poll | undefined, vote: PollVote, now: number = Date.now()): boolean {
    if (!poll) return false;
    const isOpen = poll.status === 'active' || (poll.status === 'closed' && now - (poll.closedAt ?? 0) <= LATE_VOTE_MS);
    const known = new Set(poll.options.map((option) => option.id));
    return isOpen
        && vote.selectedOptions.length > 0
        && (poll.allowMultiple || vote.selectedOptions.length === 1)
        && vote.selectedOptions.every((id) => known.has(id));
}

const byScore = (a: PollScore, b: PollScore) => b.percent - a.percent || b.correct - a.correct || a.name.localeCompare(b.name);
const toPercent = (correct: number, total: number) => (total > 0 ? Math.round((correct / total) * 100) : 0);

/** Scores over every quiz question that has been asked. Polls have no right answer and don't count. */
export function getPollScores(
    polls: Poll[],
    pollVotes: Record<string, PollVote[]>,
    teams: Team[]
): { viewers: PollScore[]; teams: PollScore[] } {
    const questions = polls.filter((poll) => poll.status !== 'draft' && getCorrectIds(poll).length > 0);
    const viewers = new Map<string, PollScore & { teamId?: string }>();
    for (const poll of questions) {
        for (const vote of pollVotes[poll.id] ?? []) {
            const entry = viewers.get(vote.viewerId)
                ?? { id: vote.viewerId, name: vote.viewerName, correct: 0, total: questions.length, percent: 0 };
            entry.name = vote.viewerName;
            entry.teamId = vote.teamId;
            if (isCorrectVote(poll, vote)) entry.correct += 1;
            viewers.set(vote.viewerId, entry);
        }
    }
    const scored = [...viewers.values()].map(({ teamId, ...entry }) => ({
        teamId,
        score: {
            ...entry,
            color: teams.find((team) => team.id === teamId)?.color,
            percent: toPercent(entry.correct, entry.total),
        },
    }));

    return {
        viewers: scored.map(({ score }) => score).sort(byScore),
        teams: teams.flatMap((team) => {
            const members = scored.filter(({ teamId }) => teamId === team.id);
            if (members.length === 0) return [];
            const correct = members.reduce((sum, { score }) => sum + score.correct, 0);
            const total = members.length * questions.length;
            return [{ id: team.id, name: team.name, color: team.color, correct, total, percent: toPercent(correct, total) }];
        }).sort(byScore),
    };
}

/** What viewers may see of a poll right now, by the choices of the presenter. Null when that is nothing. */
export function getResultsForAudience(
    poll: Poll,
    polls: Poll[],
    pollVotes: Record<string, PollVote[]>,
    teams: Team[]
): PollResultsForAudience | null {
    const isFinal = poll.status === 'closed';
    if (poll.showResults === 'never' || (!isFinal && poll.showResults !== 'immediate')) return null;

    const votes = pollVotes[poll.id] ?? [];
    const isNamed = poll.resultsMode === 'individuals' && poll.individualDisplay === 'named';
    const countFor = (optionId: string, from: PollVote[]) => from.filter((vote) => vote.selectedOptions.includes(optionId)).length;
    const results: PollResultsForAudience = {
        pollId: poll.id,
        question: poll.question,
        isFinal,
        totalVotes: votes.length,
        options: poll.options.map(({ id, text, isCorrect }) => ({
            id,
            text,
            votes: countFor(id, votes),
            // The right answer must not be given away while others can still vote.
            ...(isFinal && poll.type === 'quiz' && isCorrect ? { isCorrect: true } : {}),
            ...(isNamed ? {
                names: votes.filter((vote) => vote.selectedOptions.includes(id)).slice(0, MAX_NAMES).map((vote) => vote.viewerName),
            } : {}),
        })),
    };

    if (poll.resultsMode === 'teams' && teams.length > 0) {
        results.teams = teams.map(({ id, name, color }) => {
            const teamVotes = votes.filter((vote) => vote.teamId === id);
            return {
                id,
                name,
                color,
                totalVotes: teamVotes.length,
                votes: Object.fromEntries(poll.options.map((option) => [option.id, countFor(option.id, teamVotes)])),
            };
        });
    }
    if (isFinal && getCorrectIds(poll).length > 0 && (isNamed || results.teams)) {
        const scores = getPollScores(polls.filter((item) => item.status === 'closed'), pollVotes, teams);
        results.leaderboard = (isNamed ? scores.viewers : scores.teams)
            .slice(0, MAX_LEADERBOARD_ENTRIES)
            .map(({ name, color, correct, total }) => ({ name, color, correct, total }));
    }
    return results;
}
