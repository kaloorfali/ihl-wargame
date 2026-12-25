import React, { useState, useMemo } from 'react';
import { X, ChevronLeft, ChevronRight, Trophy, Check, X as XIcon, Users, BarChart3 } from 'lucide-react';
import type { Poll, PollVote, Team, QuizSessionResults, LeaderboardEntry, QuestionResult } from '../types';
import { getPollScores, isCorrectVote, type PollScore } from '../utils/pollResults';

interface PollResultsModalProps {
    isOpen: boolean;
    onClose: () => void;
    polls: Poll[];
    pollVotes: Record<string, PollVote[]>;
    teams: Team[];
}

type ViewMode = 'summary' | 'per-question';

const PollResultsModal: React.FC<PollResultsModalProps> = ({
    isOpen,
    onClose,
    polls,
    pollVotes,
    teams,
}) => {
    const [viewMode, setViewMode] = useState<ViewMode>('summary');
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

    // Calculate results
    const results: QuizSessionResults & { teamScores: PollScore[] } = useMemo(() => {
        const perQuestionResults: QuestionResult[] = polls.map(poll => {
            const votes = pollVotes[poll.id] || [];
            const correctOptionIds = poll.options.filter(o => o.isCorrect).map(o => o.id);

            const responses = votes.map(vote => {
                return {
                    viewerId: vote.viewerId,
                    viewerName: vote.viewerName,
                    teamId: vote.teamId,
                    teamColor: teams.find(t => t.id === vote.teamId)?.color,
                    selectedOptions: vote.selectedOptions,
                    isCorrect: isCorrectVote(poll, vote),
                };
            });

            return {
                pollId: poll.id,
                question: poll.question,
                options: poll.options,
                correctOptionIds,
                responses,
                totalResponses: votes.length,
                correctResponseCount: responses.filter(r => r.isCorrect).length,
            };
        });

        const scores = getPollScores(polls, pollVotes, teams);
        const leaderboard: LeaderboardEntry[] = scores.viewers.map(score => ({
            viewerId: score.id,
            viewerName: score.name,
            teamColor: score.color,
            correctCount: score.correct,
            totalAnswered: score.total,
            score: score.percent,
        }));

        return {
            totalQuestions: polls.length,
            totalParticipants: new Set(Object.values(pollVotes).flat().map(vote => vote.viewerId)).size,
            leaderboard,
            teamScores: scores.teams,
            perQuestionResults,
        };
    }, [polls, pollVotes, teams]);

    const currentQuestion = results.perQuestionResults[currentQuestionIndex];

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[2100] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6">
            <div className="flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#1a1a1c] shadow-2xl sm:h-auto sm:max-h-[90vh]">
                {/* Header */}
                <div className="p-4 border-b border-white/10">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-white">Poll Results</h2>
                            <p className="text-sm text-gray-400 mt-0.5">
                                {results.totalQuestions} questions • {results.totalParticipants} participants
                            </p>
                        </div>
                        <button
                            onClick={onClose}
                            aria-label="Close results"
                            className="text-gray-400 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* View Mode Tabs */}
                    <div className="mt-4 flex flex-col gap-2 min-[420px]:flex-row">
                        <button
                            onClick={() => setViewMode('summary')}
                            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                                viewMode === 'summary'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                        >
                            <Trophy className="w-4 h-4 inline mr-2" />
                            Summary
                        </button>
                        <button
                            onClick={() => setViewMode('per-question')}
                            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                                viewMode === 'per-question'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                        >
                            <BarChart3 className="w-4 h-4 inline mr-2" />
                            Per Question
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4">
                    {viewMode === 'summary' ? (
                        <div className="space-y-4">
                            {/* Leaderboard */}
                            <div>
                                <h3 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-3">
                                    Leaderboard
                                </h3>
                                {results.leaderboard.length === 0 ? (
                                    <div className="flex flex-col items-center py-4">
                                        <Users className="w-6 h-6 text-gray-500 mb-2" />
                                        <p className="text-gray-500 text-sm">
                                            {results.totalParticipants > 0 ? 'Only quizzes give points. See the answers under Per Question.' : 'No responses yet'}
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {results.leaderboard.map((entry, index) => (
                                            <div
                                                key={entry.viewerId}
                                                className={`flex items-center gap-3 p-3 rounded-lg ${
                                                    index === 0 ? 'bg-yellow-500/10 border border-yellow-500/30' :
                                                    index === 1 ? 'bg-gray-400/10 border border-gray-400/30' :
                                                    index === 2 ? 'bg-orange-500/10 border border-orange-500/30' :
                                                    'bg-white/5'
                                                }`}
                                            >
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                                                    index === 0 ? 'bg-yellow-500 text-black' :
                                                    index === 1 ? 'bg-gray-400 text-black' :
                                                    index === 2 ? 'bg-orange-500 text-black' :
                                                    'bg-white/10 text-gray-400'
                                                }`}>
                                                    {index + 1}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-white font-medium truncate">{entry.viewerName}</span>
                                                        {entry.teamColor && (
                                                            <div
                                                                className="w-3 h-3 rounded-full"
                                                                style={{ backgroundColor: entry.teamColor }}
                                                            />
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-gray-500">
                                                        {entry.correctCount} / {entry.totalAnswered} correct
                                                    </span>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-lg font-bold text-white">{entry.score}%</div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {results.teamScores.length > 0 && (
                                <div>
                                    <h3 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-3">Teams</h3>
                                    <ul className="space-y-2">
                                        {results.teamScores.map(team => (
                                            <li key={team.id} className="flex items-center gap-3 rounded-lg bg-white/5 p-3 text-sm text-white">
                                                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                                                <span className="min-w-0 flex-1 truncate">{team.name}</span>
                                                <span className="text-xs text-gray-500">{team.correct} / {team.total} correct</span>
                                                <span className="font-bold">{team.percent}%</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {/* Quick Stats */}
                            <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 min-[420px]:grid-cols-3">
                                <div className="bg-white/5 rounded-lg p-3 text-center">
                                    <div className="text-2xl font-bold text-white">{results.totalQuestions}</div>
                                    <div className="text-xs text-gray-500 uppercase">Questions</div>
                                </div>
                                <div className="bg-white/5 rounded-lg p-3 text-center">
                                    <div className="text-2xl font-bold text-white">{results.totalParticipants}</div>
                                    <div className="text-xs text-gray-500 uppercase">Participants</div>
                                </div>
                                <div className="bg-white/5 rounded-lg p-3 text-center">
                                    <div className="text-2xl font-bold text-white">
                                        {results.leaderboard.length > 0
                                            ? Math.round(results.leaderboard.reduce((acc, e) => acc + e.score, 0) / results.leaderboard.length)
                                            : 0}%
                                    </div>
                                    <div className="text-xs text-gray-500 uppercase">Avg Score</div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* Question Navigation */}
                            <div className="flex items-center justify-between">
                                <button
                                    onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                                    disabled={currentQuestionIndex === 0}
                                    className="p-2 bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors"
                                >
                                    <ChevronLeft className="w-5 h-5" />
                                </button>
                                <span className="text-sm text-gray-400">
                                    Question {currentQuestionIndex + 1} of {results.totalQuestions}
                                </span>
                                <button
                                    onClick={() => setCurrentQuestionIndex(prev => Math.min(results.totalQuestions - 1, prev + 1))}
                                    disabled={currentQuestionIndex >= results.totalQuestions - 1}
                                    className="p-2 bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors"
                                >
                                    <ChevronRight className="w-5 h-5" />
                                </button>
                            </div>

                            {currentQuestion && (
                                <>
                                    {/* Question */}
                                    <div className="bg-white/5 rounded-lg p-4">
                                        <h3 className="text-lg font-medium text-white mb-3">{currentQuestion.question}</h3>
                                        <div className="space-y-2">
                                            {currentQuestion.options.map((option, idx) => {
                                                const voteCount = currentQuestion.responses.filter(r =>
                                                    r.selectedOptions.includes(option.id)
                                                ).length;
                                                const percentage = currentQuestion.totalResponses > 0
                                                    ? Math.round((voteCount / currentQuestion.totalResponses) * 100)
                                                    : 0;
                                                const isCorrect = currentQuestion.correctOptionIds.includes(option.id);

                                                return (
                                                    <div
                                                        key={option.id}
                                                        className={`relative overflow-hidden rounded-lg ${
                                                            isCorrect ? 'ring-2 ring-green-500' : ''
                                                        }`}
                                                    >
                                                        <div
                                                            className={`absolute inset-0 ${
                                                                isCorrect ? 'bg-green-500/20' : 'bg-blue-500/20'
                                                            }`}
                                                            style={{ width: `${percentage}%` }}
                                                        />
                                                        <div className="relative flex flex-col gap-2 p-3 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
                                                            <div className="flex min-w-0 items-center gap-2">
                                                                <span className="text-gray-500 text-sm font-mono">
                                                                    {String.fromCharCode(65 + idx)}.
                                                                </span>
                                                                <span className="min-w-0 break-words text-white">{option.text}</span>
                                                                {isCorrect && (
                                                                    <Check className="w-4 h-4 text-green-400" />
                                                                )}
                                                            </div>
                                                            <div className="flex shrink-0 items-center gap-2">
                                                                <span className="text-sm text-gray-400">{voteCount} votes</span>
                                                                <span className="text-sm font-medium text-white">{percentage}%</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Responses */}
                                    <div>
                                        <h4 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-2">
                                            <Users className="w-4 h-4" />
                                            Responses ({currentQuestion.totalResponses})
                                        </h4>
                                        <div className="max-h-[200px] overflow-y-auto space-y-1">
                                            {currentQuestion.responses.length === 0 ? (
                                                <p className="text-gray-500 text-sm text-center py-2">No responses</p>
                                            ) : (
                                                currentQuestion.responses.map((response, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="flex flex-col gap-2 rounded-lg bg-white/5 p-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between"
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            {response.teamColor && (
                                                                <div
                                                                    className="w-2 h-2 rounded-full"
                                                                    style={{ backgroundColor: response.teamColor }}
                                                                />
                                                            )}
                                                            <span className="text-sm text-white">{response.viewerName}</span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs text-gray-500">
                                                                {response.selectedOptions.map(id => {
                                                                    const opt = currentQuestion.options.find(o => o.id === id);
                                                                    return opt ? String.fromCharCode(65 + currentQuestion.options.indexOf(opt)) : '?';
                                                                }).join(', ')}
                                                            </span>
                                                            {currentQuestion.correctOptionIds.length > 0 && (
                                                                response.isCorrect ? (
                                                                    <Check className="w-4 h-4 text-green-400" />
                                                                ) : (
                                                                    <XIcon className="w-4 h-4 text-red-400" />
                                                                )
                                                            )}
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-white/10">
                    <button
                        onClick={onClose}
                        className="w-full py-2.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg text-sm font-medium transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PollResultsModal;
