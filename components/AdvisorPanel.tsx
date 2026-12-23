import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, GripHorizontal, Info, ListChecks, Maximize2, Minimize2, Plug, RotateCcw, X } from 'lucide-react';
import { DEFAULT_AI_CONTROL_SETTINGS } from '../constants';
import { useDraggable } from '../hooks/useDraggable';
import type {
    AIActivityLogEntry,
    AIAdvisorMirrorState,
    AIControlPermissionMode,
    AIControlSettings,
    AITeacherPersona,
    LearnCard,
    LearnCardOption,
    LearnerAIAccessMode,
    LearnSessionState,
    McpEditLogEntry,
    Poll,
    ScenarioState,
    Slide,
    UiTheme,
} from '../types';
import { advanceLearnSession, buildScenarioLearnSession, restoreLearnSession } from './advisor/learnSession';

const ConnectAIModal = lazy(() => import('./ConnectAIModal'));

const MIN_PANEL_WIDTH = 360;
const MIN_PANEL_HEIGHT = 420;
const MAP_PADDING = 16;
const COLLAPSED_LAUNCHER_SIZE = 36;
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const ACTIVITY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const sessionStorageKey = (slideId: string) => `ihl-learn-session-${slideId}`;

const readStoredSession = (slideId: string): LearnSessionState | null => {
    try {
        const raw = window.localStorage.getItem(sessionStorageKey(slideId));
        if (!raw) return null;
        const stored = JSON.parse(raw) as { savedAt?: number; session?: unknown };
        if (Date.now() - (stored.savedAt ?? 0) > SESSION_MAX_AGE_MS) return null;
        return restoreLearnSession(stored.session);
    } catch {
        return null;
    }
};

const isSameExercise = (a: LearnSessionState, b: LearnSessionState): boolean =>
    a.title === b.title
    && a.cards.length === b.cards.length
    && a.cards.every((card, index) => card.id === b.cards[index].id);

const AI_PERMISSION_OPTIONS: Array<{ value: AIControlPermissionMode; label: string }> = [
    { value: 'PREVIEW_FIRST', label: 'Preview First' },
    { value: 'ASK_FOR_RISKY_ACTIONS', label: 'Ask Risky' },
    { value: 'AUTO_APPLY_TRUSTED', label: 'Auto Apply' },
    { value: 'OBSERVE_ONLY', label: 'Observe Only' },
];

const AI_TEACHER_PERSONA_OPTIONS: Array<{ value: AITeacherPersona; label: string }> = [
    { value: 'FRIENDLY_INSTRUCTOR', label: 'Friendly Instructor' },
    { value: 'STRICT_LEGAL_INSTRUCTOR', label: 'Strict Legal Instructor' },
    { value: 'OPPOSING_FORCE_REVIEWER', label: 'Opposing Force Reviewer' },
    { value: 'CIVILIAN_PROTECTION_OBSERVER', label: 'Civilian Protection Observer' },
    { value: 'ADVERSARIAL_EXAMINER', label: 'Adversarial Examiner' },
];

const LEARNER_AI_ACCESS_OPTIONS: Array<{ value: LearnerAIAccessMode; label: string }> = [
    { value: 'HIDDEN', label: 'Hidden' },
    { value: 'FRIENDLY_HELP', label: 'Friendly Help' },
    { value: 'SOCRATIC_HINTS', label: 'Socratic Hints' },
    { value: 'ADVERSARIAL_CHALLENGE', label: 'Adversarial Challenge' },
    { value: 'FULL_ACCESS', label: 'Full Access' },
];

const formatOptionLabel = <T extends string>(options: Array<{ value: T; label: string }>, value: T): string => (
    options.find(option => option.value === value)?.label ?? value
);

const getActivityStatusClass = (status: AIActivityLogEntry['status'], uiTheme: UiTheme): string => {
    if (status === 'APPLIED' || status === 'COMPLETED') return uiTheme === 'LIGHT' ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-500/15 text-emerald-300';
    if (status === 'PREVIEWED' || status === 'REQUESTED') return uiTheme === 'LIGHT' ? 'bg-blue-100 text-blue-800' : 'bg-blue-500/15 text-blue-300';
    if (status === 'BLOCKED') return uiTheme === 'LIGHT' ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/15 text-amber-300';
    return uiTheme === 'LIGHT' ? 'bg-red-100 text-red-800' : 'bg-red-500/15 text-red-300';
};

interface ToggleSettingProps {
    label: string;
    checked: boolean;
    onChange: (value: boolean) => void;
    tooltip: string;
    uiTheme: UiTheme;
}

const ToggleSetting: React.FC<ToggleSettingProps> = ({ label, checked, onChange, tooltip, uiTheme }) => {
    const labelId = `toggle-label-${label.replace(/\s+/g, '-').toLowerCase()}`;
    return (
        <div
            className={`flex items-center justify-between p-3 rounded-lg border transition-colors group relative ${uiTheme === 'LIGHT' ? 'bg-gray-50 border-gray-200' : 'bg-white/5 border-white/5 hover:border-white/10'}`}
            title={tooltip}
        >
            <div className="flex items-center gap-2">
                <span id={labelId} className={`text-xs font-medium ${uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-gray-200'}`}>{label}</span>
                <Info className="w-3 h-3 text-gray-600 opacity-50 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
            </div>
            <button
                type="button"
                onClick={() => onChange(!checked)}
                role="switch"
                aria-checked={checked}
                aria-labelledby={labelId}
                className={`w-9 h-5 rounded-full relative transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${checked ? 'bg-blue-600' : 'bg-gray-500'}`}
            >
                <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform duration-200 shadow-sm ${checked ? 'translate-x-4' : 'translate-x-0'}`} aria-hidden="true" />
            </button>
        </div>
    );
};

interface SelectSettingProps<T extends string> {
    label: string;
    value: T;
    options: Array<{ value: T; label: string }>;
    onChange: (value: T) => void;
    disabled: boolean;
    uiTheme: UiTheme;
}

const SelectSetting = <T extends string,>({ label, value, options, onChange, disabled, uiTheme }: SelectSettingProps<T>) => (
    <label className={`block rounded-lg border p-3 ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-white/5'}`}>
        <span className={`mb-2 block text-[10px] font-bold uppercase tracking-wide ${uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-400'}`}>{label}</span>
        <select
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value as T)}
            className={`w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500/40 ${uiTheme === 'LIGHT' ? 'border-gray-300 bg-white text-gray-900' : 'border-white/10 bg-[#111113] text-gray-100'}`}
        >
            {options.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
    </label>
);

