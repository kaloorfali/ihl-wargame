import React from 'react';
import { Check, X } from 'lucide-react';
import type { PollResultsForAudience } from '../utils/pollResults';

const toPercent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** How a poll went: a bar for each answer, and what the presenter chose to show with it. */
export const PollResultBars: React.FC<{ results: PollResultsForAudience }> = ({ results }) => (
    <div className="space-y-2">
        {results.options.map((option, index) => {
            const percent = toPercent(option.votes, results.totalVotes);
            return (
                <div key={option.id} className={`rounded-xl bg-white/5 px-4 py-3 ${option.isCorrect ? 'ring-2 ring-green-500' : ''}`}>
                    <div className="flex items-center gap-3 text-sm text-gray-200">
                        <span className="text-gray-500">{String.fromCharCode(65 + index)}</span>
                        <span className="min-w-0 flex-1 break-words">{option.text}</span>
                        {option.isCorrect && <Check className="h-4 w-4 shrink-0 text-green-400" aria-label="Right answer" />}
                        <span className="shrink-0 tabular-nums">{option.votes} · {percent}%</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className={`h-full rounded-full ${option.isCorrect ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${percent}%` }} />
                    </div>
                    {results.teams && (
                        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
                            {results.teams.map((team) => (
                                <li key={team.id} className="flex items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: team.color }} />
                                    {team.name} {toPercent(team.votes[option.id] ?? 0, team.totalVotes)}%
                                </li>
                            ))}
                        </ul>
                    )}
                    {option.names && option.names.length > 0 && (
                        <p className="mt-2 break-words text-xs text-gray-400">{option.names.join(', ')}</p>
                    )}
                </div>
            );
        })}
        <p className="text-center text-xs text-gray-500">
            {results.totalVotes} {results.totalVotes === 1 ? 'vote' : 'votes'}
        </p>
    </div>
);

/** Shown to viewers when the presenter has closed a poll. */
const PollAudienceResults: React.FC<{ results: PollResultsForAudience; onClose: () => void }> = ({ results, onClose }) => (
    <div className="pointer-events-none fixed inset-0 z-[1800] flex items-center justify-center">
        <div
            role="dialog"
            aria-label="Poll results"
            className="pointer-events-auto mx-4 max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c]/95 p-4 shadow-2xl backdrop-blur-sm sm:p-6"
        >
            <div className="mb-4 flex items-start justify-between gap-3">
                <h3 className="min-w-0 break-words text-lg font-medium text-white">{results.question}</h3>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close results"
                    className="shrink-0 rounded-lg p-2 text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
            <PollResultBars results={results} />
            {results.leaderboard && results.leaderboard.length > 0 && (
                <div className="mt-4 border-t border-white/10 pt-4">
                    <h4 className="mb-2 text-sm font-medium text-gray-300">Leaderboard</h4>
                    <ol className="space-y-1">
                        {results.leaderboard.map((entry, index) => (
                            <li key={index} className="flex items-center gap-2 text-sm text-gray-200">
                                <span className="w-5 text-gray-500">{index + 1}</span>
                                {entry.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />}
                                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                                <span className="tabular-nums text-gray-400">{entry.correct} of {entry.total} right</span>
                            </li>
                        ))}
                    </ol>
                </div>
            )}
        </div>
    </div>
);

export default PollAudienceResults;
