
import React, { useState, useMemo } from 'react';
import { X, BookOpen, Search, ChevronRight, RotateCcw } from 'lucide-react';
import { ScenarioTemplate, UiTheme } from '../types';
import { BATTLE_DRILLS } from '../constants';

interface BattleDrillsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onLoadDrill: (drill: ScenarioTemplate) => void;
    uiTheme: UiTheme;
}

type Difficulty = 'ALL' | 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';
type Category = 'ALL' | 'DISTINCTION' | 'PROPORTIONALITY' | 'PRECAUTIONS' | 'OTHER';

const BattleDrillsModal: React.FC<BattleDrillsModalProps> = ({ isOpen, onClose, onLoadDrill, uiTheme }) => {
    // Filter state
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('ALL');
    const [activeCategory, setActiveCategory] = useState<Category>('ALL');

    // Theme colors
    const modalBg = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#1c1c1e]';
    const borderColor = uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10';
    const textColor = uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-gray-100';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-500' : 'text-gray-400';
    const hoverBg = uiTheme === 'LIGHT' ? 'hover:bg-gray-100' : 'hover:bg-white/5';
    const cardBg = uiTheme === 'LIGHT' ? 'bg-gray-50 border-gray-200' : 'bg-[#2a2a2e] border-white/5';
    const inputBg = uiTheme === 'LIGHT' ? 'bg-gray-100 border-gray-200' : 'bg-black/30 border-white/10';
    const tabContainerBg = uiTheme === 'LIGHT' ? 'bg-gray-100' : 'bg-[#2c2c2e]';
    const tabActiveBg = uiTheme === 'LIGHT' ? 'bg-white shadow text-gray-900' : 'bg-[#636366] text-white shadow-sm';
    const tabInactiveBg = uiTheme === 'LIGHT' ? 'text-gray-500 hover:text-gray-900' : 'text-gray-400 hover:text-gray-200';

    // Filtering logic
    const filteredDrills = useMemo(() => {
        return BATTLE_DRILLS.filter(drill => {
            // Search filter
            const matchesSearch = !searchQuery.trim() ||
                drill.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                drill.description.toLowerCase().includes(searchQuery.toLowerCase());

            // Difficulty filter
            const matchesDifficulty = selectedDifficulty === 'ALL' ||
                drill.difficulty === selectedDifficulty;

            // Category filter
            let matchesCategory = true;
            if (activeCategory !== 'ALL') {
                const hasDistinction = drill.legalFocus.includes('Distinction');
                const hasProportionality = drill.legalFocus.includes('Proportionality');
                const hasPrecautions = drill.legalFocus.some(f => f.toLowerCase().includes('precaution'));

                switch (activeCategory) {
                    case 'DISTINCTION':
                        matchesCategory = hasDistinction;
                        break;
                    case 'PROPORTIONALITY':
                        matchesCategory = hasProportionality;
                        break;
                    case 'PRECAUTIONS':
                        matchesCategory = hasPrecautions;
                        break;
                    case 'OTHER':
                        matchesCategory = !hasDistinction && !hasProportionality && !hasPrecautions;
                        break;
                }
            }

            return matchesSearch && matchesDifficulty && matchesCategory;
        });
    }, [searchQuery, selectedDifficulty, activeCategory]);

    const getDifficultyColor = (diff: string) => {
        switch (diff) {
            case 'BASIC': return 'text-green-500 bg-green-500/10 border-green-500/30';
            case 'INTERMEDIATE': return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/30';
            case 'ADVANCED': return 'text-red-500 bg-red-500/10 border-red-500/30';
            default: return 'text-gray-500';
        }
    };

    const resetFilters = () => {
        setSearchQuery('');
        setSelectedDifficulty('ALL');
        setActiveCategory('ALL');
    };

    const hasActiveFilters = searchQuery || selectedDifficulty !== 'ALL' || activeCategory !== 'ALL';

    if (!isOpen) return null;

    const difficulties: Difficulty[] = ['ALL', 'BASIC', 'INTERMEDIATE', 'ADVANCED'];
    const categories: Category[] = ['ALL', 'DISTINCTION', 'PROPORTIONALITY', 'PRECAUTIONS', 'OTHER'];

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-stretch justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm animate-in fade-in duration-200 sm:items-center sm:px-4 sm:py-6"
            onClick={onClose}
        >
            <div
                className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border ${modalBg} ${borderColor} shadow-2xl sm:h-[min(85vh,46rem)]`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className={`flex items-start justify-between gap-3 border-b p-4 sm:p-5 ${borderColor}`}>
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="p-2.5 bg-blue-600 rounded-xl text-white shadow-lg shadow-blue-500/20">
                            <BookOpen className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className={`text-base font-bold ${textColor} sm:text-lg`}>Scenarios Library</h2>
                            <p className={`text-[10px] ${textMuted} uppercase tracking-widest`}>Tactical Ethics & IHL Training Modules</p>
                        </div>
                    </div>
                    <button onClick={onClose} className={`p-2 rounded-lg ${hoverBg} transition-colors ${textMuted}`}>
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Filter Bar */}
                <div className={`space-y-3 border-b px-4 py-4 sm:px-5 ${borderColor}`}>
                    {/* Search */}
                    <div className="relative">
                        <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${textMuted}`} />
                        <input
                            type="text"
                            placeholder="SEARCH SCENARIOS..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className={`w-full pl-10 pr-4 py-2.5 rounded-lg border text-xs font-medium ${inputBg} ${textColor} focus:outline-none focus:border-blue-500 placeholder:${textMuted} placeholder:tracking-wider transition-colors`}
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className={`absolute right-3 top-1/2 -translate-y-1/2 ${textMuted} hover:text-current transition-colors`}
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Difficulty Filter */}
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                        <span className={`text-[10px] font-bold uppercase tracking-wider ${textMuted}`}>Difficulty:</span>
                        <div className={`grid grid-cols-2 gap-1 rounded-lg p-1 min-[420px]:flex ${tabContainerBg}`}>
                            {difficulties.map((diff) => (
                                <button
                                    key={diff}
                                    onClick={() => setSelectedDifficulty(diff)}
                                    className={`rounded-md px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-all ${
                                        selectedDifficulty === diff ? tabActiveBg : tabInactiveBg
                                    }`}
                                >
                                    {diff}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Category Tabs */}
                <div className={`border-b px-4 py-3 sm:px-5 ${borderColor}`}>
                    <div className={`grid grid-cols-2 gap-1 rounded-lg p-1 min-[420px]:grid-cols-3 sm:grid-cols-5 ${tabContainerBg}`}>
                        {categories.map((cat) => (
                            <button
                                key={cat}
                                onClick={() => setActiveCategory(cat)}
                                className={`rounded-md px-2 py-2 text-[9px] font-bold uppercase tracking-wider transition-all ${
                                    activeCategory === cat ? tabActiveBg : tabInactiveBg
                                }`}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Results Count */}
                <div className={`flex flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${textMuted}`}>
                    <span className="text-[10px] font-medium uppercase tracking-wider">
                        Showing {filteredDrills.length} of {BATTLE_DRILLS.length} scenarios
                    </span>
                    {hasActiveFilters && (
                        <button
                            onClick={resetFilters}
                            className={`text-[10px] font-medium uppercase tracking-wider flex items-center gap-1 ${hoverBg} px-2 py-1 rounded transition-colors text-blue-400 hover:text-blue-300`}
                        >
                            <RotateCcw className="w-3 h-3" /> Reset Filters
                        </button>
                    )}
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto px-4 pb-5 custom-scrollbar sm:px-5">
                    {filteredDrills.length === 0 ? (
                        /* Empty State */
                        <div className="flex flex-col items-center justify-center h-full text-center py-12">
                            <div className={`p-4 rounded-full ${tabContainerBg} mb-4`}>
                                <Search className={`w-8 h-8 ${textMuted}`} />
                            </div>
                            <h3 className={`text-sm font-bold ${textColor} mb-1`}>No scenarios found</h3>
                            <p className={`text-xs ${textMuted} mb-4`}>Try adjusting your search or filters</p>
                            <button
                                onClick={resetFilters}
                                className="text-xs font-bold uppercase tracking-wider text-blue-400 hover:text-blue-300 transition-colors"
                            >
                                Reset All Filters
                            </button>
                        </div>
                    ) : (
                        /* Scenario Cards */
                        <div className="space-y-2">
                            {filteredDrills.map((drill) => (
                                <div
                                    key={drill.id}
                                    className={`group flex flex-col gap-3 rounded-xl border p-4 transition-all hover:border-blue-500/40 sm:flex-row sm:items-center sm:gap-4 ${cardBg}`}
                                >
                                    {/* Difficulty Badge */}
                                    <div className={`self-start rounded-lg border px-2.5 py-1.5 text-[9px] font-bold sm:shrink-0 ${getDifficultyColor(drill.difficulty)}`}>
                                        {drill.difficulty}
                                    </div>

                                    {/* Content */}
                                    <div className="flex-1 min-w-0">
                                        <h3 className={`text-sm font-bold ${textColor} transition-colors group-hover:text-blue-400 sm:truncate`}>
                                            {drill.title}
                                        </h3>
                                        <p className={`mt-0.5 line-clamp-2 text-[11px] ${textMuted} sm:line-clamp-1`}>
                                            {drill.description}
                                        </p>
                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                            {drill.legalFocus.slice(0, 3).map(tag => (
                                                <span
                                                    key={tag}
                                                    className="text-[9px] font-medium px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20"
                                                >
                                                    {tag}
                                                </span>
                                            ))}
                                            {drill.legalFocus.length > 3 && (
                                                <span className={`text-[9px] font-medium px-2 py-0.5 rounded-md ${tabContainerBg} ${textMuted}`}>
                                                    +{drill.legalFocus.length - 3}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Load Button */}
                                    <button
                                        type="button"
                                        onClick={() => onLoadDrill(drill)}
                                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white shadow-lg transition-all hover:bg-blue-500 hover:shadow-blue-500/25 sm:w-auto sm:shrink-0"
                                    >
                                        Load <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default BattleDrillsModal;
