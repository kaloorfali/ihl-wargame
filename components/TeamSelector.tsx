import React from 'react';
import { Users, Check } from 'lucide-react';
import type { Team } from '../types';

interface TeamSelectorProps {
    teams: Team[];
    currentTeamId?: string;
    onSelectTeam: (teamId: string) => void;
    allowSwitch?: boolean;
    viewerName: string;
}

const TeamSelector: React.FC<TeamSelectorProps> = ({
    teams,
    currentTeamId,
    onSelectTeam,
    allowSwitch = true,
    viewerName,
}) => {
    if (teams.length === 0) return null;

    // If already in a team and can't switch, show current team
    if (currentTeamId && !allowSwitch) {
        const currentTeam = teams.find(t => t.id === currentTeamId);
        if (currentTeam) {
            return (
                <div className="fixed bottom-[calc(var(--safe-bottom)+1rem)] right-[calc(var(--safe-right)+1rem)] z-[1500] max-w-[calc(100vw-var(--safe-left)-var(--safe-right)-2rem)] rounded-xl border border-white/10 bg-[#1a1a1c]/95 p-3 shadow-lg backdrop-blur-sm">
                    <div className="flex items-center gap-2">
                        <div
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: currentTeam.color }}
                        />
                        <span className="text-sm text-white font-medium">
                            {currentTeam.name}
                        </span>
                    </div>
                </div>
            );
        }
    }

    return (
        <div className="fixed inset-0 z-[1900] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6">
            <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-4 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-6">
                {/* Header */}
                <div className="text-center mb-6">
                    <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center mx-auto mb-3">
                        <Users className="w-6 h-6 text-blue-400" />
                    </div>
                    <h2 className="text-xl font-bold text-white">
                        {currentTeamId ? 'Switch Team' : 'Join a Team'}
                    </h2>
                    <p className="text-sm text-gray-400 mt-1">
                        Welcome, {viewerName}
                    </p>
                </div>

                {/* Teams */}
                <div className="space-y-2 mb-4">
                    {teams.map((team) => {
                        const isCurrentTeam = team.id === currentTeamId;
                        const memberCount = team.members.length;

                        return (
                            <button
                                key={team.id}
                                onClick={() => onSelectTeam(team.id)}
                                disabled={isCurrentTeam}
                                className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all ${
                                    isCurrentTeam
                                        ? 'bg-white/10 border-2 border-white/30 cursor-default'
                                        : 'bg-white/5 border-2 border-transparent hover:bg-white/10 hover:border-white/20'
                                }`}
                            >
                                <div
                                    className="w-6 h-6 rounded-full flex-shrink-0"
                                    style={{ backgroundColor: team.color }}
                                />
                                <div className="flex-1 text-left">
                                    <div className="text-white font-medium">
                                        {team.name}
                                    </div>
                                    <div className="text-xs text-gray-500">
                                        {memberCount} member{memberCount !== 1 ? 's' : ''}
                                    </div>
                                </div>
                                {isCurrentTeam && (
                                    <div className="flex items-center gap-1 text-sm text-green-400">
                                        <Check className="w-4 h-4" />
                                        Joined
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>

                {currentTeamId && allowSwitch && (
                    <p className="text-xs text-gray-500 text-center">
                        You can switch teams at any time
                    </p>
                )}
            </div>
        </div>
    );
};

export default TeamSelector;
