import React, { useState } from 'react';
import { Plus, Play, Pause, Trash2, Edit2, ChevronLeft, ChevronRight, BarChart3, Users } from 'lucide-react';
import type { Poll, PollVote } from '../types';
import PollCreator from './PollCreator';
import { safeConfirm } from '../utils/browserGuards';

interface PollManagerProps {
    polls: Poll[];
    activePollId: string | null;
    pollVotes: Record<string, PollVote[]>;
    teamsEnabled: boolean;
    onAddPoll: (poll: Poll) => void;
    onUpdatePoll: (poll: Poll) => void;
    onDeletePoll: (pollId: string) => void;
    onActivatePoll: (pollId: string | null) => void;
    onViewResults: () => void;
}

const PollManager: React.FC<PollManagerProps> = ({
    polls,
    activePollId,
    pollVotes,
    teamsEnabled,
    onAddPoll,
    onUpdatePoll,
    onDeletePoll,
    onActivatePoll,
    onViewResults,
}) => {
    const [showPollCreator, setShowPollCreator] = useState(false);
    const [editingPoll, setEditingPoll] = useState<Poll | undefined>(undefined);

    // Find current poll index for navigation
    const currentPollIndex = activePollId
        ? polls.findIndex(p => p.id === activePollId)
        : -1;

    const handleCreatePoll = (poll: Poll) => {
        if (editingPoll) {
            onUpdatePoll(poll);
        } else {
            onAddPoll(poll);
        }
        setEditingPoll(undefined);
    };

    const handleEditPoll = (poll: Poll) => {
        setEditingPoll(poll);
        setShowPollCreator(true);
    };

    const handleDeletePoll = (pollId: string) => {
        if (safeConfirm('Are you sure you want to delete this poll?')) {
            onDeletePoll(pollId);
        }
    };

    // Track if an active poll exists (currentPollIndex is -1 when no poll is active)
    const activePollExists = currentPollIndex !== -1;

    const handleNavigatePrev = () => {
        // If no poll is active, activate the last poll
        if (!activePollExists && polls.length > 0) {
            onActivatePoll(polls[polls.length - 1].id);
            return;
        }
        // Navigate to previous poll if available
        if (currentPollIndex > 0) {
            onActivatePoll(polls[currentPollIndex - 1].id);
        }
    };

    const handleNavigateNext = () => {
        // If no poll is active, activate the first poll
        if (!activePollExists && polls.length > 0) {
            onActivatePoll(polls[0].id);
            return;
        }
        // Navigate to next poll if available
        if (currentPollIndex < polls.length - 1) {
            onActivatePoll(polls[currentPollIndex + 1].id);
        }
    };

    const getVoteCount = (pollId: string) => {
        return pollVotes[pollId]?.length || 0;
    };

    const getStatusBadge = (poll: Poll) => {
        switch (poll.status) {
            case 'active':
                return (
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-green-500/20 text-green-400 rounded-full">
                        Active
                    </span>
                );
            case 'closed':
                return (
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-gray-500/20 text-gray-400 rounded-full">
                        Closed
                    </span>
                );
            default:
                return (
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-blue-500/20 text-blue-400 rounded-full">
                        Draft
                    </span>
                );
        }
    };

    return (
        <div className="space-y-4">
            {/* Header with Add button */}
            <div className="flex items-center justify-between">
                <p className="text-xs text-gray-500">
                    {polls.length} poll{polls.length !== 1 ? 's' : ''} created
                </p>
                <button
                    onClick={() => {
                        setEditingPoll(undefined);
                        setShowPollCreator(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
                >
                    <Plus className="w-4 h-4" />
                    Add Poll
                </button>
            </div>

            {/* Poll List */}
            {polls.length === 0 ? (
                <div className="text-center py-8">
                    <BarChart3 className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                    <p className="text-gray-400 text-sm">No polls yet</p>
                    <p className="text-gray-500 text-xs mt-1">Create a poll to engage your audience</p>
                </div>
            ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto">
                    {polls.map((poll, index) => (
                        <div
                            key={poll.id}
                            className={`p-3 rounded-lg border transition-colors ${
                                poll.id === activePollId
                                    ? 'bg-green-500/10 border-green-500/30'
                                    : 'bg-white/5 border-white/10 hover:bg-white/10'
                            }`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-xs text-gray-500 font-mono">#{index + 1}</span>
                                        {getStatusBadge(poll)}
                                        {poll.type === 'quiz' && (
                                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-purple-500/20 text-purple-400 rounded-full">
                                                Quiz
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-sm text-white font-medium truncate" title={poll.question}>{poll.question}</p>
                                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                                        <span>{poll.options.length} options</span>
                                        <span className="flex items-center gap-1">
                                            <Users className="w-3 h-3" />
                                            {getVoteCount(poll.id)} votes
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1">
                                    {poll.id === activePollId ? (
                                        <button
                                            onClick={() => onActivatePoll(null)}
                                            className="p-1.5 bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 rounded-lg transition-colors"
                                            title={poll.showResults === 'never' ? 'Close poll' : 'Close poll and show results'}
                                        >
                                            <Pause className="w-4 h-4" />
                                        </button>
                                    ) : (
                                        <button
                                            onClick={() => onActivatePoll(poll.id)}
                                            className="p-1.5 bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded-lg transition-colors"
                                            title="Activate poll"
                                        >
                                            <Play className="w-4 h-4" />
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleEditPoll(poll)}
                                        className="p-1.5 bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                                        title="Edit poll"
                                    >
                                        <Edit2 className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => handleDeletePoll(poll.id)}
                                        className="p-1.5 bg-white/5 text-gray-400 hover:bg-red-500/20 hover:text-red-400 rounded-lg transition-colors"
                                        title="Delete poll"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Navigation Controls */}
            {polls.length > 0 && (
                <div className="flex items-center justify-between pt-3 border-t border-white/10">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleNavigatePrev}
                            disabled={polls.length === 0 || (activePollExists && currentPollIndex === 0)}
                            className="p-2 bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors"
                            title="Previous poll"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-xs text-gray-500 min-w-[60px] text-center">
                            {activePollExists ? `${currentPollIndex + 1} / ${polls.length}` : `0 / ${polls.length}`}
                        </span>
                        <button
                            onClick={handleNavigateNext}
                            disabled={polls.length === 0 || (activePollExists && currentPollIndex === polls.length - 1)}
                            className="p-2 bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors"
                            title="Next poll"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                    <button
                        onClick={onViewResults}
                        disabled={polls.length === 0}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:bg-purple-600/50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
                    >
                        <BarChart3 className="w-4 h-4" />
                        View Results
                    </button>
                </div>
            )}

            {/* Poll Creator Modal */}
            <PollCreator
                isOpen={showPollCreator}
                onClose={() => {
                    setShowPollCreator(false);
                    setEditingPoll(undefined);
                }}
                onCreatePoll={handleCreatePoll}
                teamsEnabled={teamsEnabled}
                editingPoll={editingPoll}
            />
        </div>
    );
};

export default PollManager;
