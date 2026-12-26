import React, { useRef, useState } from 'react';
import { ArrowLeft, FilePlus, FolderOpen, GraduationCap, Play, type LucideIcon } from 'lucide-react';
import { COURSE, EXERCISE_COUNT, type Exercise } from '../services/scenario/exercises';
import type { UiTheme } from '../types';

interface StartupModalProps {
    isOpen: boolean;
    uiTheme: UiTheme;
    /** The scenario to go back to: the one that is open, or that this device has kept. */
    savedScenarioName?: string | null;
    /** Whether the list of exercises is what the user asked for. */
    startWithExercises?: boolean;
    onContinue: () => void;
    onNewScenario: () => void;
    onOpenExercise: (exercise: Exercise) => void;
    onImportScenario: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const StartupModal: React.FC<StartupModalProps> = ({
    isOpen,
    uiTheme,
    savedScenarioName,
    startWithExercises = false,
    onContinue,
    onNewScenario,
    onOpenExercise,
    onImportScenario,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [showExercises, setShowExercises] = useState(startWithExercises);
    if (!isOpen) return null;

    const isLight = uiTheme === 'LIGHT';
    const textMain = isLight ? 'text-gray-900' : 'text-white';
    const textMuted = isLight ? 'text-gray-600' : 'text-gray-400';

    const renderChoice = (Icon: LucideIcon, iconClass: string, title: string, description: string, onClick: () => void) => (
        <button
            type="button"
            onClick={onClick}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors ${isLight ? 'border-gray-200 hover:bg-gray-50 hover:border-blue-300' : 'border-white/10 hover:bg-white/5 hover:border-blue-500/40'}`}
        >
            <Icon className={`w-5 h-5 shrink-0 ${iconClass}`} aria-hidden="true" />
            <div className="min-w-0 text-left">
                <div className={`text-sm font-medium ${textMain}`}>{title}</div>
                <div className={`truncate text-xs ${textMuted}`}>{description}</div>
            </div>
        </button>
    );

    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:px-4 sm:py-6">
            <div className={`flex max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-lg flex-col overflow-y-auto rounded-xl border shadow-2xl sm:max-h-[90vh] ${isLight ? 'bg-white border-gray-200' : 'bg-[#101214] border-white/10'}`}>
                <div className={`border-b px-4 py-5 sm:px-6 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                    <h2 className={`text-lg font-semibold ${textMain}`}>{showExercises ? `The law of war in ${EXERCISE_COUNT} exercises` : 'Welcome to IHL Sandbox'}</h2>
                    <p className={`text-sm mt-1 ${textMuted}`}>
                        {showExercises ? 'Start with 1.1 if you are new to the subject. Alone or in a group.' : 'Choose how to start'}
                    </p>
                </div>

                {showExercises ? (
                    <div className="space-y-4 px-4 py-4 sm:px-6">
                        {COURSE.map(({ level, exercises }) => (
                            <section key={level} aria-label={level} className="space-y-2">
                                <h3 className={`text-xs font-semibold ${textMuted}`}>{level}</h3>
                                {exercises.map((exercise) => (
                                    <React.Fragment key={exercise.id}>
                                        {renderChoice(GraduationCap, 'text-violet-500', exercise.title, exercise.topic, () => onOpenExercise(exercise))}
                                    </React.Fragment>
                                ))}
                            </section>
                        ))}
                        <button
                            type="button"
                            onClick={() => (startWithExercises ? onContinue() : setShowExercises(false))}
                            className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${textMuted} ${isLight ? 'hover:bg-gray-50' : 'hover:bg-white/5'}`}
                        >
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            Back
                        </button>
                    </div>
                ) : (
                    <div className="space-y-3 px-4 py-4 sm:px-6">
                        {savedScenarioName && renderChoice(Play, 'text-amber-500', 'Continue', savedScenarioName, onContinue)}
                        {renderChoice(GraduationCap, 'text-violet-500', 'Learn the Law of War', `${EXERCISE_COUNT} exercises, from easy to hard`, () => setShowExercises(true))}
                        {renderChoice(FilePlus, 'text-blue-500', 'New Scenario', 'Start with a blank canvas', onNewScenario)}
                        {renderChoice(FolderOpen, 'text-emerald-500', 'Import Scenario (JSON)', 'Load from a file on your device', () => fileInputRef.current?.click())}
                        <input
                            type="file"
                            accept=".json,.wargame"
                            ref={fileInputRef}
                            className="hidden"
                            onChange={onImportScenario}
                        />
                        <p className={`pt-1 text-center text-xs ${textMuted}`}>
                            One scenario is kept in this browser. Export it to a file to keep more, or to share it.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default StartupModal;
