import React, { useMemo, useState, useEffect } from 'react';
import { X, Users, GripVertical, ChevronDown, ChevronRight, UserMinus } from 'lucide-react';
import type { Team, ViewerListVisibility } from '../types';
import { useDraggable } from '../hooks/useDraggable';
import { safeWindow } from '../utils/browserGuards';
import { MOBILE_BREAKPOINT } from '../utils/panelVisibility';

interface Participant {
    odUserId: string;
    displayName: string;
    isHost: boolean;
    teamId?: string;
    teamColor?: string;
}

interface ViewerListPanelProps {
    isOpen: boolean;
    onClose: () => void;
    participants: Participant[];
    teams: Team[];
    myUserId: string;
    myTeamId?: string;
    visibility: ViewerListVisibility;
    allowTeamSwitch?: boolean;
    onRequestTeamChange?: (teamId: string) => void;
}

const VIEWPORT_PADDING = 8;
const PANEL_WIDTH = 288;
const COMPACT_PANEL_HEIGHT = 'min(60dvh, calc(100dvh - var(--safe-top) - var(--safe-bottom) - 72px))';

const ViewerListPanel: React.FC<ViewerListPanelProps> = ({
    isOpen,
    onClose,
    participants,
    teams,
    myUserId,
    myTeamId,
    visibility,
    allowTeamSwitch = false,
    onRequestTeamChange,
}) => {
    const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
    const [isCompactViewport, setIsCompactViewport] = useState(() => safeWindow.innerWidth < MOBILE_BREAKPOINT);

    const {
        containerRef,
        handleProps: dragHandleProps,
        isDragging,
        position,
        resetPosition,
        setPosition,
    } = useDraggable({
        initialPosition: {
            x: Math.max(VIEWPORT_PADDING, Math.min(20, safeWindow.innerWidth - PANEL_WIDTH - VIEWPORT_PADDING)),
            y: 100,
        },
        enabled: !isCompactViewport,
        clampToViewport: true,
        viewportPadding: VIEWPORT_PADDING,
    });

    useEffect(() => {
        const updateCompactViewport = () => {
            setIsCompactViewport(window.innerWidth < MOBILE_BREAKPOINT || window.innerHeight < 560);
        };

        updateCompactViewport();
        window.addEventListener('resize', updateCompactViewport);
        window.addEventListener('orientationchange', updateCompactViewport);
        return () => {
            window.removeEventListener('resize', updateCompactViewport);
            window.removeEventListener('orientationchange', updateCompactViewport);
        };
    }, []);

    useEffect(() => {
        if (isCompactViewport) {
            resetPosition();
        }
    }, [isCompactViewport, resetPosition]);

    const visibleParticipants = useMemo(() => participants.filter((participant) => {
        if (participant.isHost) return true;
        if (participant.odUserId === myUserId) return true;
        if (visibility === 'team' && myTeamId) {
            return participant.teamId === myTeamId;
        }
        return visibility === 'all';
    }), [participants, myTeamId, myUserId, visibility]);

    const groupedParticipants = useMemo(() => ({
        teams: teams
            .map((team) => ({
                team,
                members: visibleParticipants.filter((participant) => participant.teamId === team.id),
            }))
            .filter((group) => group.members.length > 0),
        unassigned: visibleParticipants.filter((participant) => !participant.teamId || !teams.some((team) => team.id === participant.teamId)),
    }), [teams, visibleParticipants]);

    const totalCount = visibleParticipants.length;

    useEffect(() => {
        if (!isOpen) return undefined;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    useEffect(() => {
        const handleResize = () => {
            if (isCompactViewport || !containerRef.current || !position) return;

            const width = containerRef.current.offsetWidth || PANEL_WIDTH;
            const height = containerRef.current.offsetHeight || 384;
            const maxX = window.innerWidth - width - VIEWPORT_PADDING;
            const maxY = window.innerHeight - height - VIEWPORT_PADDING;

            if (position.x > maxX || position.y > maxY) {
                setPosition({
                    x: Math.max(VIEWPORT_PADDING, Math.min(position.x, maxX)),
                    y: Math.max(VIEWPORT_PADDING, Math.min(position.y, maxY)),
                });
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [containerRef, isCompactViewport, position, setPosition]);

    const toggleSection = (sectionId: string) => {
        setCollapsedSections((previous) => {
            const next = new Set(previous);
            if (next.has(sectionId)) {
                next.delete(sectionId);
            } else {
                next.add(sectionId);
            }
            return next;
        });
    };

    if (!isOpen || visibility === 'none') return null;

    const renderParticipant = (participant: Participant, team?: Team) => {
        const isMe = participant.odUserId === myUserId;
        const displayTeam = team || teams.find((entry) => entry.id === participant.teamId);

        return (
            <div
                key={participant.odUserId}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                    isMe ? 'bg-blue-500/10 border border-blue-500/20' : 'hover:bg-white/5'
                }`}
            >
                <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0 shadow-sm"
                    style={{ backgroundColor: displayTeam?.color || '#6b7280' }}
                >
                    {participant.displayName.charAt(0).toUpperCase()}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                        <span className="text-sm text-white truncate" title={participant.displayName}>
                            {participant.displayName}
                        </span>
                        {participant.isHost ? (
                            <span className="text-[9px] px-1.5 py-0.5 bg-amber-500/20 text-amber-400 rounded font-semibold uppercase tracking-wide flex-shrink-0">
                                Presenter
                            </span>
                        ) : null}
                        {isMe && !participant.isHost ? (
                            <span className="text-[9px] px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded font-semibold uppercase tracking-wide flex-shrink-0">
                                You
                            </span>
                        ) : null}
                    </div>
                </div>

                {isMe && allowTeamSwitch && onRequestTeamChange && teams.length > 0 ? (
                    <select
                        value={myTeamId || ''}
                        onChange={(event) => onRequestTeamChange(event.target.value)}
                        onClick={(event) => event.stopPropagation()}
                        className="text-[10px] bg-white/10 border border-white/10 rounded px-1.5 py-1 text-gray-300 hover:bg-white/20 transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500/50"
                        aria-label="Select team"
                    >
                        <option value="">No Team</option>
                        {teams.map((teamOption) => (
                            <option key={teamOption.id} value={teamOption.id}>{teamOption.name}</option>
                        ))}
                    </select>
                ) : null}
            </div>
        );
    };

    const renderTeamSection = (team: Team, members: Participant[]) => {
        const isCollapsed = collapsedSections.has(team.id);

        return (
            <div key={team.id} className="mb-1">
                <button
                    type="button"
                    onClick={() => toggleSection(team.id)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                    aria-expanded={!isCollapsed}
                    aria-controls={`viewer-team-${team.id}`}
                >
                    <div
                        className="w-3 h-3 rounded-full flex-shrink-0"
                        style={{ backgroundColor: team.color }}
                    />
                    <span className="text-xs font-semibold text-gray-300 uppercase tracking-wide flex-1 text-left">
                        {team.name}
                    </span>
                    <span className="text-[10px] text-gray-500 mr-1">
                        {members.length}
                    </span>
                    {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                    ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                    )}
                </button>

                {!isCollapsed ? (
                    <div id={`viewer-team-${team.id}`} className="ml-2 pl-2 border-l border-white/5 space-y-0.5 mt-0.5">
                        {members.map((member) => renderParticipant(member, team))}
                    </div>
                ) : null}
            </div>
        );
    };

    return (
        <div
            ref={containerRef}
            role="dialog"
            aria-modal={isCompactViewport ? 'true' : 'false'}
            aria-label="Connected viewers"
            className={`fixed z-[1100] flex flex-col bg-[#1a1a1c]/95 backdrop-blur-md border border-white/10 shadow-2xl ${
                isCompactViewport
                    ? 'left-[var(--safe-left)] right-[var(--safe-right)] bottom-[var(--safe-bottom)] max-w-none rounded-t-2xl border-b-0'
                    : 'w-72 rounded-xl max-h-96'
            } ${
                isDragging ? 'ring-2 ring-blue-500/30' : ''
            }`}
            style={isCompactViewport
                ? {
                    top: 'auto',
                    height: COMPACT_PANEL_HEIGHT,
                }
                : {
                    left: position?.x ?? 20,
                    top: position?.y ?? 100,
                }}
        >
            <div
                {...dragHandleProps}
                className="flex items-center justify-between px-3 py-2.5 border-b border-white/10 select-none"
            >
                <div className="flex items-center gap-2 min-w-0">
                    <GripVertical className="w-4 h-4 text-gray-600 flex-shrink-0" />
                    <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span className="text-sm font-medium text-white">Users</span>
                    <span className="text-xs text-gray-500 bg-white/5 px-1.5 py-0.5 rounded">
                        {totalCount}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="p-1 rounded text-gray-400 hover:text-white hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                    onMouseDown={(event) => event.stopPropagation()}
                    aria-label="Close viewer list"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>

            <div className="px-3 py-2 border-b border-white/5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[10px] uppercase tracking-wide text-gray-400">
                    {visibility === 'team' ? 'Team visibility' : 'All viewers'}
                </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {visibleParticipants.length === 0 ? (
                    <div className="text-center py-6 text-xs text-gray-500">
                        <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        No users connected
                    </div>
                ) : teams.length === 0 ? (
                    <div className="space-y-0.5">
                        {visibleParticipants.map((member) => renderParticipant(member))}
                    </div>
                ) : (
                    <>
                        {groupedParticipants.teams.map(({ team, members }) => renderTeamSection(team, members))}

                        {groupedParticipants.unassigned.length > 0 ? (
                            <div className="mb-1">
                                <button
                                    type="button"
                                    onClick={() => toggleSection('unassigned')}
                                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                    aria-expanded={!collapsedSections.has('unassigned')}
                                    aria-controls="viewer-team-unassigned"
                                >
                                    <UserMinus className="w-3 h-3 text-gray-500 flex-shrink-0" />
                                    <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide flex-1 text-left">
                                        Unassigned
                                    </span>
                                    <span className="text-[10px] text-gray-500 mr-1">
                                        {groupedParticipants.unassigned.length}
                                    </span>
                                    {collapsedSections.has('unassigned') ? (
                                        <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                                    ) : (
                                        <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                                    )}
                                </button>

                                {!collapsedSections.has('unassigned') ? (
                                    <div id="viewer-team-unassigned" className="ml-2 pl-2 border-l border-white/5 space-y-0.5 mt-0.5">
                                        {groupedParticipants.unassigned.map((member) => renderParticipant(member))}
                                    </div>
                                ) : null}
                            </div>
                        ) : null}
                    </>
                )}
            </div>
        </div>
    );
};

export default ViewerListPanel;
