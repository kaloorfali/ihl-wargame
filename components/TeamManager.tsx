import React, { useState } from 'react';
import { Plus, Trash2, Edit2, Check, X, Users, Shuffle, UserCog } from 'lucide-react';
import type { Team, TeamSettings } from '../types';
import { DEFAULT_TEAM_PRESETS } from '../constants';

interface TeamManagerProps {
    settings: TeamSettings;
    onUpdateSettings: (settings: TeamSettings) => void;
    participants: { odUserId: string; displayName: string; teamId?: string; isHost?: boolean }[];
    onAssignTeam?: (viewerId: string, teamId: string) => void;
}

const TeamManager: React.FC<TeamManagerProps> = ({
    settings,
    onUpdateSettings,
    participants,
    onAssignTeam,
}) => {
    const [editingTeam, setEditingTeam] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const [editColor, setEditColor] = useState('');
    const [showPresets, setShowPresets] = useState(false);
    const [showParticipants, setShowParticipants] = useState(false);

    const handleToggleTeams = () => {
        onUpdateSettings({
            ...settings,
            enabled: !settings.enabled,
        });
    };

    const handleToggleAutoAssign = () => {
        onUpdateSettings({
            ...settings,
            autoAssign: !settings.autoAssign,
        });
    };

    const handleToggleAllowSwitch = () => {
        onUpdateSettings({
            ...settings,
            allowTeamSwitch: !settings.allowTeamSwitch,
        });
    };

    const handleAddTeam = () => {
        const newTeam: Team = {
            id: `team-${Date.now()}`,
            name: `Team ${settings.teams.length + 1}`,
            color: getRandomColor(),
            members: [],
        };
        onUpdateSettings({
            ...settings,
            teams: [...settings.teams, newTeam],
        });
    };

    const handleRemoveTeam = (teamId: string) => {
        onUpdateSettings({
            ...settings,
            teams: settings.teams.filter(t => t.id !== teamId),
        });
    };

    const handleStartEdit = (team: Team) => {
        setEditingTeam(team.id);
        setEditName(team.name);
        setEditColor(team.color);
    };

    const handleSaveEdit = () => {
        if (!editingTeam || !editName.trim()) return;

        onUpdateSettings({
            ...settings,
            teams: settings.teams.map(t =>
                t.id === editingTeam
                    ? { ...t, name: editName.trim(), color: editColor }
                    : t
            ),
        });
        setEditingTeam(null);
    };

    const handleCancelEdit = () => {
        setEditingTeam(null);
    };

    const handleUsePreset = (presetKey: string) => {
        const presetTeams = DEFAULT_TEAM_PRESETS[presetKey];
        if (!presetTeams) return;

        onUpdateSettings({
            ...settings,
            teams: presetTeams.map(t => ({ ...t, members: [] })),
        });
        setShowPresets(false);
    };

    const getRandomColor = (): string => {
        const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899'];
        return colors[Math.floor(Math.random() * colors.length)];
    };

    const getMemberCount = (teamId: string): number => {
        return participants.filter(p => p.teamId === teamId).length;
    };

    return (
        <div className="space-y-4">
            {/* Enable Teams Toggle */}
            <div className="flex items-center justify-between">
                <label className="text-sm text-gray-300 flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    Enable Teams
                </label>
                <button
                    onClick={handleToggleTeams}
                    className={`relative w-12 h-6 rounded-full transition-colors ${
                        settings.enabled ? 'bg-blue-600' : 'bg-white/20'
                    }`}
                >
                    <div
                        className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                            settings.enabled ? 'translate-x-7' : 'translate-x-1'
                        }`}
                    />
                </button>
            </div>

            {settings.enabled && (
                <>
                    {/* Auto-assign Toggle */}
                    <div className="flex items-center justify-between">
                        <label className="text-sm text-gray-300">
                            Auto-assign viewers to teams
                        </label>
                        <button
                            onClick={handleToggleAutoAssign}
                            className={`relative w-12 h-6 rounded-full transition-colors ${
                                settings.autoAssign ? 'bg-blue-600' : 'bg-white/20'
                            }`}
                        >
                            <div
                                className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                                    settings.autoAssign ? 'translate-x-7' : 'translate-x-1'
                                }`}
                            />
                        </button>
                    </div>

                    {/* Allow Switch Toggle */}
                    <div className="flex items-center justify-between">
                        <label className="text-sm text-gray-300">
                            Allow viewers to switch teams
                        </label>
                        <button
                            onClick={handleToggleAllowSwitch}
                            className={`relative w-12 h-6 rounded-full transition-colors ${
                                settings.allowTeamSwitch ? 'bg-blue-600' : 'bg-white/20'
                            }`}
                        >
                            <div
                                className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                                    settings.allowTeamSwitch ? 'translate-x-7' : 'translate-x-1'
                                }`}
                            />
                        </button>
                    </div>

                    {/* Viewer List Visibility */}
                    <div className="flex items-center justify-between">
                        <div>
                            <label className="text-sm text-gray-300">
                                Connected Users visibility
                            </label>
                            <p className="text-[10px] text-gray-500 mt-0.5">
                                Who viewers can see in Connected Users panel
                            </p>
                        </div>
                        <select
                            value={settings.viewerListVisibility}
                            onChange={(e) => onUpdateSettings({
                                ...settings,
                                viewerListVisibility: e.target.value as 'all' | 'team' | 'none'
                            })}
                            className="bg-black/50 border border-white/20 rounded px-2 py-1 text-xs text-white cursor-pointer"
                        >
                            <option value="all">All viewers</option>
                            <option value="team">Same team only</option>
                            <option value="none">Hidden</option>
                        </select>
                    </div>

                    {/* Teams List */}
                    <div className="border-t border-white/10 pt-4">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                Teams ({settings.teams.length})
                            </span>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setShowPresets(!showPresets)}
                                    className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
                                >
                                    <Shuffle className="w-3 h-3" />
                                    Presets
                                </button>
                            </div>
                        </div>

                        {/* Presets Dropdown */}
                        {showPresets && (
                            <div className="mb-3 p-2 bg-black/30 rounded-lg space-y-1">
                                {Object.entries(DEFAULT_TEAM_PRESETS).map(([key, teams]) => (
                                    <button
                                        key={key}
                                        onClick={() => handleUsePreset(key)}
                                        className="w-full text-left px-3 py-2 text-sm text-gray-300 hover:bg-white/10 rounded-lg flex items-center gap-2"
                                    >
                                        <div className="flex gap-1">
                                            {teams.slice(0, 4).map((t, i) => (
                                                <div
                                                    key={i}
                                                    className="w-3 h-3 rounded-full"
                                                    style={{ backgroundColor: t.color }}
                                                />
                                            ))}
                                        </div>
                                        <span>{teams.map(t => t.name).join(' / ')}</span>
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Team Items */}
                        <div className="space-y-2">
                            {settings.teams.map((team) => (
                                <div
                                    key={team.id}
                                    className="flex items-center gap-2 p-2 bg-white/5 rounded-lg"
                                >
                                    {editingTeam === team.id ? (
                                        <>
                                            <input
                                                type="color"
                                                value={editColor}
                                                onChange={(e) => setEditColor(e.target.value)}
                                                className="w-6 h-6 rounded cursor-pointer bg-transparent"
                                            />
                                            <input
                                                type="text"
                                                value={editName}
                                                onChange={(e) => setEditName(e.target.value)}
                                                className="flex-1 bg-black/30 border border-white/20 rounded px-2 py-1 text-sm text-white"
                                                autoFocus
                                            />
                                            <button
                                                onClick={handleSaveEdit}
                                                className="p-1 text-green-400 hover:text-green-300"
                                            >
                                                <Check className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={handleCancelEdit}
                                                className="p-1 text-gray-400 hover:text-gray-300"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <div
                                                className="w-5 h-5 rounded-full"
                                                style={{ backgroundColor: team.color }}
                                            />
                                            <span className="flex-1 text-sm text-white">
                                                {team.name}
                                            </span>
                                            <span className="text-xs text-gray-500">
                                                {getMemberCount(team.id)} members
                                            </span>
                                            <button
                                                onClick={() => handleStartEdit(team)}
                                                className="p-1 text-gray-400 hover:text-white"
                                            >
                                                <Edit2 className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                onClick={() => handleRemoveTeam(team.id)}
                                                className="p-1 text-gray-400 hover:text-red-400"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>

                        {/* Add Team Button */}
                        <button
                            onClick={handleAddTeam}
                            className="w-full mt-2 flex items-center justify-center gap-1.5 py-2 text-sm text-blue-400 hover:text-blue-300 hover:bg-white/5 rounded-lg transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                            Add Team
                        </button>
                    </div>

                    {/* Participant Assignment Section */}
                    {settings.teams.length > 0 && participants.filter(p => !p.isHost).length > 0 && (
                        <div className="border-t border-white/10 pt-4">
                            <button
                                onClick={() => setShowParticipants(!showParticipants)}
                                className="w-full flex items-center justify-between mb-3"
                            >
                                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                                    <UserCog className="w-3 h-3" />
                                    Assign Participants ({participants.filter(p => !p.isHost).length})
                                </span>
                                <span className="text-xs text-gray-500">
                                    {showParticipants ? '▲' : '▼'}
                                </span>
                            </button>

                            {showParticipants && (
                                <div className="space-y-2">
                                    {participants.filter(p => !p.isHost).map(participant => {
                                        const currentTeam = settings.teams.find(t => t.id === participant.teamId);
                                        return (
                                            <div
                                                key={participant.odUserId}
                                                className="flex items-center gap-2 p-2 bg-white/5 rounded-lg"
                                            >
                                                {/* Team color indicator */}
                                                <div
                                                    className="w-3 h-3 rounded-full shrink-0"
                                                    style={{ backgroundColor: currentTeam?.color || '#6b7280' }}
                                                />
                                                {/* Participant name */}
                                                <span className="flex-1 text-sm text-white truncate">
                                                    {participant.displayName}
                                                </span>
                                                {/* Team selector dropdown */}
                                                <select
                                                    value={participant.teamId || ''}
                                                    onChange={(e) => onAssignTeam?.(participant.odUserId, e.target.value)}
                                                    className="bg-black/50 border border-white/20 rounded px-2 py-1 text-xs text-white cursor-pointer"
                                                >
                                                    <option value="">Unassigned</option>
                                                    {settings.teams.map(team => (
                                                        <option key={team.id} value={team.id}>
                                                            {team.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
};

export default TeamManager;
