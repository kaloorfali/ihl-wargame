import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { GripVertical, HelpCircle, MapPin, MessageSquare, Minus, Radio, Users } from 'lucide-react';
import type { ChatMessage, Position, PresenterSettings } from '../../types';
import { useDraggable } from '../../hooks/useDraggable';

const ChatPanel = lazy(() => import('../ChatPanel'));
const ViewerListPanel = lazy(() => import('../ViewerListPanel'));

interface Participant {
    odUserId: string;
    displayName: string;
    isHost: boolean;
    teamId?: string;
    teamColor?: string;
}

interface PresenterOverlayProps {
    isPresenting: boolean;
    presenterConnected: boolean;
    isLivePresentation: boolean;
    leftOpen: boolean;
    rightOpen: boolean;
    bottomOpen: boolean;
    clampedLeftWidth: number;
    clampedRightWidth: number;
    clampedBottomHeight: number;
    presenterChatMessages: ChatMessage[];
    presenterParticipants: Participant[];
    presenterSettings: PresenterSettings;
    presenterAnnotationMode: 'mark' | 'question' | null;
    setPresenterAnnotationMode: React.Dispatch<React.SetStateAction<'mark' | 'question' | null>>;
    sendChatMessage: (message: ChatMessage) => void;
    removeChatMessage: (messageId: string) => void;
    clearChat: () => void;
    userId: string;
    viewerName: string;
    presenterPendingQuestionPos: Position | null;
    presenterQuestionMessage: string;
    setPresenterQuestionMessage: (message: string) => void;
    onPresenterQuestionSubmit: () => void;
    onPresenterQuestionCancel: () => void;
}

interface PresenterToolbarButtonProps {
    active?: boolean;
    badge?: string | null;
    controls?: string;
    icon: React.ReactNode;
    label: string;
    onClick: () => void;
}

const toolbarButtonClass = 'p-2.5 rounded-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70';

function PresenterToolbarButton({
    active = false,
    badge,
    controls,
    icon,
    label,
    onClick,
}: PresenterToolbarButtonProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            aria-pressed={active}
            aria-controls={controls}
            title={label}
            className={`${toolbarButtonClass} relative ${
                active ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-white/10'
            }`}
        >
            {icon}
            {badge ? (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-red-500 rounded-full text-[9px] font-bold flex items-center justify-center text-white">
                    {badge}
                </span>
            ) : null}
        </button>
    );
}