interface AdvisorPanelProps {
    currentState: ScenarioState;
    slides: Slide[];
    currentSlideIndex: number;
    mapBounds?: { left: number; top: number; right: number; bottom: number };
    rightPanelOpen?: boolean;
    leftPanelOpen?: boolean;
    bottomPanelOpen?: boolean;
    scaledLeftWidth?: number;
    scaledRightWidth?: number;
    scaledBottomHeight?: number;
    uiTheme?: UiTheme;
    onUpdateState: (newState: ScenarioState) => void;
    /** readOnlyMirror shows the presenter's exercise to viewers. */
    interactionMode?: 'interactive' | 'readOnlyMirror';
    mirroredState?: AIAdvisorMirrorState | null;
    onMirrorStateChange?: (state: AIAdvisorMirrorState) => void;
    defaultOpen?: boolean;
    openRequestId?: number;
    aiControlSettings?: AIControlSettings;
    activityLog?: AIActivityLogEntry[];
    mcpEditLog?: McpEditLogEntry[];
    onAIControlSettingsChange?: (settings: AIControlSettings) => void;
    onClearActivityLog?: () => void;
    /** When presenting, pushes a decision card to the class as a live poll. */
    onPushPoll?: (poll: Poll) => void;
}

/**
 * Floating panel for guided IHL exercises, MCP connection and agent activity.
 * It contains no AI itself: assistants connect from outside over MCP.
 */
