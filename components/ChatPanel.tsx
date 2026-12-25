import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { X, Send, MessageSquare, GripVertical, ChevronDown, Users, Globe, Lock } from 'lucide-react';
import type { ChatMessage, ChatSettings, AnnotationVisibility, Team } from '../types';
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

interface ChatPanelProps {
    isOpen: boolean;
    onClose: () => void;
    messages: ChatMessage[];
    onSendMessage: (message: ChatMessage) => void;
    onRemoveMessage?: (messageId: string) => void;
    onClearChat?: () => void;
    viewerId: string;
    viewerName: string;
    teamId?: string;
    teamColor?: string;
    chatSettings: ChatSettings;
    isHost?: boolean;
    participants?: Participant[];
    teams?: Team[];
}

const formatTimestamp = (timestamp: number): string => {
    const now = Date.now();
    const diff = now - timestamp;

    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;

    return new Date(timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
    });
};

const MIN_HEIGHT = 200;
const DEFAULT_MAX_HEIGHT = 500;
const DEFAULT_HEIGHT = 350;
const PANEL_WIDTH = 320;
const VIEWPORT_PADDING = 8;
const COMPACT_PANEL_HEIGHT = 'min(72dvh, calc(100dvh - var(--safe-top) - var(--safe-bottom) - 64px))';

interface ChatMessageRowProps {
    message: ChatMessage;
    viewerId: string;
    isHost: boolean;
    onRemoveMessage?: (messageId: string) => void;
    getDisplayName: (message: ChatMessage) => string;
    getSenderRole: (message: ChatMessage) => 'Presenter' | 'Audience member';
    getSenderTeam: (message: ChatMessage) => { name?: string; color?: string };
    getTeamName: (id?: string) => string | undefined;
    timestampLabel: string;
}

const ChatMessageRow = React.memo<ChatMessageRowProps>(({
    message,
    viewerId,
    isHost,
    onRemoveMessage,
    getDisplayName,
    getSenderRole,
    getSenderTeam,
    getTeamName,
    timestampLabel,
}) => {
    const isOwn = message.viewerId === viewerId;
    const senderTeam = getSenderTeam(message);
    const senderRole = getSenderRole(message);
    const messageColor = senderTeam.color || '#6b7280';

    return (
        <div className={`group relative ${isOwn ? 'ml-4' : 'mr-4'}`}>
            <div className={`p-2 rounded-lg ${isOwn ? 'bg-white/10' : 'bg-white/5'}`}>
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                    <div
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: messageColor }}
                    />
                    <span className="text-xs font-medium text-gray-300 truncate">
                        {getDisplayName(message)}
                    </span>
                    <span className={`text-[10px] rounded px-1 py-0.5 leading-none ${
                        senderRole === 'Presenter'
                            ? 'bg-amber-500/10 text-amber-300'
                            : 'bg-sky-500/10 text-sky-300'
                    }`}>
                        {senderRole}
                    </span>
                    {senderTeam.name ? (
                        <span className="text-[10px] text-gray-400">
                            {senderTeam.name}
                        </span>
                    ) : null}
                    {message.targetTeamId && isHost ? (
                        <span className="text-[10px] text-amber-400 flex items-center gap-0.5">
                            <span>-&gt;</span>
                            <span>{getTeamName(message.targetTeamId)}</span>
                        </span>
                    ) : null}
                    {message.visible === 'team' && !message.targetTeamId ? (
                        <span className="text-[10px] text-blue-400/70">(team)</span>
                    ) : null}
                    {message.visible === 'presenter' ? (
                        <span className="text-[10px] text-blue-400/70">(presenter only)</span>
                    ) : null}
                    <span className="text-[10px] text-gray-600 ml-auto flex-shrink-0">
                        {timestampLabel}
                    </span>
                </div>
                <p className="text-xs text-gray-200 leading-relaxed break-words pl-3.5">
                    {message.message}
                </p>
            </div>

            {isOwn && onRemoveMessage ? (
                <button
                    type="button"
                    onClick={() => onRemoveMessage(message.id)}
                    className="absolute -right-1 -top-1 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-red-500/80 text-white transition-opacity focus:outline-none focus:opacity-100 focus-visible:ring-2 focus-visible:ring-red-300/70"
                    title="Remove message"
                    aria-label="Remove message"
                >
                    <X className="w-3 h-3" />
                </button>
            ) : null}
        </div>
    );
});