function PresenterStatusChip({
    children,
    tone = 'default',
}: {
    children: React.ReactNode;
    tone?: 'default' | 'live' | 'waiting';
}) {
    const toneClass = tone === 'live'
        ? 'bg-green-500/10 text-green-300'
        : tone === 'waiting'
            ? 'bg-yellow-500/10 text-yellow-300'
            : 'bg-white/5 text-gray-300';

    return (
        <div className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${toneClass}`}>
            {children}
        </div>
    );
}

const PresenterOverlay: React.FC<PresenterOverlayProps> = ({
    isPresenting,
    presenterConnected,
    isLivePresentation,
    leftOpen,
    rightOpen,
    bottomOpen,
    clampedLeftWidth,
    clampedRightWidth,
    clampedBottomHeight,
    presenterChatMessages,
    presenterParticipants,
    presenterSettings,
    presenterAnnotationMode,
    setPresenterAnnotationMode,
    sendChatMessage,
    removeChatMessage,
    clearChat,
    userId,
    viewerName,
    presenterPendingQuestionPos,
    presenterQuestionMessage,
    setPresenterQuestionMessage,
    onPresenterQuestionSubmit,
    onPresenterQuestionCancel,
}) => {
    const [presenterShowChat, setPresenterShowChat] = useState(false);
    const [presenterShowViewerList, setPresenterShowViewerList] = useState(false);
    const [presenterToolbarMinimized, setPresenterToolbarMinimized] = useState(false);

    const viewerCount = useMemo(
        () => presenterParticipants.filter((participant) => !participant.isHost).length,
        [presenterParticipants]
    );
    const chatNotificationCount = presenterChatMessages.length;
    const compactChatBadge = chatNotificationCount > 0 ? (chatNotificationCount > 99 ? '99+' : `${chatNotificationCount}`) : null;
    const compactViewerBadge = viewerCount > 0 ? (viewerCount > 99 ? '99+' : `${viewerCount}`) : null;

    const presenterToolbarDefaultStyle = useMemo<React.CSSProperties>(() => ({
        right: `calc(${(rightOpen ? clampedRightWidth + 16 : 16)}px + var(--safe-right))`,
        bottom: `calc(${(bottomOpen ? clampedBottomHeight + 24 : 48)}px + var(--safe-bottom))`,
    }), [rightOpen, clampedRightWidth, bottomOpen, clampedBottomHeight]);

    const {
        containerRef: presenterToolbarRef,
        handleProps: presenterToolbarHandleProps,
        isDragging: isPresenterToolbarDragging,
        position: presenterToolbarPosition,
        setPosition: setPresenterToolbarPosition,
    } = useDraggable({
        enabled: isPresenting,
        clampToViewport: true,
        viewportPadding: 8,
    });

    const clampPresenterToolbarPosition = useCallback(() => {
        if (!presenterToolbarRef.current || !presenterToolbarPosition) return;

        const rect = presenterToolbarRef.current.getBoundingClientRect();
        const padding = 12;
        const minX = (leftOpen ? clampedLeftWidth : 0) + padding;
        const maxX = Math.max(minX, window.innerWidth - rect.width - (rightOpen ? clampedRightWidth : 0) - padding);
        const minY = padding;
        const maxY = Math.max(minY, window.innerHeight - rect.height - (bottomOpen ? clampedBottomHeight : 0) - padding);

        const nextX = Math.max(minX, Math.min(maxX, presenterToolbarPosition.x));
        const nextY = Math.max(minY, Math.min(maxY, presenterToolbarPosition.y));

        if (nextX !== presenterToolbarPosition.x || nextY !== presenterToolbarPosition.y) {
            setPresenterToolbarPosition({ x: nextX, y: nextY });
        }
    }, [
        presenterToolbarPosition,
        setPresenterToolbarPosition,
        leftOpen,
        rightOpen,
        bottomOpen,
        clampedLeftWidth,
        clampedRightWidth,
        clampedBottomHeight,
        presenterToolbarRef,
    ]);

    useEffect(() => {
        clampPresenterToolbarPosition();
    }, [clampPresenterToolbarPosition]);

    useEffect(() => {
        window.addEventListener('resize', clampPresenterToolbarPosition);
        return () => window.removeEventListener('resize', clampPresenterToolbarPosition);
    }, [clampPresenterToolbarPosition]);

    useEffect(() => {
        if (!isPresenting) {
            setPresenterShowChat(false);
            setPresenterShowViewerList(false);
            setPresenterToolbarMinimized(false);
        }
    }, [isPresenting]);

    useEffect(() => {
        if (!isPresenting) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;

            if (presenterPendingQuestionPos) {
                onPresenterQuestionCancel();
                return;
            }

            if (presenterShowChat) {
                setPresenterShowChat(false);
            }

            if (presenterShowViewerList) {
                setPresenterShowViewerList(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        isPresenting,
        presenterPendingQuestionPos,
        presenterShowChat,
        presenterShowViewerList,
        onPresenterQuestionCancel,
    ]);

    if (!isPresenting) {
        return null;
    }

    return (
        <>
            {presenterToolbarMinimized ? (
                <button
                    type="button"
                    onClick={() => setPresenterToolbarMinimized(false)}
                    className="fixed z-[1000] top-16 min-w-10 h-10 bg-[#1a1a1c]/90 backdrop-blur-sm border border-white/10 rounded-xl flex items-center justify-center text-gray-300 hover:text-white hover:bg-white/10 transition-all shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                    style={{
                        left: `calc(${leftOpen ? clampedLeftWidth + 24 : 16}px + var(--safe-left))`,
                        top: 'calc(56px + var(--safe-top))',
                    }}
                    title="Show presenter tools"
                    aria-label={`Show presenter tools${compactChatBadge ? `, ${compactChatBadge} chat messages` : ''}${compactViewerBadge ? `, ${compactViewerBadge} viewers connected` : ''}`}
                >
                    <GripVertical className="w-4 h-4" />
                    {compactChatBadge ? (
                        <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 bg-red-500 rounded-full text-[10px] font-bold flex items-center justify-center text-white">
                            {compactChatBadge}
                        </span>
                    ) : null}
                    {compactViewerBadge ? (
                        <span className="absolute -bottom-1 -right-1 min-w-4 h-4 px-1 bg-green-500 rounded-full text-[9px] font-bold flex items-center justify-center text-white">
                            {compactViewerBadge}
                        </span>
                    ) : null}
                </button>
            ) : (
                <div
                    ref={presenterToolbarRef}
                    role="toolbar"
                    aria-label="Presenter tools"
                    className={`fixed z-[1000] bg-[#1a1a1c]/90 backdrop-blur-sm border border-white/10 rounded-xl p-1 flex items-center gap-1 shadow-xl transition-shadow duration-200 ${
                        isPresenterToolbarDragging ? 'ring-1 ring-blue-500/50 shadow-[0_10px_40px_rgba(59,130,246,0.25)]' : ''
                    }`}
                    style={{
                        ...(presenterToolbarPosition
                            ? { left: `${presenterToolbarPosition.x}px`, top: `${presenterToolbarPosition.y}px`, right: 'auto', bottom: 'auto' }
                            : presenterToolbarDefaultStyle),
                        maxWidth: 'calc(100vw - var(--safe-left) - var(--safe-right) - 16px)',
                    }}
                >
                    <div
                        {...presenterToolbarHandleProps}
                        className="px-1 py-2 text-gray-500 hover:text-gray-300 transition-colors"
                        title="Drag to move"
                        aria-label="Drag presenter toolbar"
                    >
                        <GripVertical className="w-4 h-4" />
                    </div>

                    <PresenterToolbarButton
                        active={presenterAnnotationMode === 'mark'}
                        icon={<MapPin className="w-5 h-5" />}
                        label="Mark a point"
                        onClick={() => setPresenterAnnotationMode(presenterAnnotationMode === 'mark' ? null : 'mark')}
                    />

                    <PresenterToolbarButton
                        active={presenterAnnotationMode === 'question'}
                        icon={<HelpCircle className="w-5 h-5" />}
                        label="Mark a question"
                        onClick={() => setPresenterAnnotationMode(presenterAnnotationMode === 'question' ? null : 'question')}
                    />

                    <div className="w-px h-6 bg-white/10 mx-0.5 self-center" />

                    <PresenterToolbarButton
                        active={presenterShowChat}
                        badge={!presenterShowChat ? compactChatBadge : null}
                        controls="presenter-chat-panel"
                        icon={<MessageSquare className="w-5 h-5" />}
                        label="Open presenter chat"
                        onClick={() => setPresenterShowChat((previous) => !previous)}
                    />

                    <div className="w-px h-6 bg-white/10 mx-0.5 self-center" />

                    <PresenterToolbarButton
                        active={presenterShowViewerList}
                        badge={compactViewerBadge}
                        controls="presenter-viewer-panel"
                        icon={<Users className="w-5 h-5" />}
                        label="Open connected viewers"
                        onClick={() => setPresenterShowViewerList((previous) => !previous)}
                    />

                    <div className="w-px h-6 bg-white/10 mx-0.5 self-center" />

                    <button
                        type="button"
                        onClick={() => setPresenterToolbarMinimized(true)}
                        className={`${toolbarButtonClass} text-gray-400 hover:text-gray-200 hover:bg-white/10`}
                        title="Minimize"
                        aria-label="Minimize presenter toolbar"
                    >
                        <Minus className="w-5 h-5" />
                    </button>
                </div>
            )}

            {presenterConnected ? (
                <div
                    className="fixed left-0 right-0 z-[1000] flex items-center justify-center pointer-events-none px-[calc(var(--safe-left)+0.75rem)] sm:px-4"
                    style={{ top: 'calc(48px + var(--safe-top))' }}
                >
                    <div
                        className="bg-[#1a1a1c]/90 backdrop-blur-sm text-white px-3 sm:px-4 py-2 rounded-b-xl border border-t-0 border-white/10 flex flex-wrap items-center justify-center gap-2 sm:gap-3 shadow-lg"
                        aria-live="polite"
                    >
                        <PresenterStatusChip>
                            <Radio className="w-3.5 h-3.5 text-red-400" />
                            <span>Presenter View</span>
                        </PresenterStatusChip>
                        <PresenterStatusChip tone={isLivePresentation ? 'live' : 'waiting'}>
                            <span className={`w-2 h-2 rounded-full ${isLivePresentation ? 'bg-green-500 animate-pulse' : 'bg-yellow-500'}`} />
                            <span>{isLivePresentation ? 'Live' : 'Waiting'}</span>
                        </PresenterStatusChip>
                        <PresenterStatusChip>
                            <Users className="w-3.5 h-3.5 text-gray-400" />
                            <span>{viewerCount} viewer{viewerCount === 1 ? '' : 's'}</span>
                        </PresenterStatusChip>
                    </div>
                </div>
            ) : null}

            <Suspense fallback={null}>
                {presenterShowChat ? (
                    <ChatPanel
                        isOpen={presenterShowChat}
                        onClose={() => setPresenterShowChat(false)}
                        messages={presenterChatMessages}
                        onSendMessage={sendChatMessage}
                        onRemoveMessage={removeChatMessage}
                        onClearChat={clearChat}
                        viewerId={userId}
                        viewerName={viewerName}
                        chatSettings={presenterSettings.chatSettings}
                        isHost={true}
                        participants={presenterParticipants}
                        teams={presenterSettings.teamSettings.teams}
                    />
                ) : null}
            </Suspense>

            <Suspense fallback={null}>
                {presenterShowViewerList ? (
                    <ViewerListPanel
                        isOpen={presenterShowViewerList}
                        onClose={() => setPresenterShowViewerList(false)}
                        participants={presenterParticipants}
                        teams={presenterSettings.teamSettings.teams}
                        myUserId={userId}
                        visibility="all"
                    />
                ) : null}
            </Suspense>

            {presenterPendingQuestionPos ? (
                <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
                    <div
                        className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-5 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh]"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="presenter-question-title"
                        aria-describedby="presenter-question-description"
                    >
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center">
                                <HelpCircle className="w-5 h-5 text-blue-400" />
                            </div>
                            <div>
                                <h3 id="presenter-question-title" className="text-white font-semibold">Add Question</h3>
                            </div>
                        </div>
                        <textarea
                            value={presenterQuestionMessage}
                            onChange={(event) => setPresenterQuestionMessage(event.target.value)}
                            placeholder="Type your question here (optional)..."
                            className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 text-sm resize-none mb-4 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/20"
                            rows={3}
                            autoFocus
                            onKeyDown={(event) => {
                                if (event.key === 'Enter' && !event.shiftKey) {
                                    event.preventDefault();
                                    onPresenterQuestionSubmit();
                                }
                            }}
                        />
                        <div className="flex flex-col-reverse gap-2 min-[420px]:flex-row">
                            <button
                                type="button"
                                onClick={onPresenterQuestionCancel}
                                className="flex-1 py-2 px-4 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={onPresenterQuestionSubmit}
                                className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                            >
                                Place Mark
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </>
    );
};

export default React.memo(PresenterOverlay);
