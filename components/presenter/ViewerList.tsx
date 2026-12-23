/**
 * ViewerList Component (Presenter View)
 *
 * Displays connected viewers organized by team with drag-and-drop functionality.
 * The presenter can drag users between teams to reassign them.
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Users, GripVertical, ChevronDown, ChevronRight, UserMinus } from 'lucide-react';
import { escapeHtml, sanitizeColor } from '../../utils/sanitize';
import { safeLocalStorage } from '../../utils/browserGuards';

interface Participant {
    odUserId: string;
    displayName: string;
    isHost: boolean;
    teamId?: string;
    teamColor?: string;
}

interface Team {
    id: string;
    name: string;
    color: string;
}

interface ViewerListProps {
    participants: Participant[];
    teams?: Team[];
    onAssignTeam?: (viewerId: string, teamId: string) => void;
    teamsEnabled?: boolean;
}

const VIEWER_LIST_INITIAL_RENDER_LIMIT = 150;

const ViewerList: React.FC<ViewerListProps> = ({
    participants,
    teams = [],
    onAssignTeam,
    teamsEnabled = false,
}) => {
    // Filter out hosts to get viewers only
    const viewers = participants.filter(p => !p.isHost);
    const [showAllViewers, setShowAllViewers] = useState(false);
    const displayedViewers = showAllViewers
        ? viewers
        : viewers.slice(0, VIEWER_LIST_INITIAL_RENDER_LIMIT);
    const isViewerListCapped = !showAllViewers && viewers.length > displayedViewers.length;

    useEffect(() => {
        if (showAllViewers && viewers.length <= VIEWER_LIST_INITIAL_RENDER_LIMIT) {
            setShowAllViewers(false);
        }
    }, [showAllViewers, viewers.length]);

    // Drag state
    const [draggedViewer, setDraggedViewer] = useState<Participant | null>(null);
    const [dragOverTeam, setDragOverTeam] = useState<string | null>(null);
    const dragGhostRef = useRef<HTMLDivElement | null>(null);

    // Collapsed sections state - initialize from localStorage
    const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => {
        const stored = safeLocalStorage.getJSON<string[]>('ihl_viewer_list_collapsed', []);
        return new Set(stored);
    });

    // Persist collapsed sections to localStorage
    useEffect(() => {
        safeLocalStorage.setJSON('ihl_viewer_list_collapsed', [...collapsedSections]);
    }, [collapsedSections]);

    // Group viewers by team
    const groupedViewers = {
        teams: teams.map(team => ({
            team,
            members: displayedViewers.filter(v => v.teamId === team.id),
            totalMembers: viewers.filter(v => v.teamId === team.id).length,
        })),
        unassigned: displayedViewers.filter(v => !v.teamId || !teams.some(t => t.id === v.teamId)),
        totalUnassigned: viewers.filter(v => !v.teamId || !teams.some(t => t.id === v.teamId)).length,
    };

    const renderLimitNotice = () => {
        if (!isViewerListCapped) return null;

        return (
            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-gray-400">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                        Showing {displayedViewers.length} of {viewers.length} connected viewers.
                    </span>
                    <button
                        type="button"
                        onClick={() => setShowAllViewers(true)}
                        className="text-left font-medium text-blue-300 hover:text-blue-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 sm:text-right"
                    >
                        Show all
                    </button>
                </div>
            </div>
        );
    };

    const toggleSection = (sectionId: string) => {
        setCollapsedSections(prev => {
            const next = new Set(prev);
            if (next.has(sectionId)) {
                next.delete(sectionId);
            } else {
                next.add(sectionId);
            }
            return next;
        });
    };

    // Drag handlers
    const handleDragStart = useCallback((e: React.DragEvent, viewer: Participant) => {
        setDraggedViewer(viewer);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', viewer.odUserId);

        // Create custom drag image
        const ghost = document.createElement('div');
        ghost.className = 'bg-[#2a2a2e] text-white px-3 py-2 rounded-lg shadow-xl border border-white/20 text-sm font-medium flex items-center gap-2';
        // Sanitize user-controlled content to prevent XSS
        const safeDisplayName = escapeHtml(viewer.displayName);
        const safeColor = sanitizeColor(viewer.teamColor || '#6b7280');
        ghost.innerHTML = `
            <div class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold" style="background-color: ${safeColor}">
                ${safeDisplayName.charAt(0).toUpperCase()}
            </div>
            ${safeDisplayName}
        `;
        ghost.style.position = 'fixed';
        ghost.style.top = '-1000px';
        ghost.style.left = '-1000px';
        ghost.style.zIndex = '9999';
        document.body.appendChild(ghost);
        dragGhostRef.current = ghost;
        e.dataTransfer.setDragImage(ghost, 50, 20);
    }, []);

    const handleDragEnd = useCallback(() => {
        setDraggedViewer(null);
        setDragOverTeam(null);

        // Remove ghost element
        if (dragGhostRef.current) {
            document.body.removeChild(dragGhostRef.current);
            dragGhostRef.current = null;
        }
    }, []);

    const handleDragOver = useCallback((e: React.DragEvent, teamId: string | null) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setDragOverTeam(teamId);
    }, []);

    const handleDragLeave = useCallback(() => {
        setDragOverTeam(null);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent, targetTeamId: string) => {
        e.preventDefault();
        const viewerId = e.dataTransfer.getData('text/plain');

        if (viewerId && onAssignTeam) {
            // Validate team exists (empty string = unassign, which is valid)
            if (targetTeamId !== '' && !teams.some(t => t.id === targetTeamId)) {
                console.warn(`Invalid team ID: ${targetTeamId}`);
                setDraggedViewer(null);
                setDragOverTeam(null);
                return;
            }
            onAssignTeam(viewerId, targetTeamId);
        }

        setDraggedViewer(null);
        setDragOverTeam(null);
    }, [onAssignTeam, teams]);

    // Render empty state
    if (viewers.length === 0) {
        return (
            <div className="py-4 text-center text-gray-500 text-sm">
                <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                No viewers connected
            </div>
        );
    }

    // Render a single viewer row (draggable)
    const renderViewer = (viewer: Participant, team?: Team) => {
        const isDragging = draggedViewer?.odUserId === viewer.odUserId;
        const displayTeam = team || teams.find(t => t.id === viewer.teamId);

        return (
            <div
                key={viewer.odUserId}
                draggable={teamsEnabled ? "true" : "false"}
                onDragStart={(e) => handleDragStart(e, viewer)}
                onDragEnd={handleDragEnd}
                onDrag={(e) => e.preventDefault()}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg transition-all select-none ${
                    isDragging
                        ? 'opacity-40 scale-95 bg-white/5'
                        : 'hover:bg-white/5 cursor-grab active:cursor-grabbing'
                } ${teamsEnabled ? 'cursor-grab' : ''}`}
            >
                {/* Drag handle */}
                {teamsEnabled && (
                    <span
                        className="flex-shrink-0 cursor-grab active:cursor-grabbing"
                        onMouseDown={(e) => {
                            // Ensure drag starts from handle
                            e.currentTarget.parentElement?.setAttribute('draggable', 'true');
                        }}
                    >
                        <GripVertical className="w-3.5 h-3.5 text-gray-600" />
                    </span>
                )}

                {/* Avatar with team color */}
                <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0 shadow-sm relative"
                    style={{ backgroundColor: displayTeam?.color || '#6b7280' }}
                >
                    {viewer.displayName.charAt(0).toUpperCase()}
                    {/* Online indicator */}
                    <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-green-500 rounded-full border border-[#1a1a1c]" />
                </div>

                {/* Name */}
                <span className="flex-1 text-sm text-white truncate">
                    {viewer.displayName}
                </span>

                {/* Team selector dropdown (alternative to drag) */}
                {teamsEnabled && onAssignTeam && teams.length > 0 && (
                    <select
                        value={viewer.teamId || ''}
                        onChange={(e) => {
                            e.stopPropagation();
                            onAssignTeam(viewer.odUserId, e.target.value);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onDragStart={(e) => e.stopPropagation()}
                        className="text-[10px] bg-white/10 border border-white/10 rounded px-1.5 py-1 text-gray-300 hover:bg-white/20 transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500/50"
                    >
                        <option value="">Unassigned</option>
                        {teams.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                    </select>
                )}
            </div>
        );
    };

    // Render a team section (drop zone)
    const renderTeamSection = (team: Team, members: Participant[], totalMembers: number) => {
        const isCollapsed = collapsedSections.has(team.id);
        const isDropTarget = dragOverTeam === team.id && draggedViewer?.teamId !== team.id;

        return (
            <div
                key={team.id}
                className="mb-2"
                onDragOver={(e) => handleDragOver(e, team.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, team.id)}
            >
                {/* Team header */}
                <button
                    onClick={() => toggleSection(team.id)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
                >
                    <div
                        className="w-3 h-3 rounded-full flex-shrink-0"
                        style={{ backgroundColor: team.color }}
                    />
                    <span className="text-xs font-semibold text-gray-300 uppercase tracking-wide flex-1 text-left">
                        {team.name}
                    </span>
                    <span className="text-[10px] text-gray-500 mr-1">
                        {members.length === totalMembers ? members.length : `${members.length}/${totalMembers}`}
                    </span>
                    {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                    ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                    )}
                </button>

                {/* Team members + drop zone */}
                {!isCollapsed && (
                    <div
                        className={`ml-2 pl-2 border-l-2 space-y-0.5 mt-0.5 min-h-[40px] rounded-r transition-all ${
                            isDropTarget
                                ? 'border-blue-500 bg-blue-500/10'
                                : 'border-white/10'
                        }`}
                    >
                        {members.length === 0 ? (
                            <div className={`py-3 text-center text-xs italic transition-colors ${
                                isDropTarget ? 'text-blue-400' : 'text-gray-500'
                            }`}>
                                {isDropTarget
                                    ? 'Drop here to assign'
                                    : totalMembers > 0
                                        ? 'Hidden by current viewer limit'
                                        : 'No members'}
                            </div>
                        ) : (
                            members.map(member => renderViewer(member, team))
                        )}

                        {/* Drop indicator when dragging */}
                        {isDropTarget && members.length > 0 && (
                            <div className="py-2 text-center text-xs text-blue-400 border-t border-blue-500/30 mt-1">
                                Drop to assign to {team.name}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    // Render unassigned section (drop zone)
    const renderUnassignedSection = () => {
        const isCollapsed = collapsedSections.has('unassigned');
        const isDropTarget = dragOverTeam === '' && draggedViewer?.teamId;

        return (
            <div
                className="mb-2"
                onDragOver={(e) => handleDragOver(e, '')}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, '')}
            >
                {/* Unassigned header */}
                <button
                    onClick={() => toggleSection('unassigned')}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
                >
                    <UserMinus className="w-3 h-3 text-gray-500 flex-shrink-0" />
                    <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide flex-1 text-left">
                        Unassigned
                    </span>
                    <span className="text-[10px] text-gray-500 mr-1">
                        {groupedViewers.unassigned.length === groupedViewers.totalUnassigned
                            ? groupedViewers.unassigned.length
                            : `${groupedViewers.unassigned.length}/${groupedViewers.totalUnassigned}`}
                    </span>
                    {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                    ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                    )}
                </button>

                {/* Unassigned members + drop zone */}
                {!isCollapsed && (
                    <div
                        className={`ml-2 pl-2 border-l-2 space-y-0.5 mt-0.5 min-h-[40px] rounded-r transition-all ${
                            isDropTarget
                                ? 'border-blue-500 bg-blue-500/10'
                                : 'border-white/10'
                        }`}
                    >
                        {groupedViewers.unassigned.length === 0 ? (
                            <div className={`py-3 text-center text-xs italic transition-colors ${
                                isDropTarget ? 'text-blue-400' : 'text-gray-500'
                            }`}>
                                {isDropTarget ? 'Drop here to unassign' : 'All viewers assigned'}
                            </div>
                        ) : (
                            groupedViewers.unassigned.map(member => renderViewer(member))
                        )}

                        {/* Drop indicator when dragging */}
                        {isDropTarget && groupedViewers.unassigned.length > 0 && (
                            <div className="py-2 text-center text-xs text-blue-400 border-t border-blue-500/30 mt-1">
                                Drop to unassign
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    // If teams not enabled, show simple flat list
    if (!teamsEnabled || teams.length === 0) {
        return (
            <div className="space-y-1">
                {renderLimitNotice()}
                {displayedViewers.map(viewer => renderViewer(viewer))}
            </div>
        );
    }

    // Teams enabled - show grouped view with drag-and-drop
    return (
        <div className="space-y-1">
            {/* Team sections */}
            {renderLimitNotice()}

            {groupedViewers.teams.map(({ team, members, totalMembers }) =>
                renderTeamSection(team, members, totalMembers)
            )}

            {/* Unassigned section */}
            {renderUnassignedSection()}

            {/* Drag hint */}
            {viewers.length > 0 && (
                <div className="pt-2 mt-2 border-t border-white/5 text-center">
                    <span className="text-[10px] text-gray-500">
                        Drag users between teams to reassign
                    </span>
                </div>
            )}
        </div>
    );
};

export default ViewerList;
