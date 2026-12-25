import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Check, Clock, Users } from 'lucide-react';
import type { Poll, PollOption, PollType, ShowResultsMode, ResultsMode, IndividualDisplayMode } from '../types';

interface PollCreatorProps {
    isOpen: boolean;
    onClose: () => void;
    onCreatePoll: (poll: Poll) => void;
    teamsEnabled: boolean;
    editingPoll?: Poll; // Optional poll to edit
}

const PollCreator: React.FC<PollCreatorProps> = ({
    isOpen,
    onClose,
    onCreatePoll,
    teamsEnabled,
    editingPoll,
}) => {
    const [question, setQuestion] = useState('');
    const [pollType, setPollType] = useState<PollType>('poll');
    const [options, setOptions] = useState<PollOption[]>([
        { id: '1', text: '', isCorrect: false },
        { id: '2', text: '', isCorrect: false },
    ]);
    const [allowMultiple, setAllowMultiple] = useState(false);
    const [showResults, setShowResults] = useState<ShowResultsMode>('after_close');
    const [resultsMode, setResultsMode] = useState<ResultsMode>(teamsEnabled ? 'teams' : 'individuals');
    const [individualDisplay, setIndividualDisplay] = useState<IndividualDisplayMode>('anonymous');
    const [timeLimitEnabled, setTimeLimitEnabled] = useState(false);
    const [timeLimitSeconds, setTimeLimitSeconds] = useState(30);

    // Populate form when editing an existing poll
    useEffect(() => {
        if (editingPoll) {
            setQuestion(editingPoll.question);
            setPollType(editingPoll.type);
            setOptions(editingPoll.options.length >= 2 ? editingPoll.options : [
                ...editingPoll.options,
                ...Array(2 - editingPoll.options.length).fill(null).map((_, i) => ({
                    id: String(Date.now() + i),
                    text: '',
                    isCorrect: false,
                })),
            ]);
            setAllowMultiple(editingPoll.allowMultiple);
            setShowResults(editingPoll.showResults);
            setResultsMode(editingPoll.resultsMode);
            setIndividualDisplay(editingPoll.individualDisplay);
            setTimeLimitEnabled(!!editingPoll.timeLimitSeconds);
            setTimeLimitSeconds(editingPoll.timeLimitSeconds || 30);
        } else {
            // Reset form for new poll
            setQuestion('');
            setPollType('poll');
            setOptions([
                { id: '1', text: '', isCorrect: false },
                { id: '2', text: '', isCorrect: false },
            ]);
            setAllowMultiple(false);
            setShowResults('after_close');
            setResultsMode(teamsEnabled ? 'teams' : 'individuals');
            setIndividualDisplay('anonymous');
            setTimeLimitEnabled(false);
            setTimeLimitSeconds(30);
        }
    }, [editingPoll, teamsEnabled]);

    const handleAddOption = () => {
        if (options.length >= 6) return;
        setOptions([
            ...options,
            { id: String(Date.now()), text: '', isCorrect: false },
        ]);
    };

    const handleRemoveOption = (id: string) => {
        if (options.length <= 2) return;
        setOptions(options.filter(o => o.id !== id));
    };

    const handleOptionChange = (id: string, text: string) => {
        setOptions(options.map(o => o.id === id ? { ...o, text } : o));
    };

    const handleCorrectToggle = (id: string) => {
        if (pollType !== 'quiz') return;
        setOptions(options.map(o => o.id === id ? { ...o, isCorrect: !o.isCorrect } : o));
    };

    const filledOptions = options.filter(o => o.text.trim());
    const correctCount = pollType === 'quiz' ? filledOptions.filter(o => o.isCorrect).length : 0;
    // With several right answers, nobody could be right with only one.
    const allowsMultiple = allowMultiple || correctCount > 1;
    const canSubmit = Boolean(question.trim()) && filledOptions.length >= 2 && (pollType === 'poll' || correctCount > 0);

    const handleSubmit = () => {
        if (!canSubmit) return;

        const poll: Poll = {
            // Preserve ID when editing, generate new ID for new polls
            id: editingPoll?.id || `poll-${Date.now()}`,
            question: question.trim(),
            type: pollType,
            options: pollType === 'quiz' ? filledOptions : filledOptions.map(({ id, text }) => ({ id, text })),
            allowMultiple: allowsMultiple,
            showResults,
            resultsMode,
            individualDisplay,
            // Preserve status when editing, default to 'draft' for new polls
            status: editingPoll?.status || 'draft',
            timeLimitSeconds: timeLimitEnabled ? Math.min(300, Math.max(5, timeLimitSeconds || 30)) : undefined,
            // Preserve createdAt when editing
            createdAt: editingPoll?.createdAt || Date.now(),
            // Preserve timestamps when editing
            startedAt: editingPoll?.startedAt,
            closedAt: editingPoll?.closedAt,
        };

        onCreatePoll(poll);
        onClose();

        // Reset form
        setQuestion('');
        setOptions([
            { id: '1', text: '', isCorrect: false },
            { id: '2', text: '', isCorrect: false },
        ]);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6">
            <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-4 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-6">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold text-white">{editingPoll ? 'Edit Poll' : 'Create Poll / Quiz'}</h2>
                    <button
                        onClick={onClose}
                        aria-label="Close poll form"
                        className="text-gray-400 hover:text-white p-2 rounded-lg hover:bg-white/10"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Poll Type */}
                <div className="mb-4">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                        Type
                    </label>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setPollType('poll')}
                            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                                pollType === 'poll'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                        >
                            Poll
                        </button>
                        <button
                            onClick={() => setPollType('quiz')}
                            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                                pollType === 'quiz'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                        >
                            Quiz
                        </button>
                    </div>
                </div>

                {/* Question */}
                <div className="mb-4">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                        Question
                    </label>
                    <textarea
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        placeholder="Is this airstrike proportional under IHL?"
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500 resize-none"
                        rows={2}
                        required
                    />
                </div>

                {/* Options */}
                <div className="mb-4">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                        Options {pollType === 'quiz' && <span className="text-green-400">(click checkmark for correct answer)</span>}
                    </label>
                    <div className="space-y-2">
                        {options.map((option, index) => (
                            <div key={option.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] items-center gap-2">
                                <span className="text-gray-500 text-sm w-6">
                                    {String.fromCharCode(65 + index)}.
                                </span>
                                <input
                                    type="text"
                                    value={option.text}
                                    onChange={(e) => handleOptionChange(option.id, e.target.value)}
                                    placeholder={`Option ${index + 1}`}
                                    className="min-w-0 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500"
                                    required
                                />
                                {pollType === 'quiz' && (
                                    <button
                                        onClick={() => handleCorrectToggle(option.id)}
                                        aria-label={`Option ${index + 1} is right`}
                                        aria-pressed={Boolean(option.isCorrect)}
                                        className={`p-2 rounded-lg transition-colors ${
                                            option.isCorrect
                                                ? 'bg-green-500/20 text-green-400'
                                                : 'bg-white/5 text-gray-500 hover:text-gray-300'
                                        }`}
                                    >
                                        <Check className="w-4 h-4" />
                                    </button>
                                )}
                                <button
                                    onClick={() => handleRemoveOption(option.id)}
                                    aria-label={`Remove option ${index + 1}`}
                                    disabled={options.length <= 2}
                                    className="p-2 rounded-lg bg-white/5 text-gray-500 hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                    {options.length < 6 && (
                        <button
                            onClick={handleAddOption}
                            className="mt-2 flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300"
                        >
                            <Plus className="w-4 h-4" />
                            Add Option
                        </button>
                    )}
                </div>

                {/* Several answers */}
                <label className="mb-4 flex items-center gap-3 text-sm text-gray-300">
                    <input
                        type="checkbox"
                        checked={allowsMultiple}
                        disabled={correctCount > 1}
                        onChange={(e) => setAllowMultiple(e.target.checked)}
                        className="w-4 h-4 rounded border-white/20 bg-black/30"
                    />
                    Allow several answers
                </label>

                {/* Time Limit */}
                <div className="mb-4">
                    <div className="flex items-center gap-3 mb-2">
                        <input
                            type="checkbox"
                            id="timeLimit"
                            checked={timeLimitEnabled}
                            onChange={(e) => setTimeLimitEnabled(e.target.checked)}
                            className="w-4 h-4 rounded border-white/20 bg-black/30"
                        />
                        <label htmlFor="timeLimit" className="text-sm text-gray-300 flex items-center gap-2">
                            <Clock className="w-4 h-4" />
                            Time Limit
                        </label>
                    </div>
                    {timeLimitEnabled && (
                        <input
                            type="number"
                            value={timeLimitSeconds}
                            onChange={(e) => setTimeLimitSeconds(parseInt(e.target.value, 10) || 0)}
                            onBlur={() => setTimeLimitSeconds(value => Math.min(300, Math.max(5, value || 30)))}
                            aria-label="Time limit in seconds"
                            min={5}
                            max={300}
                            className="w-24 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                        />
                    )}
                </div>

                {/* Results Display */}
                <div className="mb-4">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                        Show Results
                    </label>
                    <div className="flex gap-2 flex-wrap">
                        {(['immediate', 'after_close', 'never'] as ShowResultsMode[]).map((mode) => (
                            <button
                                key={mode}
                                onClick={() => setShowResults(mode)}
                                className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-colors ${
                                    showResults === mode
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                }`}
                            >
                                {mode === 'immediate' ? 'Immediately' : mode === 'after_close' ? 'After Close' : 'Never'}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Results Mode */}
                <div className="mb-4">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                        Results Display
                    </label>
                    <div className="flex flex-col gap-2 min-[420px]:flex-row">
                        {teamsEnabled && (
                            <button
                                onClick={() => setResultsMode('teams')}
                                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                                    resultsMode === 'teams'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                }`}
                            >
                                <Users className="w-4 h-4" />
                                By Teams
                            </button>
                        )}
                        <button
                            onClick={() => setResultsMode('individuals')}
                            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                                resultsMode === 'individuals'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                        >
                            By Individuals
                        </button>
                    </div>
                </div>

                {/* Individual Display Mode */}
                {resultsMode === 'individuals' && (
                    <div className="mb-6">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                            Individual Results Style
                        </label>
                        <div className="flex flex-col gap-2 min-[420px]:flex-row">
                            <button
                                onClick={() => setIndividualDisplay('anonymous')}
                                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                                    individualDisplay === 'anonymous'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                }`}
                            >
                                Anonymous
                            </button>
                            <button
                                onClick={() => setIndividualDisplay('named')}
                                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                                    individualDisplay === 'named'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                }`}
                            >
                                Named Leaderboard
                            </button>
                        </div>
                    </div>
                )}

                {/* Actions */}
                <div className="flex flex-col-reverse gap-3 min-[420px]:flex-row">
                    <button
                        onClick={onClose}
                        className="flex-1 py-2.5 px-4 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg text-sm font-medium transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={!canSubmit}
                        className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
                    >
                        {editingPoll ? 'Save Changes' : 'Add Poll'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PollCreator;
