import React, { useCallback, useState, useEffect } from 'react';
import { Clock, Send, Check, X } from 'lucide-react';
import type { Poll, PollVote } from '../types';
import type { PollResultsForAudience } from '../utils/pollResults';
import { PollResultBars } from './PollAudienceResults';

interface PollVoterProps {
    poll: Poll;
    viewerId: string;
    viewerName: string;
    teamId?: string;
    teamColor?: string;
    /** Resolves to false when the vote did not get through. */
    onVote: (vote: PollVote) => void | Promise<boolean>;
    hasVoted?: boolean;
    /** The results so far, if the presenter shows them while the poll is open. */
    results?: PollResultsForAudience | null;
    onClose?: () => void;
}

const PollVoter: React.FC<PollVoterProps> = ({
    poll,
    viewerId,
    viewerName,
    teamId,
    teamColor,
    onVote,
    hasVoted = false,
    results,
    onClose,
}) => {
    const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
    const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
    const [submitted, setSubmitted] = useState(hasVoted);

    // Reset local vote state when poll changes or server-side vote state changes.
    useEffect(() => {
        setSelectedOptions([]);
        setSubmitted(hasVoted);
        setTimeRemaining(null);
    }, [poll.id, poll.startedAt, hasVoted]);

    const handleSubmit = useCallback(() => {
        if (selectedOptions.length === 0 || submitted) return;

        const vote: PollVote = {
            id: `vote-${Date.now()}`,
            pollId: poll.id,
            viewerId,
            viewerName,
            teamId,
            selectedOptions,
            timestamp: Date.now(),
        };

        setSubmitted(true);
        void Promise.resolve(onVote(vote)).then((arrived) => {
            const isTimeUp = Boolean(poll.timeLimitSeconds && poll.startedAt
                && Date.now() >= poll.startedAt + poll.timeLimitSeconds * 1000);
            if (arrived === false && !isTimeUp) setSubmitted(false);
        });
    }, [onVote, poll.id, poll.startedAt, poll.timeLimitSeconds, selectedOptions, submitted, teamId, viewerId, viewerName]);

    // Timer countdown
    useEffect(() => {
        if (!poll.timeLimitSeconds || !poll.startedAt) return;

        const updateTimer = () => {
            const elapsed = Math.floor((Date.now() - poll.startedAt!) / 1000);
            const remaining = poll.timeLimitSeconds! - elapsed;

            if (remaining <= 0) {
                setTimeRemaining(0);
                // Auto-submit if time runs out and user has selections
                if (selectedOptions.length > 0 && !submitted) {
                    handleSubmit();
                }
            } else {
                setTimeRemaining(remaining);
            }
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);

        return () => clearInterval(interval);
    }, [poll.timeLimitSeconds, poll.startedAt, selectedOptions, submitted, handleSubmit]);

    const handleOptionClick = (optionId: string) => {
        if (submitted || (timeRemaining !== null && timeRemaining <= 0)) return;

        if (poll.allowMultiple) {
            setSelectedOptions(prev =>
                prev.includes(optionId)
                    ? prev.filter(id => id !== optionId)
                    : [...prev, optionId]
            );
        } else {
            setSelectedOptions([optionId]);
        }
    };

    const formatTime = (seconds: number): string => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return mins > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : `${secs}s`;
    };

    if (poll.status !== 'active') return null;

    return (
        <div className="fixed inset-0 z-[1800] flex items-center justify-center pointer-events-none">
            <div className="bg-[#1a1a1c]/95 border border-white/10 rounded-2xl p-4 sm:p-6 max-w-md w-full mx-4 max-h-[calc(100dvh-1.5rem)] overflow-y-auto shadow-2xl backdrop-blur-sm pointer-events-auto">
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                        {timeRemaining !== null && (
                            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${
                                timeRemaining <= 10
                                    ? 'bg-red-500/20 text-red-400 animate-pulse'
                                    : 'bg-blue-500/20 text-blue-400'
                            }`}>
                                <Clock className="w-4 h-4" />
                                {formatTime(timeRemaining)}
                            </div>
                        )}
                        {teamColor && (
                            <div className="flex items-center gap-2 text-sm text-gray-400">
                                <div
                                    className="w-3 h-3 rounded-full"
                                    style={{ backgroundColor: teamColor }}
                                />
                                Team
                            </div>
                        )}
                    </div>
                    {onClose && (
                        <button
                            onClick={onClose}
                            className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                            title="Minimize poll"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    )}
                </div>

                {/* Question */}
                <h3 className="text-lg font-medium text-white mb-4">
                    {poll.question}
                </h3>

                {/* Options */}
                {submitted && results ? <PollResultBars results={results} /> : <div className="space-y-2 mb-6">
                    {poll.options.map((option, index) => (
                        <button
                            key={option.id}
                            onClick={() => handleOptionClick(option.id)}
                            disabled={submitted || (timeRemaining !== null && timeRemaining <= 0)}
                            className={`w-full text-left px-4 py-3 rounded-xl transition-all flex items-center gap-3 ${
                                selectedOptions.includes(option.id)
                                    ? 'bg-blue-600 text-white border-2 border-blue-400'
                                    : 'bg-white/5 text-gray-300 border-2 border-transparent hover:bg-white/10'
                            } ${(submitted || (timeRemaining !== null && timeRemaining <= 0)) ? 'opacity-60 cursor-not-allowed' : ''}`}
                        >
                            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                                selectedOptions.includes(option.id)
                                    ? 'bg-white text-blue-600'
                                    : 'bg-white/10 text-gray-400'
                            }`}>
                                {String.fromCharCode(65 + index)}
                            </span>
                            <span className="flex-1">{option.text}</span>
                            {selectedOptions.includes(option.id) && (
                                <Check className="w-5 h-5" />
                            )}
                        </button>
                    ))}
                </div>}

                {/* Submit button */}
                {submitted ? (
                    <div className="flex items-center justify-center gap-2 text-green-400 py-3">
                        <Check className="w-5 h-5" />
                        <span className="font-medium">Vote Submitted</span>
                    </div>
                ) : (
                    <button
                        onClick={handleSubmit}
                        disabled={selectedOptions.length === 0 || (timeRemaining !== null && timeRemaining <= 0)}
                        className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-medium rounded-xl transition-colors"
                    >
                        <Send className="w-4 h-4" />
                        Submit Vote
                    </button>
                )}

                {poll.allowMultiple && !submitted && (
                    <p className="text-xs text-gray-500 text-center mt-3">
                        You can select multiple options
                    </p>
                )}
            </div>
        </div>
    );
};

export default PollVoter;