const ChatPanel: React.FC<ChatPanelProps> = ({
    isOpen,
    onClose,
    messages,
    onSendMessage,
    onRemoveMessage,
    onClearChat,
    viewerId,
    viewerName,
    teamId,
    teamColor,
    chatSettings,
    isHost = false,
    participants = [],
    teams = [],
}) => {
    const [inputValue, setInputValue] = useState('');
    const [visibility, setVisibility] = useState<AnnotationVisibility>(chatSettings.defaultVisibility);
    const [selectedTeamId, setTargetTeamId] = useState<string | null>(null);
    // A team can be removed while it is selected. A message to it would reach nobody.
    const targetTeamId = teams.some((team) => team.id === selectedTeamId) ? selectedTeamId : null;
    const [showVisibilityMenu, setShowVisibilityMenu] = useState(false);
    const [isCompactViewport, setIsCompactViewport] = useState(() => safeWindow.innerWidth < MOBILE_BREAKPOINT);

    useEffect(() => {
        if (!isHost) {
            setVisibility(chatSettings.defaultVisibility);
        }
    }, [chatSettings.defaultVisibility, isHost]);

    const participantMap = useMemo(() => {
        const map = new Map<string, Participant>();
        for (const participant of participants) {
            map.set(participant.odUserId, participant);
        }
        return map;
    }, [participants]);

    const getTeamName = useCallback((id?: string): string | undefined => {
        if (!id) return undefined;
        return teams.find((team) => team.id === id)?.name;
    }, [teams]);

    const getTeamColor = useCallback((id?: string): string | undefined => {
        if (!id) return undefined;
        return teams.find((team) => team.id === id)?.color;
    }, [teams]);

    const getDisplayName = useCallback((message: ChatMessage): string => {
        if (message.viewerId === viewerId) {
            return viewerName;
        }

        return participantMap.get(message.viewerId)?.displayName || message.viewerName;
    }, [viewerId, viewerName, participantMap]);

    const getSenderRole = useCallback((message: ChatMessage): 'Presenter' | 'Audience member' => {
        if (message.isPresenter || participantMap.get(message.viewerId)?.isHost) {
            return 'Presenter';
        }

        if (message.viewerId === viewerId && isHost) {
            return 'Presenter';
        }

        return 'Audience member';
    }, [isHost, participantMap, viewerId]);

    const getSenderTeam = useCallback((message: ChatMessage): { name?: string; color?: string } => {
        const participant = participantMap.get(message.viewerId);
        const senderTeamId = message.teamId || (message.viewerId === viewerId ? teamId : participant?.teamId);
        const currentViewerTeamColor = message.viewerId === viewerId && senderTeamId && senderTeamId === teamId
            ? teamColor
            : undefined;
        const participantTeamColor = participant && senderTeamId && participant.teamId === senderTeamId
            ? participant.teamColor
            : undefined;

        return {
            name: message.teamName || getTeamName(senderTeamId),
            color: message.teamColor || currentViewerTeamColor || participantTeamColor || getTeamColor(senderTeamId),
        };
    }, [getTeamColor, getTeamName, participantMap, teamColor, teamId, viewerId]);

    const visibleMessages = useMemo(() => {
        const filtered = messages.filter((message) => {
            if (isHost) {
                return true;
            }

            if (message.viewerId === viewerId) {
                return true;
            }

            if (message.targetTeamId) {
                return Boolean(teamId && message.targetTeamId === teamId);
            }

            if (message.visible === 'all') return true;
            if (message.visible === 'team') return Boolean(teamId && message.teamId === teamId);

            return false;
        });

        const seenIds = new Set<string>();
        return filtered.filter((message) => {
            if (seenIds.has(message.id)) return false;
            seenIds.add(message.id);
            return true;
        });
    }, [messages, isHost, teamId, viewerId]);

    const ownMessageCount = useMemo(
        () => messages.filter((message) => message.viewerId === viewerId).length,
        [messages, viewerId]
    );
    const canSendMore = isHost || ownMessageCount < chatSettings.maxMessagesPerViewer;

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const visibilityMenuRef = useRef<HTMLDivElement>(null);

    const {
        containerRef: panelRef,
        handleProps: dragHandleProps,
        isDragging,
        position,
        resetPosition,
        setPosition,
    } = useDraggable({
        initialPosition: {
            x: Math.max(VIEWPORT_PADDING, Math.min(safeWindow.innerWidth - 340, safeWindow.innerWidth - 328)),
            y: Math.max(VIEWPORT_PADDING, Math.min(safeWindow.innerHeight - 450, safeWindow.innerHeight - 208)),
        },
        enabled: !isCompactViewport,
        clampToViewport: true,
        viewportPadding: VIEWPORT_PADDING,
    });

    const [height, setHeight] = useState(DEFAULT_HEIGHT);
    const [maxHeight, setMaxHeight] = useState(Math.min(DEFAULT_MAX_HEIGHT, safeWindow.innerHeight - 100));
    const [isResizing, setIsResizing] = useState(false);
    const resizeStartRef = useRef({ y: 0, height: 0 });
    const resizeFrameRef = useRef<number | null>(null);
    const pendingResizeHeightRef = useRef<number | null>(null);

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

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [visibleMessages]);

    useEffect(() => {
        if (!isOpen) {
            setShowVisibilityMenu(false);
            return;
        }

        const timeout = window.setTimeout(() => inputRef.current?.focus(), 100);
        return () => window.clearTimeout(timeout);
    }, [isOpen]);

    useEffect(() => {
        if (!showVisibilityMenu) return undefined;

        const handleClickOutside = (event: MouseEvent) => {
            if (visibilityMenuRef.current && !visibilityMenuRef.current.contains(event.target as Node)) {
                setShowVisibilityMenu(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showVisibilityMenu]);

    useEffect(() => {
        const updateMaxHeight = () => {
            if (isCompactViewport) return;
            const newMaxHeight = Math.min(DEFAULT_MAX_HEIGHT, window.innerHeight - 100);
            setMaxHeight(newMaxHeight);
            if (height > newMaxHeight) {
                setHeight(newMaxHeight);
            }
        };

        window.addEventListener('resize', updateMaxHeight);
        return () => window.removeEventListener('resize', updateMaxHeight);
    }, [height, isCompactViewport]);

    useEffect(() => {
        const handleResize = () => {
            if (isCompactViewport || !panelRef.current || !position) return;

            const width = panelRef.current.offsetWidth || PANEL_WIDTH;
            const panelHeight = panelRef.current.offsetHeight || DEFAULT_HEIGHT;
            const maxX = window.innerWidth - width - VIEWPORT_PADDING;
            const maxY = window.innerHeight - panelHeight - VIEWPORT_PADDING;

            if (position.x > maxX || position.y > maxY) {
                setPosition({
                    x: Math.max(VIEWPORT_PADDING, Math.min(position.x, maxX)),
                    y: Math.max(VIEWPORT_PADDING, Math.min(position.y, maxY)),
                });
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [isCompactViewport, panelRef, position, setPosition]);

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

    const handleResizeStart = useCallback((event: React.MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        setIsResizing(true);
        if (panelRef.current) {
            panelRef.current.style.willChange = 'height';
        }
        resizeStartRef.current = {
            y: event.clientY,
            height,
        };
    }, [height, panelRef]);

    const handleResize = useCallback((event: MouseEvent) => {
        if (!isResizing) return;
        const deltaY = resizeStartRef.current.y - event.clientY;
        const nextHeight = Math.max(MIN_HEIGHT, Math.min(maxHeight, resizeStartRef.current.height + deltaY));
        pendingResizeHeightRef.current = nextHeight;
        if (resizeFrameRef.current !== null) return;

        resizeFrameRef.current = window.requestAnimationFrame(() => {
            resizeFrameRef.current = null;
            if (pendingResizeHeightRef.current !== null && panelRef.current) {
                panelRef.current.style.height = `${pendingResizeHeightRef.current}px`;
            }
        });
    }, [isResizing, maxHeight, panelRef]);

    const handleResizeEnd = useCallback(() => {
        if (resizeFrameRef.current !== null) {
            window.cancelAnimationFrame(resizeFrameRef.current);
            resizeFrameRef.current = null;
        }
        const finalHeight = pendingResizeHeightRef.current;
        pendingResizeHeightRef.current = null;
        if (finalHeight !== null) {
            if (panelRef.current) {
                panelRef.current.style.height = `${finalHeight}px`;
            }
            setHeight(finalHeight);
        }
        if (panelRef.current) {
            panelRef.current.style.willChange = '';
        }
        setIsResizing(false);
    }, [panelRef]);

    useEffect(() => {
        if (!isResizing) return undefined;

        window.addEventListener('mousemove', handleResize);
        window.addEventListener('mouseup', handleResizeEnd);
        return () => {
            window.removeEventListener('mousemove', handleResize);
            window.removeEventListener('mouseup', handleResizeEnd);
        };
    }, [isResizing, handleResize, handleResizeEnd]);

    useEffect(() => () => {
        if (resizeFrameRef.current !== null) {
            window.cancelAnimationFrame(resizeFrameRef.current);
        }
    }, []);

    const handleSend = useCallback(() => {
        if (!inputValue.trim() || !chatSettings.enabled) return;

        const message: ChatMessage = {
            id: `chat-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            viewerId,
            viewerName,
            teamId,
            teamColor,
            teamName: getTeamName(teamId),
            isPresenter: isHost,
            message: inputValue.trim(),
            timestamp: Date.now(),
            visible: visibility,
            targetTeamId: isHost && targetTeamId ? targetTeamId : undefined,
        };

        onSendMessage(message);
        setInputValue('');
    }, [
        chatSettings.enabled,
        getTeamName,
        inputValue,
        isHost,
        onSendMessage,
        targetTeamId,
        teamColor,
        teamId,
        viewerId,
        viewerName,
        visibility,
    ]);

    const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            handleSend();
        }
    }, [handleSend]);

    const getVisibilityLabel = (): string => {
        if (isHost && targetTeamId) {
            return getTeamName(targetTeamId) || 'Team';
        }
        if (visibility === 'team') return 'Team Only';
        if (visibility === 'presenter') return 'Presenter Only';
        return 'All';
    };

    const getVisibilityColor = (): string => {
        if (isHost && targetTeamId) {
            return teams.find((team) => team.id === targetTeamId)?.color || '#6b7280';
        }
        if (visibility === 'team' && teamColor) return teamColor;
        return '#3b82f6';
    };

    const handleVisibilitySelect = (type: 'all' | 'team' | string) => {
        if (type === 'all') {
            setVisibility('all');
            setTargetTeamId(null);
        } else if (type === 'team' || type === 'presenter') {
            setVisibility(type);
            setTargetTeamId(null);
        } else {
            setVisibility('all');
            setTargetTeamId(type);
        }

        setShowVisibilityMenu(false);
    };

    if (!isOpen) return null;

    return (
        <div
            ref={panelRef}
            role="dialog"
            aria-modal={isCompactViewport ? 'true' : 'false'}
            aria-label={isHost ? 'Presenter chat' : 'Chat'}
            className={`fixed z-[1100] [contain:layout] flex flex-col bg-[#1a1a1c]/95 backdrop-blur-md border border-white/10 shadow-2xl ${
                isCompactViewport
                    ? 'left-[var(--safe-left)] right-[var(--safe-right)] bottom-[var(--safe-bottom)] max-w-none rounded-t-2xl border-b-0'
                    : 'w-80 max-w-[calc(100vw-16px)] rounded-xl'
            } ${
                isDragging ? 'ring-2 ring-blue-500/30' : ''
            }`}
            style={isCompactViewport
                ? {
                    top: 'auto',
                    height: COMPACT_PANEL_HEIGHT,
                }
                : {
                    left: position?.x ?? safeWindow.innerWidth - 340,
                    top: position?.y ?? safeWindow.innerHeight - 450,
                    height,
                }}
        >
            {!isCompactViewport ? (
                <div
                    className="absolute -top-1 left-1/2 -translate-x-1/2 w-16 h-2 cursor-ns-resize group"
                    onMouseDown={handleResizeStart}
                    data-resize-handle="true"
                    aria-hidden="true"
                >
                    <div className="w-full h-1 bg-white/10 rounded-full group-hover:bg-white/20 transition-colors mt-0.5" />
                </div>
            ) : null}

            <div
                {...dragHandleProps}
                className="flex items-center justify-between px-3 py-2.5 border-b border-white/10 select-none"
            >
                <div className="flex items-center gap-2 min-w-0">
                    <GripVertical className={`w-4 h-4 flex-shrink-0 ${isCompactViewport ? 'text-gray-600' : 'text-gray-500'}`} />
                    <MessageSquare className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span className="text-sm font-medium text-white">Chat</span>
                    <span className="text-xs text-gray-500">({visibleMessages.length})</span>
                </div>
                <div className="flex items-center gap-1">
                    {isHost && onClearChat ? (
                        <button
                            type="button"
                            onClick={onClearChat}
                            className="px-2 py-1 text-[10px] text-gray-400 hover:text-red-400 hover:bg-white/5 rounded transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60"
                            onMouseDown={(event) => event.stopPropagation()}
                            title="Clear all messages"
                            aria-label="Clear all chat messages"
                        >
                            Clear
                        </button>
                    ) : null}
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 rounded text-gray-400 hover:text-white hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                        onMouseDown={(event) => event.stopPropagation()}
                        aria-label="Close chat"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2" role="log" aria-live="polite">
                {visibleMessages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center py-8">
                        <MessageSquare className="w-8 h-8 text-gray-600 mb-2" />
                        <p className="text-xs text-gray-500">No messages yet</p>
                    </div>
                ) : (
                    visibleMessages.map((message) => (
                        <ChatMessageRow
                            key={message.id}
                            message={message}
                            viewerId={viewerId}
                            isHost={isHost}
                            onRemoveMessage={onRemoveMessage}
                            getDisplayName={getDisplayName}
                            getSenderRole={getSenderRole}
                            getSenderTeam={getSenderTeam}
                            getTeamName={getTeamName}
                            timestampLabel={formatTimestamp(message.timestamp)}
                        />
                    ))
                )}
                <div ref={messagesEndRef} />
            </div>

            <div className="p-2 border-t border-white/10">
                {!chatSettings.enabled ? (
                    <div className="text-center py-1.5">
                        <p className="text-xs text-gray-500">Chat disabled</p>
                    </div>
                ) : !canSendMore ? (
                    <div className="text-center py-1.5">
                        <p className="text-xs text-amber-500/80">Message limit reached</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <div className="relative" ref={visibilityMenuRef}>
                            <button
                                type="button"
                                onClick={() => setShowVisibilityMenu((previous) => !previous)}
                                className="flex items-center gap-1.5 px-2 py-1 text-[10px] bg-white/5 hover:bg-white/10 border border-white/10 rounded transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                aria-haspopup="menu"
                                aria-expanded={showVisibilityMenu}
                                aria-label={`Visibility: ${getVisibilityLabel()}`}
                            >
                                <div
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: getVisibilityColor() }}
                                />
                                <span className="text-gray-300">{getVisibilityLabel()}</span>
                                <ChevronDown className="w-3 h-3 text-gray-500" />
                            </button>

                            {showVisibilityMenu ? (
                                <div
                                    className="absolute bottom-full left-0 mb-1 w-40 bg-[#1a1a1c] border border-white/10 rounded-lg shadow-xl overflow-hidden z-10"
                                    role="menu"
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleVisibilitySelect('all')}
                                        className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-white/10 transition-colors ${
                                            visibility === 'all' && !targetTeamId ? 'bg-white/5 text-white' : 'text-gray-300'
                                        }`}
                                        role="menuitem"
                                    >
                                        <Globe className="w-3 h-3 text-blue-400" />
                                        <span>All</span>
                                    </button>

                                    {!isHost ? (
                                        <button
                                            type="button"
                                            onClick={() => handleVisibilitySelect('presenter')}
                                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-white/10 transition-colors ${
                                                visibility === 'presenter' ? 'bg-white/5 text-white' : 'text-gray-300'
                                            }`}
                                            role="menuitem"
                                        >
                                            <Lock className="w-3 h-3 text-gray-400" />
                                            <span>Presenter Only</span>
                                        </button>
                                    ) : null}

                                    {!isHost && teamId ? (
                                        <button
                                            type="button"
                                            onClick={() => handleVisibilitySelect('team')}
                                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-white/10 transition-colors ${
                                                visibility === 'team' ? 'bg-white/5 text-white' : 'text-gray-300'
                                            }`}
                                            role="menuitem"
                                        >
                                            <Users className="w-3 h-3" style={{ color: teamColor }} />
                                            <span>Team Only</span>
                                        </button>
                                    ) : null}

                                    {isHost && teams.length > 0 ? (
                                        <>
                                            <div className="h-px bg-white/10 my-1" />
                                            <div className="px-2 py-1">
                                                <span className="text-[10px] text-gray-500 uppercase tracking-wider">Send to Team</span>
                                            </div>
                                            {teams.map((team) => (
                                                <button
                                                    key={team.id}
                                                    type="button"
                                                    onClick={() => handleVisibilitySelect(team.id)}
                                                    className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-white/10 transition-colors ${
                                                        targetTeamId === team.id ? 'bg-white/5 text-white' : 'text-gray-300'
                                                    }`}
                                                    role="menuitem"
                                                >
                                                    <div
                                                        className="w-3 h-3 rounded-full"
                                                        style={{ backgroundColor: team.color }}
                                                    />
                                                    <span>{team.name}</span>
                                                </button>
                                            ))}
                                        </>
                                    ) : null}
                                </div>
                            ) : null}
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                ref={inputRef}
                                type="text"
                                value={inputValue}
                                onChange={(event) => setInputValue(event.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Type a message..."
                                maxLength={500}
                                className="flex-1 px-2.5 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/20 transition-colors"
                                aria-label="Chat message"
                            />
                            <button
                                type="button"
                                onClick={handleSend}
                                disabled={!inputValue.trim()}
                                className="p-1.5 rounded-lg bg-white/10 text-gray-400 hover:text-white hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                aria-label="Send message"
                            >
                                <Send className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ChatPanel;