const AdvisorPanel: React.FC<AdvisorPanelProps> = ({
    currentState,
    slides,
    currentSlideIndex,
    mapBounds,
    rightPanelOpen,
    leftPanelOpen,
    bottomPanelOpen,
    scaledLeftWidth = 256,
    scaledRightWidth = 320,
    scaledBottomHeight = 192,
    uiTheme = 'DARK',
    onUpdateState,
    interactionMode = 'interactive',
    mirroredState = null,
    onMirrorStateChange,
    defaultOpen = false,
    openRequestId = 0,
    aiControlSettings,
    activityLog = [],
    mcpEditLog = [],
    onAIControlSettingsChange,
    onClearActivityLog,
    onPushPoll,
}) => {
    const isReadOnlyMirror = interactionMode === 'readOnlyMirror';
    const [isOpen, setIsOpen] = useState(() => Boolean(defaultOpen || openRequestId > 0));
    const [isMaximized, setIsMaximized] = useState(false);
    const [view, setView] = useState<'LEARN' | 'ACTIVITY'>('LEARN');
    const [connectAIOpen, setConnectAIOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const [panelSize, setPanelSize] = useState({ width: 420, height: 650 });
    const lastFloatingPosRef = useRef<{ x: number; y: number } | null>(null);
    const panelSizeRef = useRef(panelSize);
    const lastHandledOpenRequestRef = useRef(openRequestId);
    const resizeSnapshotRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        startWidth: number;
        startHeight: number;
        startLeft: number;
        startTop: number;
    } | null>(null);

    const hasMapBounds = !!(
        mapBounds &&
        Number.isFinite(mapBounds.left) &&
        Number.isFinite(mapBounds.top) &&
        Number.isFinite(mapBounds.right) &&
        Number.isFinite(mapBounds.bottom) &&
        mapBounds.right > mapBounds.left &&
        mapBounds.bottom > mapBounds.top
    );

    const dragBounds = useMemo(() => {
        if (!hasMapBounds || !mapBounds || isMobile || isMaximized || !isOpen) return undefined;
        const minX = mapBounds.left + MAP_PADDING;
        const minY = mapBounds.top + MAP_PADDING;
        const maxX = Math.max(minX, mapBounds.right - MAP_PADDING - panelSize.width);
        const maxY = Math.max(minY, mapBounds.bottom - MAP_PADDING - panelSize.height);
        return { minX, minY, maxX, maxY };
    }, [hasMapBounds, mapBounds, isMobile, isMaximized, isOpen, panelSize.height, panelSize.width]);

    const defaultFloatingPosition = useMemo(() => {
        if (hasMapBounds && mapBounds) {
            const minX = mapBounds.left + MAP_PADDING;
            const maxX = Math.max(minX, mapBounds.right - MAP_PADDING - panelSize.width);
            const x = Math.max(minX, Math.min(maxX, mapBounds.right - MAP_PADDING - panelSize.width));
            const minY = mapBounds.top + MAP_PADDING;
            const maxY = Math.max(minY, mapBounds.bottom - MAP_PADDING - panelSize.height);
            const y = Math.max(minY, Math.min(maxY, mapBounds.top + MAP_PADDING));
            return { x, y };
        }

        return null;
    }, [hasMapBounds, mapBounds, panelSize.height, panelSize.width]);

    const defaultLauncherPosition = useMemo(() => {
        if (!hasMapBounds || !mapBounds) return null;

        return {
            x: Math.max(mapBounds.left + MAP_PADDING, mapBounds.right - MAP_PADDING - COLLAPSED_LAUNCHER_SIZE),
            y: mapBounds.top + MAP_PADDING,
        };
    }, [hasMapBounds, mapBounds]);

    // Detect mobile viewport
    useEffect(() => {
        const coarsePointerQuery = typeof window.matchMedia === 'function'
            ? window.matchMedia('(pointer: coarse)')
            : null;
        const checkMobile = () => {
            const isCoarsePointer = coarsePointerQuery?.matches ?? false;
            setIsMobile(window.innerWidth < 768 || (isCoarsePointer && window.innerWidth <= 1024));
        };

        checkMobile();
        window.addEventListener('resize', checkMobile);
        coarsePointerQuery?.addEventListener?.('change', checkMobile);
        return () => {
            window.removeEventListener('resize', checkMobile);
            coarsePointerQuery?.removeEventListener?.('change', checkMobile);
        };
    }, []);

    // Unified draggable hook (disabled on mobile)
    const {
        containerRef,
        handleProps: dragHandleProps,
        isDragging,
        position: persistedPos,
        resetPosition,
        setPosition,
    } = useDraggable({
        enabled: !isMaximized && isOpen && !isMobile && !isResizing,
        clampToViewport: !dragBounds,
        viewportPadding: 8,
        bounds: dragBounds,
    });

    const clampFloatingPosition = useCallback((pos: { x: number; y: number }) => {
        if (dragBounds) {
            return {
                x: Math.max(Math.min(dragBounds.maxX, dragBounds.minX), Math.min(Math.max(dragBounds.minX, dragBounds.maxX), pos.x)),
                y: Math.max(Math.min(dragBounds.maxY, dragBounds.minY), Math.min(Math.max(dragBounds.minY, dragBounds.maxY), pos.y)),
            };
        }

        const maxX = Math.max(MAP_PADDING, window.innerWidth - panelSize.width - MAP_PADDING);
        const maxY = Math.max(MAP_PADDING, window.innerHeight - panelSize.height - MAP_PADDING);
        return {
            x: Math.max(MAP_PADDING, Math.min(maxX, pos.x)),
            y: Math.max(MAP_PADDING, Math.min(maxY, pos.y)),
        };
    }, [dragBounds, panelSize.height, panelSize.width]);

    useEffect(() => {
        panelSizeRef.current = panelSize;
    }, [panelSize]);

    useEffect(() => {
        if (!isMaximized && persistedPos) {
            lastFloatingPosRef.current = persistedPos;
        }
    }, [persistedPos, isMaximized]);

    useEffect(() => {
        if (openRequestId <= 0 || lastHandledOpenRequestRef.current === openRequestId) return;
        lastHandledOpenRequestRef.current = openRequestId;
        setIsOpen(true);
    }, [openRequestId]);

    useEffect(() => {
        if (isMobile || isMaximized) return;

        const widthLimit = hasMapBounds && mapBounds
            ? Math.max(MIN_PANEL_WIDTH, mapBounds.right - mapBounds.left - MAP_PADDING * 2)
            : Math.max(MIN_PANEL_WIDTH, window.innerWidth - MAP_PADDING * 2);
        const heightLimit = hasMapBounds && mapBounds
            ? Math.max(MIN_PANEL_HEIGHT, mapBounds.bottom - mapBounds.top - MAP_PADDING * 2)
            : Math.max(MIN_PANEL_HEIGHT, window.innerHeight - MAP_PADDING * 2);

        setPanelSize(prev => {
            const next = {
                width: Math.min(prev.width, widthLimit),
                height: Math.min(prev.height, heightLimit),
            };
            return next.width === prev.width && next.height === prev.height ? prev : next;
        });
    }, [hasMapBounds, isMaximized, isMobile, mapBounds]);

    useEffect(() => {
        if (!isOpen || isMobile || isMaximized || !persistedPos) return;

        const clamped = clampFloatingPosition(persistedPos);
        if (clamped.x === persistedPos.x && clamped.y === persistedPos.y) return;

        setPosition(clamped);
        lastFloatingPosRef.current = clamped;

        if (containerRef.current) {
            containerRef.current.style.left = `${clamped.x}px`;
            containerRef.current.style.top = `${clamped.y}px`;
            containerRef.current.style.right = 'auto';
            containerRef.current.style.bottom = 'auto';
        }
    }, [clampFloatingPosition, containerRef, isMaximized, isMobile, isOpen, persistedPos, setPosition]);

    useEffect(() => {
        if (!isResizing) return;

        const previousUserSelect = document.body.style.userSelect;
        document.body.style.userSelect = 'none';

        const handlePointerMove = (event: PointerEvent) => {
            const snapshot = resizeSnapshotRef.current;
            const panel = containerRef.current;
            if (!snapshot || !panel) return;
            if (event.pointerId !== snapshot.pointerId) return;
            if (event.cancelable) event.preventDefault();

            const widthLimit = hasMapBounds && mapBounds
                ? Math.max(MIN_PANEL_WIDTH, mapBounds.right - snapshot.startLeft - MAP_PADDING)
                : Math.max(MIN_PANEL_WIDTH, window.innerWidth - snapshot.startLeft - MAP_PADDING);
            const heightLimit = hasMapBounds && mapBounds
                ? Math.max(MIN_PANEL_HEIGHT, mapBounds.bottom - snapshot.startTop - MAP_PADDING)
                : Math.max(MIN_PANEL_HEIGHT, window.innerHeight - snapshot.startTop - MAP_PADDING);

            const nextWidth = Math.max(MIN_PANEL_WIDTH, Math.min(widthLimit, snapshot.startWidth + (event.clientX - snapshot.startX)));
            const nextHeight = Math.max(MIN_PANEL_HEIGHT, Math.min(heightLimit, snapshot.startHeight + (event.clientY - snapshot.startY)));

            panel.style.width = `${nextWidth}px`;
            panel.style.height = `${nextHeight}px`;
            panelSizeRef.current = { width: nextWidth, height: nextHeight };
        };

        const handlePointerUp = (event: PointerEvent) => {
            const snapshot = resizeSnapshotRef.current;
            if (!snapshot || event.pointerId !== snapshot.pointerId) return;
            resizeSnapshotRef.current = null;
            setIsResizing(false);
            setPanelSize(panelSizeRef.current);
            document.body.style.userSelect = previousUserSelect;
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
            window.removeEventListener('pointercancel', handlePointerUp);
            document.body.style.userSelect = previousUserSelect;
        };
    }, [containerRef, hasMapBounds, isResizing, mapBounds]);

    const handleToggleMaximize = useCallback(() => {
        if (isMaximized) {
            setIsMaximized(false);
            if (lastFloatingPosRef.current) {
                setPosition(clampFloatingPosition(lastFloatingPosRef.current));
            }
            return;
        }

        if (persistedPos) {
            lastFloatingPosRef.current = persistedPos;
        }
        resetPosition();
        setIsMaximized(true);
    }, [clampFloatingPosition, isMaximized, persistedPos, resetPosition, setPosition]);

    const handleOpenPanel = useCallback(() => {
        if (!persistedPos && lastFloatingPosRef.current && !isMobile) {
            setPosition(clampFloatingPosition(lastFloatingPosRef.current));
        }
        setIsOpen(true);
    }, [clampFloatingPosition, isMobile, persistedPos, setPosition]);

    const handleClosePanel = useCallback(() => {
        if (!isMobile && !isMaximized && persistedPos) {
            const clamped = clampFloatingPosition(persistedPos);
            lastFloatingPosRef.current = clamped;
            setPosition(clamped);
        }

        setIsMaximized(false);
        setIsOpen(false);
    }, [clampFloatingPosition, isMaximized, isMobile, persistedPos, setPosition]);

    const handleResizePointerDown = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
        if (isMobile || isMaximized || !containerRef.current) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;

        event.preventDefault();
        event.stopPropagation();

        const rect = containerRef.current.getBoundingClientRect();
        resizeSnapshotRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            startWidth: rect.width,
            startHeight: rect.height,
            startLeft: rect.left,
            startTop: rect.top,
        };

        const target = event.currentTarget;
        if (target.setPointerCapture) {
            try {
                target.setPointerCapture(event.pointerId);
            } catch {
                // Best-effort pointer capture.
            }
        }

        panelSizeRef.current = { width: rect.width, height: rect.height };
        setIsResizing(true);
    }, [containerRef, isMaximized, isMobile]);

    // --- Guided exercise -------------------------------------------------
    const slide = slides[currentSlideIndex];
    const slideId = slide?.id;
    const scenarioSession = useMemo(() => (slide ? buildScenarioLearnSession(slide) : null), [slide]);
    const [learn, setLearn] = useState<{ slideId?: string; session: LearnSessionState | null }>({ session: null });
    const [rationale, setRationale] = useState('');
    const [isCollapsed, setIsCollapsed] = useState(false);

    // Keep the running exercise while its cards are unchanged; otherwise resume
    // the stored progress for this phase, or start over from the phase's cards.
    useEffect(() => {
        if (isReadOnlyMirror) return;
        setLearn((prev) => {
            if (!slideId || !scenarioSession) return prev.session || prev.slideId !== slideId ? { slideId, session: null } : prev;
            if (prev.slideId === slideId && prev.session && isSameExercise(prev.session, scenarioSession)) return prev;
            const stored = readStoredSession(slideId);
            return { slideId, session: stored && isSameExercise(stored, scenarioSession) ? stored : scenarioSession };
        });
    }, [isReadOnlyMirror, scenarioSession, slideId]);

    useEffect(() => {
        if (isReadOnlyMirror || !learn.slideId || !learn.session) return;
        try {
            window.localStorage.setItem(
                sessionStorageKey(learn.slideId),
                JSON.stringify({ savedAt: Date.now(), session: learn.session }),
            );
        } catch {
            // Storage may be full or unavailable; progress is best-effort.
        }
    }, [isReadOnlyMirror, learn]);

    useEffect(() => {
        if (isReadOnlyMirror) return;
        onMirrorStateChange?.({ learnSession: learn.session });
    }, [isReadOnlyMirror, learn.session, onMirrorStateChange]);

    const session = isReadOnlyMirror ? mirroredState?.learnSession ?? null : learn.session;
    const currentCard = session?.cards[session.currentCardIndex];

    const handleAnswer = useCallback((card: LearnCard, option?: LearnCardOption) => {
        if (card.kind === 'decision' && currentState.decisionPoints?.some((decision) => decision.id === card.id)) {
            onUpdateState({
                ...currentState,
                decisionPoints: currentState.decisionPoints.map((decision) => (
                    decision.id === card.id ? { ...decision, selectedOptionId: option?.id } : decision
                )),
            });
        }
        setLearn((prev) => (prev.session
            ? { ...prev, session: advanceLearnSession(prev.session, card, option, rationale.trim()) }
            : prev));
        setRationale('');
    }, [currentState, onUpdateState, rationale]);

    const handleRestart = useCallback(() => {
        setLearn({ slideId, session: scenarioSession });
        setRationale('');
    }, [scenarioSession, slideId]);

    // --- Agent activity --------------------------------------------------
    const controlSettings = aiControlSettings ?? DEFAULT_AI_CONTROL_SETTINGS;
    const updateAIControlSettings = useCallback((patch: Partial<AIControlSettings>) => {
        onAIControlSettingsChange?.({ ...controlSettings, ...patch });
    }, [controlSettings, onAIControlSettingsChange]);

    const activityItems = useMemo<AIActivityLogEntry[]>(() => {
        const mcpItems: AIActivityLogEntry[] = mcpEditLog.map((entry) => ({
            id: `mcp-${entry.id}`,
            timestamp: entry.timestamp,
            kind: 'SCENARIO_EDIT',
            source: 'MCP',
            status: 'APPLIED',
            visibility: 'BOTH',
            summary: entry.summary,
            detail: [
                entry.toolName,
                entry.clientName ? `Client: ${entry.clientName}` : '',
                typeof entry.phaseIndex === 'number' ? `Phase ${entry.phaseIndex + 1}` : '',
            ].filter(Boolean).join(' | ') || undefined,
            toolName: entry.toolName,
            clientId: entry.clientId,
            clientName: entry.clientName,
            slotId: entry.slotId,
            slotName: entry.slotName,
            phaseId: entry.phaseId,
            phaseIndex: entry.phaseIndex,
            affectedItemIds: entry.commandIds,
            requestId: entry.id,
        }));

        // Retention: never show activity entries older than 24 hours.
        const expiryCutoff = Date.now() - ACTIVITY_MAX_AGE_MS;
        return [...activityLog, ...mcpItems]
            .filter((entry) => {
                const time = Date.parse(entry.timestamp);
                return Number.isFinite(time) && time >= expiryCutoff;
            })
            .sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime())
            .slice(0, 200);
    }, [activityLog, mcpEditLog]);

    const baseClass = isMaximized || isMobile || persistedPos || hasMapBounds || !isOpen
        ? 'fixed z-[1000]'
        : 'absolute z-[1000] flex flex-col items-end gap-2';

    const closedLauncherPosition = !isMobile && !isOpen
        ? defaultLauncherPosition
        : null;

    const dynamicStyle: React.CSSProperties = !isOpen
        ? (isMobile
            ? {
                top: 'calc(var(--safe-top) + 64px)',
                right: 'calc(var(--safe-right) + 16px)',
                width: `${COLLAPSED_LAUNCHER_SIZE}px`,
                height: `${COLLAPSED_LAUNCHER_SIZE}px`,
            }
            : closedLauncherPosition
                ? {
                    left: `${closedLauncherPosition.x}px`,
                    top: `${closedLauncherPosition.y}px`,
                    width: `${COLLAPSED_LAUNCHER_SIZE}px`,
                    height: `${COLLAPSED_LAUNCHER_SIZE}px`,
                }
                : hasMapBounds && mapBounds
                    ? {
                        left: `${Math.max(mapBounds.left + MAP_PADDING, mapBounds.right - MAP_PADDING - COLLAPSED_LAUNCHER_SIZE)}px`,
                        top: `${mapBounds.top + MAP_PADDING}px`,
                        width: `${COLLAPSED_LAUNCHER_SIZE}px`,
                        height: `${COLLAPSED_LAUNCHER_SIZE}px`,
                    }
                    : {
                        top: '16px',
                        right: rightPanelOpen ? `${scaledRightWidth + 16}px` : '16px',
                        width: `${COLLAPSED_LAUNCHER_SIZE}px`,
                        height: `${COLLAPSED_LAUNCHER_SIZE}px`,
                    })
        : isMaximized
        ? (hasMapBounds && mapBounds
            ? {
                left: `${mapBounds.left + MAP_PADDING}px`,
                top: `${mapBounds.top + MAP_PADDING}px`,
                width: `${Math.max(320, mapBounds.right - mapBounds.left - MAP_PADDING * 2)}px`,
                height: `${Math.max(280, mapBounds.bottom - mapBounds.top - MAP_PADDING * 2)}px`,
            }
            : {
                left: leftPanelOpen ? `${scaledLeftWidth + 32}px` : '32px',
                right: rightPanelOpen ? `${scaledRightWidth + 32}px` : '32px',
                bottom: bottomPanelOpen ? `${scaledBottomHeight + 48}px` : '48px',
                top: '64px',
            })
        : isMobile
            ? {
                left: 'calc(var(--safe-left) + 12px)',
                right: 'calc(var(--safe-right) + 12px)',
                top: 'calc(var(--safe-top) + 64px)',
                bottom: 'calc(var(--safe-bottom) + 12px)',
                maxHeight: 'calc(100dvh - var(--safe-top) - var(--safe-bottom) - 76px)',
            }
            : (persistedPos && !isMaximized)
                ? {
                    left: `${persistedPos.x}px`,
                    top: `${persistedPos.y}px`,
                    width: `${panelSize.width}px`,
                    height: `${panelSize.height}px`,
                }
                : (defaultFloatingPosition
                    ? {
                        left: `${defaultFloatingPosition.x}px`,
                        top: `${defaultFloatingPosition.y}px`,
                        width: `${panelSize.width}px`,
                        height: `${panelSize.height}px`,
                    }
                    : {
                        top: '16px',
                        right: rightPanelOpen ? `${scaledRightWidth + 16}px` : '16px',
                        width: `${panelSize.width}px`,
                        height: `${panelSize.height}px`,
                    });

    const isLight = uiTheme === 'LIGHT';
    const panelBg = isLight ? 'bg-white/95 border-gray-200' : 'bg-[#1c1c1e]/95 border-white/10';
    const textColor = isLight ? 'text-gray-900' : 'text-gray-200';
    const textMuted = isLight ? 'text-gray-600' : 'text-gray-400';
    const hoverBg = isLight ? 'hover:bg-gray-100' : 'hover:bg-white/10';
    const headerBg = isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#2a2a2e] border-white/5';
    const iconButton = `${textMuted} hover:text-current p-1.5 rounded-md transition-colors ${hoverBg}`;

    return (
        <div ref={containerRef} className={`${baseClass} pointer-events-none`} style={dynamicStyle}>
            {!isOpen && (
                <button
                    type="button"
                    onClick={handleOpenPanel}
                    aria-label="Open IHL Advisor panel"
                    aria-expanded={false}
                    className={`pointer-events-auto flex items-center justify-center rounded-lg border p-2 shadow-lg backdrop-blur-sm transition-colors ${isLight ? 'bg-white/95 hover:bg-slate-100 text-slate-700 border-slate-200' : 'bg-[#1c1c1e]/90 hover:bg-[#2c2c2e] text-white/80 border-white/10'}`}
                >
                    <span className={`font-bold text-xs ${isLight ? 'text-slate-600' : 'text-white/80'}`}>AI</span>
                </button>
            )}

            {isOpen && (
                <div className={`pointer-events-auto [contain:layout_paint] backdrop-blur-xl border rounded-lg shadow-2xl relative flex h-full w-full flex-col overflow-hidden ${panelBg} ${(isDragging || isResizing) ? 'opacity-95 select-none ring-2 ring-blue-500/30 z-[2000]' : 'transition-all duration-200'}`}>
                    <div className={`px-3 py-2.5 border-b flex justify-between items-center shrink-0 ${headerBg}`}>
                        {view === 'ACTIVITY' ? (
                            <button type="button" onClick={() => setView('LEARN')} aria-label="Back to exercise" className={`${textMuted} hover:text-current flex items-center gap-1 text-xs font-bold uppercase tracking-wider`}>
                                <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Back
                            </button>
                        ) : (
                            <div className="flex items-center gap-3">
                                {!isMaximized && !isMobile && (
                                    <button
                                        type="button"
                                        {...dragHandleProps}
                                        aria-label="Drag advisor panel"
                                        className={`touch-none cursor-grab rounded-md border px-2 py-1 transition-colors active:cursor-grabbing ${isLight ? 'border-gray-300 bg-white text-gray-500 hover:text-gray-700' : 'border-white/10 bg-black/20 text-gray-500 hover:text-gray-300'}`}
                                    >
                                        <GripHorizontal className="w-4 h-4" aria-hidden="true" />
                                    </button>
                                )}
                                <span className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${textColor}`}>
                                    <BookOpen className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" /> Learn
                                </span>
                            </div>
                        )}

                        <div className="flex items-center gap-1">
                            {view === 'LEARN' && !isReadOnlyMirror && (
                                <>
                                    {session && (
                                        <button type="button" onClick={handleRestart} aria-label="Restart exercise" title="Restart exercise" className={iconButton}>
                                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                    )}
                                    <button type="button" onClick={() => setConnectAIOpen(true)} aria-label="Connect AI assistant via MCP" title="Connect AI (MCP)" className={iconButton}>
                                        <Plug className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                    <button type="button" onClick={() => setView('ACTIVITY')} aria-label="Open AI activity log" title="AI Activity" className={iconButton}>
                                        <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </>
                            )}
                            <button type="button" onClick={handleToggleMaximize} aria-label={isMaximized ? 'Minimize panel' : 'Maximize panel'} className={iconButton}>
                                {isMaximized ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
                            </button>
                            <button type="button" onClick={handleClosePanel} aria-label="Close IHL Advisor panel" className={iconButton}>
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                        </div>
                    </div>

                    {view === 'ACTIVITY' ? (
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-6">
                            <div className="grid gap-3 md:grid-cols-2">
                                <SelectSetting
                                    uiTheme={uiTheme}
                                    disabled={isReadOnlyMirror || !onAIControlSettingsChange}
                                    label="Permission"
                                    value={controlSettings.permissionMode}
                                    options={AI_PERMISSION_OPTIONS}
                                    onChange={(value) => updateAIControlSettings({ permissionMode: value })}
                                />
                                <SelectSetting
                                    uiTheme={uiTheme}
                                    disabled={isReadOnlyMirror || !onAIControlSettingsChange}
                                    label="Persona"
                                    value={controlSettings.teacherPersona}
                                    options={AI_TEACHER_PERSONA_OPTIONS}
                                    onChange={(value) => updateAIControlSettings({ teacherPersona: value })}
                                />
                                <SelectSetting
                                    uiTheme={uiTheme}
                                    disabled={isReadOnlyMirror || !onAIControlSettingsChange}
                                    label="Learner AI"
                                    value={controlSettings.learnerAccessMode}
                                    options={LEARNER_AI_ACCESS_OPTIONS}
                                    onChange={(value) => updateAIControlSettings({ learnerAccessMode: value })}
                                />
                                <ToggleSetting
                                    uiTheme={uiTheme}
                                    label="Learner Activity Log"
                                    checked={controlSettings.showLearnerActivityLog}
                                    onChange={(value) => updateAIControlSettings({ showLearnerActivityLog: value })}
                                    tooltip="Show learner-safe activity summaries when audience AI access is enabled."
                                />
                            </div>

                            <div>
                                <div className="mb-3 flex items-center justify-between gap-3">
                                    <h3 className={`text-[10px] font-bold ${textMuted} uppercase flex items-center gap-2`}>
                                        <ListChecks className="w-3 h-3" /> AI Activity
                                    </h3>
                                    {activityItems.length > 0 && onClearActivityLog && (
                                        <button
                                            type="button"
                                            onClick={onClearActivityLog}
                                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${uiTheme === 'LIGHT' ? 'border-gray-200 text-gray-700 hover:bg-gray-100' : 'border-white/10 text-gray-300 hover:bg-white/10'}`}
                                        >
                                            Clear
                                        </button>
                                    )}
                                </div>
                                {activityItems.length === 0 ? (
                                    <div className={`rounded-lg border p-4 text-xs ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-gray-50 text-gray-600' : 'border-white/10 bg-white/5 text-gray-400'}`}>
                                        No AI activity recorded yet.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {activityItems.map((entry) => (
                                            <div key={entry.id} className={`rounded-lg border p-3 ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <p className={`truncate text-xs font-semibold ${textColor}`}>{entry.summary}</p>
                                                        <p className={`mt-1 text-[11px] ${textMuted}`}>
                                                            {new Date(entry.timestamp).toLocaleString()} | {entry.source} | {entry.kind}
                                                        </p>
                                                    </div>
                                                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${getActivityStatusClass(entry.status, uiTheme)}`}>
                                                        {entry.status}
                                                    </span>
                                                </div>
                                                {entry.detail && (
                                                    <p className={`mt-2 text-[11px] leading-relaxed ${textMuted}`}>{entry.detail}</p>
                                                )}
                                                <div className={`mt-2 flex flex-wrap gap-1.5 text-[10px] ${textMuted}`}>
                                                    {entry.toolName && <span>Tool: {entry.toolName}</span>}
                                                    {entry.mode && <span>Mode: {entry.mode}</span>}
                                                    {entry.persona && <span>Persona: {formatOptionLabel(AI_TEACHER_PERSONA_OPTIONS, entry.persona)}</span>}
                                                    {entry.permissionMode && <span>Permission: {formatOptionLabel(AI_PERMISSION_OPTIONS, entry.permissionMode)}</span>}
                                                    {entry.clientName && <span>Client: {entry.clientName}</span>}
                                                    {entry.slotName && <span>Project: {entry.slotName}</span>}
                                                    {typeof entry.phaseIndex === 'number' && <span>Phase: {entry.phaseIndex + 1}</span>}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 space-y-4 overflow-y-auto custom-scrollbar p-4">
                            {session && (
                                <div className={`overflow-hidden rounded-xl border ${uiTheme === 'LIGHT' ? 'border-emerald-200 bg-white' : 'border-emerald-500/25 bg-[#111917]'}`}>
                                    <div className={`shrink-0 border-b px-4 py-3 ${uiTheme === 'LIGHT' ? 'border-emerald-100 bg-emerald-50' : 'border-emerald-500/20 bg-emerald-950/30'}`}>
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">Learn Session</p>
                                                <h3 className={`mt-1 text-sm font-semibold ${textColor}`}>{session.title}</h3>
                                                {!isCollapsed && <p className={`mt-1 text-xs ${textMuted}`}>{session.summary}</p>}
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2">
                                                <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${session.status === 'completed' ? 'bg-emerald-600 text-white' : uiTheme === 'LIGHT' ? 'bg-white text-emerald-700 border border-emerald-200' : 'bg-white/10 text-emerald-300 border border-emerald-500/20'}`}>
                                                    {session.status}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => setIsCollapsed(prev => !prev)}
                                                    aria-label={isCollapsed ? 'Expand learn session panel' : 'Collapse learn session panel'}
                                                    title={isCollapsed ? 'Expand' : 'Collapse'}
                                                    className={`rounded-md border p-1 transition-colors ${uiTheme === 'LIGHT' ? 'border-emerald-200 text-emerald-700 hover:bg-white' : 'border-emerald-500/20 text-emerald-300 hover:bg-white/5'}`}
                                                >
                                                    <ChevronRight className={`h-3.5 w-3.5 transition-transform ${isCollapsed ? '' : 'rotate-90'}`} aria-hidden="true" />
                                                </button>
                                            </div>
                                        </div>
                                        {!isCollapsed && (
                                            <div className="mt-3 flex max-h-16 flex-wrap gap-2 overflow-y-auto pr-1 custom-scrollbar">
                                                {session.objectives.map((objective) => (
                                                    <span key={objective} className={`rounded-full px-2 py-1 text-[10px] font-medium ${uiTheme === 'LIGHT' ? 'bg-white text-emerald-700 border border-emerald-100' : 'bg-white/5 text-emerald-300 border border-white/10'}`}>
                                                        {objective}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {isCollapsed ? null : currentCard ? (
                                        <div className="space-y-3 px-4 py-4">
                                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide">
                                                <span className={textMuted}>Step {session.currentCardIndex + 1} of {session.cards.length}</span>
                                                <span className="flex items-center gap-2">
                                                    {onPushPoll && !isReadOnlyMirror && currentCard.kind === 'decision' && (currentCard.options?.length ?? 0) >= 2 && (
                                                        <button
                                                            type="button"
                                                            title="Send this decision to the audience as a live poll"
                                                            onClick={() => onPushPoll({
                                                                id: `poll-${Date.now()}`,
                                                                question: currentCard.title,
                                                                type: 'poll',
                                                                options: (currentCard.options ?? []).map(option => ({ id: option.id, text: option.label })),
                                                                allowMultiple: false,
                                                                showResults: 'after_close',
                                                                resultsMode: 'individuals',
                                                                individualDisplay: 'anonymous',
                                                                status: 'draft',
                                                                createdAt: Date.now(),
                                                            })}
                                                            className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-300 transition-colors hover:bg-emerald-500/20"
                                                        >
                                                            Ask class
                                                        </button>
                                                    )}
                                                    <span className="text-emerald-400">{currentCard.kind}</span>
                                                </span>
                                            </div>
                                            <div>
                                                <h4 className={`text-sm font-semibold ${textColor}`}>{currentCard.title}</h4>
                                                <p className={`mt-1 text-xs leading-relaxed ${textMuted}`}>{currentCard.description}</p>
                                            </div>
                                            {currentCard.legalImplications && (
                                                <div className={`rounded-lg border px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-gray-50 text-gray-700' : 'border-white/10 bg-black/20 text-gray-300'}`}>
                                                    <span className="font-semibold">Legal focus:</span> {currentCard.legalImplications}
                                                </div>
                                            )}
                                            {currentCard.options && currentCard.options.length > 0 ? (
                                                <div className="space-y-2">
                                                    {!isReadOnlyMirror && (
                                                        <textarea
                                                            value={rationale}
                                                            onChange={(e) => setRationale(e.target.value)}
                                                            placeholder="Why? (optional)"
                                                            rows={2}
                                                            className={`w-full resize-none rounded-lg border px-3 py-2 text-xs outline-none transition-colors focus:border-emerald-500 ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-white text-gray-800 placeholder:text-gray-400' : 'border-white/10 bg-black/20 text-gray-200 placeholder:text-gray-500'}`}
                                                        />
                                                    )}
                                                    {currentCard.options.map((option) => (
                                                        <button
                                                            key={option.id}
                                                            type="button"
                                                            disabled={isReadOnlyMirror}
                                                            onClick={() => handleAnswer(currentCard, option)}
                                                            className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-white hover:bg-emerald-50 hover:border-emerald-300' : 'border-white/10 bg-black/20 hover:bg-emerald-950/30 hover:border-emerald-500/30'} ${isReadOnlyMirror ? 'cursor-default opacity-80' : ''}`}
                                                        >
                                                            <p className={`text-xs font-semibold ${textColor}`}>{option.label}</p>
                                                            <p className={`mt-1 text-[11px] ${textMuted}`}>{option.description}</p>
                                                        </button>
                                                    ))}
                                                </div>
                                            ) : (
                                                <div className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-3 text-xs ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-white' : 'border-white/10 bg-black/20'}`}>
                                                    <span className={textMuted}>Acknowledge this inject and continue the exercise.</span>
                                                    {!isReadOnlyMirror && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAnswer(currentCard)}
                                                            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white transition-opacity hover:opacity-90"
                                                        >
                                                            Continue
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ) : session.finalAssessment ? (
                                        <div className="space-y-3 px-4 py-4">
                                            <div className={`rounded-lg border px-3 py-3 ${uiTheme === 'LIGHT' ? 'border-emerald-200 bg-emerald-50' : 'border-emerald-500/20 bg-emerald-950/20'}`}>
                                                <p className={`text-xs leading-relaxed ${textColor}`}>{session.finalAssessment}</p>
                                            </div>
                                            {session.rubric && session.rubric.length > 0 && (
                                                <div className="space-y-2">
                                                    {session.rubric.map((criterion) => (
                                                        <div key={criterion.id} className={`rounded-lg border px-3 py-2 ${uiTheme === 'LIGHT' ? 'border-gray-200 bg-white' : 'border-white/10 bg-black/20'}`}>
                                                            <div className="flex items-center justify-between gap-3">
                                                                <p className={`text-xs font-semibold ${textColor}`}>{criterion.objective}</p>
                                                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${criterion.score === 'EXCELLENT' ? 'bg-emerald-600 text-white' : criterion.score === 'GOOD' ? 'bg-blue-600 text-white' : criterion.score === 'DEVELOPING' ? 'bg-amber-500 text-white' : 'bg-red-600 text-white'}`}>
                                                                    {criterion.score}
                                                                </span>
                                                            </div>
                                                            <p className={`mt-1 text-[11px] ${textMuted}`}>{criterion.feedback}</p>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ) : null}
                                </div>
                            )}

                            {session?.debrief && (
                                <div role="status" className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${isLight ? 'border-gray-200 bg-gray-50 text-gray-700' : 'border-white/10 bg-black/20 text-gray-300'}`}>
                                    <span className="font-semibold">Last answer:</span> {session.debrief}
                                </div>
                            )}

                            {!session && (
                                <div className={`rounded-xl border px-4 py-4 ${isLight ? 'border-emerald-200 bg-emerald-50' : 'border-emerald-500/25 bg-emerald-950/20'}`}>
                                    <p className={`text-sm font-semibold ${textColor}`}>No exercise in this phase</p>
                                    <p className={`mt-1 text-xs leading-relaxed ${textMuted}`}>
                                        {isReadOnlyMirror
                                            ? 'The presenter has not started an exercise yet.'
                                            : 'Exercises are built from the decision points in a phase. Connect your own AI assistant to build scenarios, add decision points and review the scenario against IHL.'}
                                    </p>
                                    {!isReadOnlyMirror && (
                                        <button type="button" onClick={() => setConnectAIOpen(true)} className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90">
                                            Connect AI assistant
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {!isMaximized && !isMobile && (
                        <button
                            type="button"
                            onPointerDown={handleResizePointerDown}
                            data-resize-handle="true"
                            aria-label="Resize advisor panel"
                            className={`absolute bottom-1.5 right-1.5 flex h-6 w-6 items-end justify-end rounded-sm text-gray-500 transition-colors ${uiTheme === 'LIGHT' ? 'hover:text-gray-700' : 'hover:text-gray-300'}`}
                        >
                            <svg viewBox="0 0 12 12" className="h-3.5 w-3.5 opacity-70" aria-hidden="true">
                                <path d="M3 11L11 3M6 11L11 6M9 11L11 9" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                            </svg>
                        </button>
                    )}
                </div>
            )}
            {connectAIOpen && (
                <Suspense fallback={null}>
                    <ConnectAIModal isOpen={connectAIOpen} onClose={() => setConnectAIOpen(false)} uiTheme={uiTheme} />
                </Suspense>
            )}
        </div>
    );
};

export default AdvisorPanel;
