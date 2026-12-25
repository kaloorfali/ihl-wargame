import React, { useEffect, useState, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { useDraggable } from '../hooks/useDraggable';
import MapBoard from './MapBoard';
import {
    ScenarioState,
    Faction,
    ToolMode,
    UnitDefinition,
    ColorMode,
    Position,
    TempShape,
    MapTheme,
    FactionDefinition,
    PointerState,
    CameraState,
    ViewerAnnotation,
    AnnotationAnswer,
    Poll,
    PollVote,
    PresenterSettings,
    ExtendedPresenterState,
    StateDelta,
    ChatMessage,
    ParticipantCursor,
    ParticipantLocation,
    LocationRequestState,
    LocationSharingStatus,
    Slide,
    ZoneShape,
    ArrowType,
    UiTheme,
    AIAdvisorMirrorState,
    Selection,
    MarkPersistence,
} from '../types';
import { INITIAL_STATE, DEFAULT_UNIT_DEFINITIONS, DEFAULT_FACTIONS, DEFAULT_PRESENTER_SETTINGS } from '../constants';
import { Eye, Loader2, WifiOff, RefreshCw, X, Copy, Check, Users, MapPin, HelpCircle, Lock, MessageSquare, GripVertical, BarChart3, Clock, Minus, QrCode } from 'lucide-react';
import { usePresenterChannel } from '../hooks/usePresenterChannel';
import OfflineIndicator from './OfflineIndicator';
import ChatPanel from './ChatPanel';
import ViewerListPanel from './ViewerListPanel';
import ViewerProfileModal from './ViewerProfileModal';
import PollAudienceResults from './PollAudienceResults';
import PollVoter from './PollVoter';
import TeamSelector from './TeamSelector';
import ToastContainer from './Toast';
import AudienceLocationPrompt from './AudienceLocationPrompt';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import Toolbar from './Toolbar';
import Timeline from './Timeline';
import TimelineCollapsedSummary from './TimelineCollapsedSummary';
import AudienceInfoPanel from './AudienceInfoPanel';
import TopBar from './TopBar';
import { applyDeltas } from '../utils/stateDiff';
import type { PollResultsForAudience } from '../utils/pollResults';
import { cachePresenterState, getCachedState, initOfflineCache } from '../utils/offlineCache';
import { getThemeColors } from '../utils/themeColors';
import { deserializePresenterSettings } from '../utils/presenterSettingsUtils';
import { safeClipboard, safeLocalStorage, safeLocation } from '../utils/browserGuards';
import { getAdaptiveCursorBroadcastIntervalMs } from '../utils/presenterScale';
import { DEFAULT_DISPLAY_SETTINGS, deserializeSettings } from '../utils/settingsUtils';
import type { MaritimeZoneKey } from './map/maritimeZones';
import { getDefaultBaseLayerForEngine, isBaseLayerCompatibleWithEngine } from '../utils/mapEngineLayers';
import type { MapEngineId } from '../services/map/contracts';
import {
    normalizeScenarioState,
    normalizeSlideCamera,
    normalizeSlideIndex,
    normalizeSlides,
    } from '../utils/timelineSafety';
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import AudienceSettingsModal, { loadAudienceSettings } from './AudienceSettingsModal';
import { createQrCodeDataUrl } from '../utils/localQrCode';
import { createDefaultScenarioTimeline, normalizeScenarioTimeline } from '../services/timeline';
import { MOBILE_BREAKPOINT } from '../utils/panelVisibility';
import { applyDocumentDisplayAccessibility } from '../utils/documentAccessibility';

const AdvisorPanel = lazy(() => import('./AdvisorPanel'));

interface AudienceViewProps {
    channelCode: string;
}

type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error' | 'password_required';
const LOCATION_BROADCAST_INTERVAL_MS = 5000;

/** A poll can be asked more than once. This names one time it was asked. */
const getPollRunId = (poll: Poll | null | undefined): string => (poll ? `${poll.id}:${poll.startedAt ?? ''}` : '');

/** What a viewer wrote to the presenter alone is not in what the host sends to everybody. */
export function withOwnPrivateItems<T extends { id: string; viewerId: string; visible: string }>(
    received: T[],
    shown: T[],
    viewerId: string
): T[] {
    const receivedIds = new Set(received.map(item => item.id));
    const own = shown.filter(item =>
        item.visible === 'presenter' && item.viewerId === viewerId && !receivedIds.has(item.id));
    return own.length > 0 ? [...received, ...own] : received;
}

const AudienceView: React.FC<AudienceViewProps> = ({ channelCode }) => {
    // Auth context - for logged-in users
    const { profile } = useAuth();

    // Synced state from presenter
    const [state, setState] = useState<ScenarioState>(INITIAL_STATE);
    const [unitDefinitions, setUnitDefinitions] = useState<UnitDefinition[]>(DEFAULT_UNIT_DEFINITIONS);
    const [factions, setFactions] = useState<FactionDefinition[]>(DEFAULT_FACTIONS);
    const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
    const [slides, setSlides] = useState<Slide[]>(() => normalizeSlides([{ id: 'slide-1', state: INITIAL_STATE }]));
    const [scenarioTimeline, setScenarioTimeline] = useState(() => createDefaultScenarioTimeline());
    const slidesRef = useRef(slides);

    useEffect(() => {
        slidesRef.current = slides;
    }, [slides]);

    // LOCAL audience settings (stored in localStorage, not synced from presenter)
    const [uiTheme, setUiTheme] = useState<UiTheme>(() => {
        const saved = loadAudienceSettings();
        return saved?.uiTheme || 'DARK';
    });
    const [uiScale, setUiScale] = useState<number>(() => {
        const saved = loadAudienceSettings();
        return saved?.uiScale || 100;
    });
    const [localColorMode, setLocalColorMode] = useState<ColorMode>(() => {
        const saved = loadAudienceSettings();
        return saved?.colorMode || 'STANDARD';
    });

    useEffect(() => {
        return applyDocumentDisplayAccessibility(uiTheme, localColorMode);
    }, [uiTheme, localColorMode]);

    // Settings modal state
    const [isAudienceSettingsOpen, setIsAudienceSettingsOpen] = useState(false);

    // Display settings (synced from presenter, except colorMode uses local setting)
    const [symbolSize, setSymbolSize] = useState<number>(32);
    const [arrowThickness, setArrowThickness] = useState<number>(4);
    const [showLabels, setShowLabels] = useState<boolean>(false);
    const [showUnitLabels, setShowUnitLabels] = useState<boolean>(false);
    const [showStatus, setShowStatus] = useState<boolean>(false);
    const [showGrid, setShowGrid] = useState<boolean>(false);
    const [snapToGrid, setSnapToGrid] = useState<boolean>(false);
    const [gridType, setGridType] = useState<'RECT' | 'HEX'>('RECT');
    const [gridSize, setGridSize] = useState<number>(1000);
    const [gridSnapAnchor, setGridSnapAnchor] = useState(DEFAULT_DISPLAY_SETTINGS.gridSnapAnchor);
    const [symbolStandard, setSymbolStandard] = useState<'MIL-STD-2525' | 'APP-6'>('MIL-STD-2525');
    const [mapTheme, setMapTheme] = useState<MapTheme>(DEFAULT_DISPLAY_SETTINGS.mapTheme);
    const [mapEngine, setMapEngine] = useState<MapEngineId>(DEFAULT_DISPLAY_SETTINGS.mapEngine);
    const [mapTerrainEnabled, setMapTerrainEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapTerrainEnabled);
    const [mapTerrainDemProvider, setMapTerrainDemProvider] = useState(DEFAULT_DISPLAY_SETTINGS.mapTerrainDemProvider);
    const [mapBuildingsEnabled, setMapBuildingsEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapBuildingsEnabled);
    const [mapGlobeEnabled, setMapGlobeEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapGlobeEnabled);
    const [mapSkyEnabled, setMapSkyEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapSkyEnabled);
    const [mapMaritimeZones, setMapMaritimeZones] = useState<MaritimeZoneKey[]>(DEFAULT_DISPLAY_SETTINGS.mapMaritimeZones);
    const lastRealMapSelectionRef = useRef<{ engine: Exclude<MapEngineId, 'blank'>; baseLayer: MapTheme }>({
        engine: 'maplibre-3d',
        baseLayer: DEFAULT_DISPLAY_SETTINGS.mapTheme,
    });

    useEffect(() => {
        if (mapEngine === 'blank') {
            return;
        }

        if (!isBaseLayerCompatibleWithEngine(mapEngine, mapTheme)) {
            setMapTheme(getDefaultBaseLayerForEngine(mapEngine));
            return;
        }

        lastRealMapSelectionRef.current = {
            engine: mapEngine,
            baseLayer: mapTheme,
        };
    }, [mapEngine, mapTheme]);

    const handleToggleMaritimeZone = useCallback((zone: MaritimeZoneKey) => {
        setMapMaritimeZones((prev) => (
            prev.includes(zone) ? prev.filter((key) => key !== zone) : [...prev, zone]
        ));
    }, []);

    const handleSetMapEngine = useCallback((nextEngine: MapEngineId) => {
        if (nextEngine === 'blank') {
            if (mapEngine !== 'blank') {
                lastRealMapSelectionRef.current = {
                    engine: mapEngine,
                    baseLayer: isBaseLayerCompatibleWithEngine(mapEngine, mapTheme)
                        ? mapTheme
                        : getDefaultBaseLayerForEngine(mapEngine),
                };
            }
            setMapEngine('blank');
            return;
        }

        setMapEngine(nextEngine);
        setMapTheme((currentTheme) => {
            if (mapEngine === 'blank') {
                const previous = lastRealMapSelectionRef.current;
                return isBaseLayerCompatibleWithEngine(nextEngine, previous.baseLayer)
                    ? previous.baseLayer
                    : getDefaultBaseLayerForEngine(nextEngine);
            }

            return isBaseLayerCompatibleWithEngine(nextEngine, currentTheme)
                ? currentTheme
                : getDefaultBaseLayerForEngine(nextEngine);
        });
    }, [mapEngine, mapTheme]);

    const handleSetMapTheme = useCallback((nextTheme: MapTheme) => {
        if (mapEngine === 'blank') {
            lastRealMapSelectionRef.current = {
                ...lastRealMapSelectionRef.current,
                baseLayer: nextTheme,
            };
            setMapTheme(nextTheme);
            return;
        }

        setMapTheme(
            isBaseLayerCompatibleWithEngine(mapEngine, nextTheme)
                ? nextTheme
                : getDefaultBaseLayerForEngine(mapEngine),
        );
    }, [mapEngine]);

    // Toolbar state (permission-dependent for collaborative editing)
    const [toolMode, setToolMode] = useState<ToolMode>(ToolMode.SELECT);
    const [selectedFaction, setSelectedFaction] = useState<Faction>(Faction.BLUE);
    const [selectedUnitType, setSelectedUnitType] = useState<string>('INFANTRY');
    const [selectedZoneShape, setSelectedZoneShape] = useState<ZoneShape>('CIRCLE');
    const [selectedZoneColor, setSelectedZoneColor] = useState<string>('#3b82f6');
    const [selectedZoneLabel, setSelectedZoneLabel] = useState<string>('');
    const [selectedPenColor, setSelectedPenColor] = useState<string>('#ef4444');
    const [markPersistence, setMarkPersistence] = useState<MarkPersistence>(DEFAULT_DISPLAY_SETTINGS.markPersistence);
    const [selectedArrowColor, setSelectedArrowColor] = useState<string>('');
    const [selectedArrowLabel, setSelectedArrowLabel] = useState<string>('');
    const [activeArrowType, setActiveArrowType] = useState<ArrowType>('MOVEMENT');
    const [selection, setSelection] = useState<Selection>(null);

    // Panel visibility state - minimized by default in audience view
    const [leftOpen, setLeftOpenState] = useState(false);
    const [rightOpen, setRightOpenState] = useState(false);
    const [bottomOpen, setBottomOpenState] = useState(false);
    const [isMobileViewport, setIsMobileViewport] = useState(false);
    const panelsReserveMapSpace = !isMobileViewport;

    // Audience tools toolbar minimize state
    const [toolbarMinimized, setToolbarMinimized] = useState(false);

    // Get theme colors
    const themeColors = getThemeColors(uiTheme, localColorMode);

    // Panel dimensions (matching App.tsx defaults)
    const scaledLeftWidth = 240;
    const scaledRightWidth = 320;
    const scaledBottomHeight = 160;
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const [advisorMapBounds, setAdvisorMapBounds] = useState<{
        left: number;
        top: number;
        right: number;
        bottom: number;
    } | null>(null);

    // Camera & Temp Shapes
    const [forcedView, setForcedView] = useState<CameraState | undefined>(undefined);
    const [presenterTempShapes, setPresenterTempShapes] = useState<TempShape[]>([]);
    const [viewerTempShapes, setViewerTempShapes] = useState<TempShape[]>([]);

    // New: Presenter settings
    const [presenterSettings, setPresenterSettings] = useState<PresenterSettings>(DEFAULT_PRESENTER_SETTINGS);
    const audienceToolsEnabled = presenterSettings.viewSettings.showAudienceTools;
    const canChangeAudienceView = presenterSettings.viewerPermissions.canChangeView;
    const [advisorMirrorState, setAdvisorMirrorState] = useState<AIAdvisorMirrorState | null>(null);

    // Scenario name from presenter
    const [presenterScenarioName, setPresenterScenarioName] = useState<string>('');

    // Detect mobile viewport
    useEffect(() => {
        const checkMobile = () => setIsMobileViewport(window.innerWidth < MOBILE_BREAKPOINT);
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    const setLeftOpen = useCallback((value: React.SetStateAction<boolean>) => {
        setLeftOpenState(prev => {
            const next = typeof value === 'function' ? value(prev) : value;
            if (next && isMobileViewport) {
                setRightOpenState(false);
                setBottomOpenState(false);
            }
            return next;
        });
    }, [isMobileViewport]);

    const setRightOpen = useCallback((value: React.SetStateAction<boolean>) => {
        setRightOpenState(prev => {
            const next = typeof value === 'function' ? value(prev) : value;
            if (next && isMobileViewport) {
                setLeftOpenState(false);
                setBottomOpenState(false);
            }
            return next;
        });
    }, [isMobileViewport]);

    const setBottomOpen = useCallback((value: React.SetStateAction<boolean>) => {
        setBottomOpenState(prev => {
            const next = typeof value === 'function' ? value(prev) : value;
            if (next && isMobileViewport) {
                setLeftOpenState(false);
                setRightOpenState(false);
            }
            return next;
        });
    }, [isMobileViewport]);

    // Sync panel open states with presenter settings
    // Only close panels if presenter disables them (removes availability)
    // Do NOT force panels open - let users control their own visibility
    const {
        showToolbar: presenterShowsToolbar,
        showInfoPanel: presenterShowsInfoPanel,
        showTimeline: presenterShowsTimeline,
    } = presenterSettings.viewSettings;

    useEffect(() => {
        if (!presenterShowsToolbar && leftOpen) {
            setLeftOpen(false);
        }
        if (!presenterShowsInfoPanel && rightOpen) {
            setRightOpen(false);
        }
        if (!presenterShowsTimeline && bottomOpen) {
            setBottomOpen(false);
        }
    }, [
        presenterShowsToolbar,
        presenterShowsInfoPanel,
        presenterShowsTimeline,
        leftOpen,
        rightOpen,
        bottomOpen,
        setLeftOpen,
        setRightOpen,
        setBottomOpen,
    ]);

    // Clear forced view when camera sync is disabled (allows viewer to freely navigate)
    useEffect(() => {
        if (!presenterSettings.viewSettings.syncViewerCamera) {
            setForcedView(undefined);
        }
    }, [presenterSettings.viewSettings.syncViewerCamera]);

    // New: Laser pointer
    const [pointer, setPointer] = useState<PointerState | null>(null);

    // New: Viewer annotations
    const [viewerAnnotations, setViewerAnnotations] = useState<ViewerAnnotation[]>([]);
    const [annotationMode, setAnnotationMode] = useState<'mark' | 'question' | null>(null);
    const [pendingQuestionPos, setPendingQuestionPos] = useState<Position | null>(null);
    const [questionMessage, setQuestionMessage] = useState('');

    // New: Polls
    const [activePoll, setActivePoll] = useState<Poll | null>(null);
    const [hasVoted, setHasVoted] = useState(false);
    // Outlives a lost connection, after which the same poll arrives again.
    const votedPollRef = useRef<string | null>(null);
    const activePollIdRef = useRef<string | null>(null);
    activePollIdRef.current = activePoll?.id ?? null;
    const [showPollOverlay, setShowPollOverlay] = useState(false);
    const [pollResults, setPollResults] = useState<PollResultsForAudience | null>(null);

    const getActivePollFromSettings = useCallback((settings: PresenterSettings): Poll | null => {
        if (!settings.activePollId) return null;
        const poll = settings.polls.find(p => p.id === settings.activePollId);
        if (!poll || poll.status !== 'active') return null;
        return poll;
    }, []);

    // New: Teams
    const [myTeamId, setMyTeamId] = useState<string | undefined>(undefined);
    const [showTeamSelector, setShowTeamSelector] = useState(false);

    // New: Chat
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [showChat, setShowChat] = useState(false);
    const [lastReadChatId, setLastReadChatId] = useState<string | null>(null);

    // New: Connected Users panel
    const [showViewerList, setShowViewerList] = useState(false);
    const [locationPromptRequest, setLocationPromptRequest] = useState<LocationRequestState | null>(null);
    const [localLocationStatus, setLocalLocationStatus] = useState<LocationSharingStatus>('stopped');
    const [localParticipantLocation, setLocalParticipantLocation] = useState<ParticipantLocation | null>(null);

    // Toast notifications
    const { addToast } = useToast();

    // Annotation toolbar drag - uses unified hook
    const {
        containerRef: toolbarRef,
        handleProps: toolbarDragProps,
        isDragging: isToolbarDragging,
        position: toolbarDragPos,
        setPosition: setToolbarDragPos,
    } = useDraggable({
        enabled: audienceToolsEnabled,
        clampToViewport: true,
        viewportPadding: 8,
    });

    // Reposition toolbar when viewport resizes to keep it visible (only when dragged)
    useEffect(() => {
        const handleResize = () => {
            if (!toolbarRef.current || !toolbarDragPos) return;

            const rect = toolbarRef.current.getBoundingClientRect();
            const width = rect.width || 200;
            const height = rect.height || 48;
            const padding = 8;

            const maxX = window.innerWidth - width - padding;
            const maxY = window.innerHeight - height - padding;
            const minX = padding;
            const minY = padding;

            // Check if toolbar is off-screen in any direction
            const isOffScreen = rect.left < minX || rect.right > window.innerWidth - padding ||
                               rect.top < minY || rect.bottom > window.innerHeight - padding;

            if (isOffScreen) {
                // Calculate clamped position
                let newX = toolbarDragPos?.x ?? rect.left;
                let newY = toolbarDragPos?.y ?? rect.top;

                newX = Math.max(minX, Math.min(newX, maxX));
                newY = Math.max(minY, Math.min(newY, maxY));

                setToolbarDragPos({ x: newX, y: newY });
            }
        };

        window.addEventListener('resize', handleResize);
        // Also run on mount to catch initial off-screen state
        handleResize();
        return () => window.removeEventListener('resize', handleResize);
    }, [toolbarDragPos, setToolbarDragPos, toolbarRef]);

    // New: Offline support
    const [isOffline, setIsOffline] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState<number | null>(null);
    const [syncVersion, setSyncVersion] = useState(0);

    // Connection status
    const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
    const [isSyncing, setIsSyncing] = useState(false); // Brief sync state to prevent flashing
    const [receivedInitialSync, setReceivedInitialSync] = useState(false); // Track if we've received state from host
    const [showShareModal, setShowShareModal] = useState(false);
    const [copied, setCopied] = useState(false);

    // Password state
    const [passwordInput, setPasswordInput] = useState('');
    const [passwordError, setPasswordError] = useState<string | null>(null);

    // Viewer identity - persistent military callsign or profile display name
    const viewerIdRef = useRef<string>(
        safeLocalStorage.getItem('ihl-viewer-id') || (() => {
            const newId = `viewer-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            safeLocalStorage.setItem('ihl-viewer-id', newId);
            return newId;
        })()
    );

    const unreadChats = showChat ? 0 : chatMessages
        .slice(chatMessages.findIndex(message => message.id === lastReadChatId) + 1)
        .filter(message => message.viewerId !== viewerIdRef.current).length;
    const closeChat = () => {
        setLastReadChatId(chatMessages.at(-1)?.id ?? null);
        setShowChat(false);
    };

    // Check if first-time user (no stored name and no profile)
    const storedName = safeLocalStorage.getItem('ihl-viewer-name');
    const hasStoredName = !!storedName;
    const hasProfileName = !!profile?.display_name;

    const [viewerName, setViewerName] = useState(() => {
        // Use stored name if available
        if (storedName) return storedName;
        // Use profile name if logged in
        if (profile?.display_name) return profile.display_name;
        // Empty - will require user to enter name
        return '';
    });

    // Track if we need to show the name entry prompt
    const [needsNameEntry, setNeedsNameEntry] = useState(!hasStoredName && !hasProfileName);
    const [nameInput, setNameInput] = useState('');

    // Dismiss name entry prompt if profile loads with a display name
    useEffect(() => {
        if (profile?.display_name && needsNameEntry) {
            setNeedsNameEntry(false);
            setViewerName(profile.display_name);
        }
    }, [profile?.display_name, needsNameEntry]);

    // Profile modal state
    const [showProfileModal, setShowProfileModal] = useState(false);

    // Ref to hold updatePresenceWithTeam for use in onTeamAssign callback (avoids circular dependency)
    const updatePresenceWithTeamRef = useRef<((teamId: string, teamColor: string) => Promise<void>) | null>(null);
    const pendingCursorRef = useRef<ParticipantCursor | null>(null);
    const cursorFlushTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastCursorSentAtRef = useRef(0);
    const locationWatchIdRef = useRef<number | null>(null);
    const pendingLocationRef = useRef<ParticipantLocation | null>(null);
    const locationFlushTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastLocationSentAtRef = useRef(0);
    const handledLocationRequestIdRef = useRef<string | null>(null);

    // Use the presenter channel hook
    const {
        connected,
        participants,
        error,
        isChannelClosed,
        joinChannel,
        leaveChannel,
        sendAnnotation,
        removeAnnotation,
        sendAnswer,
        removeAnswer,
        sendVote,
        requestTeamJoin,
        requestStateSync,
        updateDisplayName,
        updatePresenceWithTeam,
        sendChatMessage,
        removeChatMessage,
        participantCursors,
        participantLocations,
        broadcastCursor,
        broadcastParticipantLocation,
        broadcastViewerEdit,
    } = usePresenterChannel({
        viewerId: viewerIdRef.current,
        onStateUpdate: useCallback((presenterState: ExtendedPresenterState) => {
            const normalizedState = normalizeScenarioState(presenterState.state);
            const normalizedSlides = presenterState.slides ? normalizeSlides(presenterState.slides) : null;
            const safeSlideIndex = normalizeSlideIndex(
                presenterState.currentSlideIndex,
                normalizedSlides?.length ?? slidesRef.current.length
            );

            setState(normalizedState);
            setCurrentSlideIndex(safeSlideIndex);
            if (normalizedSlides) {
                setSlides(normalizedSlides);
            }
            if (presenterState.scenarioTimeline) {
                setScenarioTimeline(normalizeScenarioTimeline(presenterState.scenarioTimeline));
            }
            // Only apply camera if sync is enabled (check incoming settings, default true)
            if (presenterState.camera && presenterState.presenterSettings?.viewSettings?.syncViewerCamera !== false) {
                const safeCamera = normalizeSlideCamera(presenterState.camera);
                if (safeCamera) setForcedView(safeCamera);
            }
            if (presenterState.tempShapes) {
                setPresenterTempShapes(presenterState.tempShapes);
            }
            if (presenterState.settings) {
                const s = presenterState.settings;
                const normalizedSettings = deserializeSettings(s);
                if (s.unitDefinitions) setUnitDefinitions(s.unitDefinitions as UnitDefinition[]);
                if (s.factions) setFactions(s.factions as FactionDefinition[]);
                setSymbolSize(normalizedSettings.symbolSize);
                setArrowThickness(normalizedSettings.arrowThickness);
                setShowLabels(normalizedSettings.showLabels);
                setShowUnitLabels(normalizedSettings.showUnitLabels);
                setShowStatus(normalizedSettings.showStatus);
                setGridType(normalizedSettings.gridType);
                setGridSize(normalizedSettings.gridSize);
                setGridSnapAnchor(normalizedSettings.gridSnapAnchor);
                setSymbolStandard(normalizedSettings.symbolStandard);
                setMapTheme(normalizedSettings.mapTheme);
                setMapEngine(normalizedSettings.mapEngine);
                setMapTerrainEnabled(normalizedSettings.mapTerrainEnabled);
                setMapTerrainDemProvider(normalizedSettings.mapTerrainDemProvider);
                setMapBuildingsEnabled(normalizedSettings.mapBuildingsEnabled);
                setMapGlobeEnabled(normalizedSettings.mapGlobeEnabled);
                setMapSkyEnabled(normalizedSettings.mapSkyEnabled);
                setMapMaritimeZones(normalizedSettings.mapMaritimeZones);
            }
            const syncedSettings = presenterState.presenterSettings
                ? deserializePresenterSettings(presenterState.presenterSettings)
                : null;

            if (presenterState.presenterSettings) {
                const nextPresenterSettings = syncedSettings || DEFAULT_PRESENTER_SETTINGS;
                setPresenterSettings(nextPresenterSettings);

                const nextActivePoll = getActivePollFromSettings(nextPresenterSettings);
                setActivePoll(prev => {
                    if (prev?.id !== nextActivePoll?.id) {
                        setHasVoted(votedPollRef.current === getPollRunId(nextActivePoll));
                        setShowPollOverlay(Boolean(nextActivePoll && nextPresenterSettings.viewSettings.showAudienceTools));
                    }
                    return nextActivePoll;
                });
            }
            // Extract scenario name from presenter
            if (presenterState.scenarioName) {
                setPresenterScenarioName(presenterState.scenarioName);
            }
            if (presenterState.viewerAnnotations) {
                const received = presenterState.viewerAnnotations;
                setViewerAnnotations(prev => withOwnPrivateItems(received, prev, viewerIdRef.current));
            }
            if (presenterState.advisorMirrorState !== undefined) {
                setAdvisorMirrorState(presenterState.advisorMirrorState);
            }
            // Load chat messages from state sync (for late joiners)
            if (presenterState.chatMessages) {
                const received = presenterState.chatMessages;
                setChatMessages(prev => withOwnPrivateItems(received, prev, viewerIdRef.current));
            }
            setConnectionStatus('connected');
            setIsOffline(false);
            setLastSyncTime(Date.now());
            setIsSyncing(false); // Turn off syncing after initial state received
            setReceivedInitialSync(true); // Mark that we've received state from host

            // Cache state for offline use
            cachePresenterState(
                channelCode,
                normalizedState,
                safeSlideIndex,
                syncVersion + 1,
                syncedSettings || presenterSettings
            );
            setSyncVersion(v => v + 1);
        }, [channelCode, syncVersion, presenterSettings, getActivePollFromSettings]),
        onCameraUpdate: useCallback((camera: CameraState) => {
            const safeCamera = normalizeSlideCamera(camera);
            if (safeCamera) setForcedView(safeCamera);
        }, []),
        onTempShapesUpdate: useCallback((shapes: TempShape[]) => {
            setPresenterTempShapes(shapes);
        }, []),
        onPointerUpdate: useCallback((newPointer: PointerState | null) => {
            setPointer(newPointer);
        }, []),
        onAnnotationAdd: useCallback((annotation: ViewerAnnotation) => {
            setViewerAnnotations(prev => {
                // Check if already exists
                if (prev.find(a => a.id === annotation.id)) return prev;
                return [...prev, annotation];
            });
        }, []),
        onAnnotationRemove: useCallback((annotationId: string) => {
            setViewerAnnotations(prev => prev.filter(a => a.id !== annotationId));
        }, []),
        onAnnotationsClear: useCallback(() => {
            setViewerAnnotations([]);
        }, []),
        onAnswerAdd: useCallback((annotationId: string, answer: AnnotationAnswer) => {
            setViewerAnnotations(prev => prev.map(a =>
                a.id === annotationId
                    ? (a.answers || []).some(existing => existing.id === answer.id)
                        ? a
                        : { ...a, answers: [...(a.answers || []), answer] }
                    : a
            ));
        }, []),
        onAnswerRemove: useCallback((annotationId: string, answerId: string) => {
            setViewerAnnotations(prev => prev.map(a =>
                a.id === annotationId
                    ? { ...a, answers: (a.answers || []).filter(ans => ans.id !== answerId) }
                    : a
            ));
        }, []),
        onPollStart: useCallback((poll: Poll) => {
            setActivePoll(poll);
            setPollResults(null);
            setHasVoted(false);
            setShowPollOverlay(audienceToolsEnabled); // Auto-show only when audience tools are available
        }, [audienceToolsEnabled]),
        onPollResults: setPollResults,
        onPollClose: useCallback((pollId: string) => {
            // The next poll may already be open.
            if (activePollIdRef.current && activePollIdRef.current !== pollId) return;
            setActivePoll(null);
            setHasVoted(false);
            setShowPollOverlay(false);
        }, []),
        onSettingsUpdate: useCallback((settings: PresenterSettings) => {
            const normalizedSettings = deserializePresenterSettings(settings);
            setPresenterSettings(normalizedSettings);

            const nextActivePoll = getActivePollFromSettings(normalizedSettings);
            setActivePoll(prev => {
                if (prev?.id !== nextActivePoll?.id) {
                    setHasVoted(votedPollRef.current === getPollRunId(nextActivePoll));
                    setShowPollOverlay(Boolean(nextActivePoll && normalizedSettings.viewSettings.showAudienceTools));
                }
                return nextActivePoll;
            });
        }, [getActivePollFromSettings]),
        onLocationRequest: useCallback((request: LocationRequestState) => {
            if (request.active) {
                setLocationPromptRequest(request);
            } else {
                setLocationPromptRequest(null);
            }
        }, []),
        onTeamAssign: useCallback((viewerId: string, teamId: string) => {
            if (viewerId === viewerIdRef.current) {
                const nextTeamId = teamId || undefined;
                setMyTeamId(nextTeamId);
                setShowTeamSelector(false);

                // Update presence with team info so host sees the assignment (use ref to avoid circular dep)
                // Use default color if team not found locally yet (race condition with settings sync)
                const team = presenterSettings.teamSettings.teams.find(t => t.id === teamId);
                if (updatePresenceWithTeamRef.current) {
                    updatePresenceWithTeamRef.current(teamId, team?.color || '#6b7280');
                }
            }
        }, [presenterSettings.teamSettings.teams]),
        onDeltaSync: useCallback((deltas: StateDelta[]) => {
            setState(prev => applyDeltas(prev, deltas));
            setLastSyncTime(Date.now());
        }, []),
        // Chat callbacks
        onChatMessageAdd: useCallback((message: ChatMessage) => {
            setChatMessages(prev => {
                // Check if already exists
                if (prev.find(m => m.id === message.id)) return prev;
                return [...prev, message];
            });
        }, []),
        onChatMessageRemove: useCallback((messageId: string) => {
            setChatMessages(prev => prev.filter(m => m.id !== messageId));
        }, []),
        onChatClear: useCallback(() => {
            setChatMessages([]);
        }, []),
        // Handle presenter pausing/ending - go back to waiting screen
        onPresentationPaused: useCallback(() => {
            setReceivedInitialSync(false);
        }, []),
        // Handle channel permanently closed (grace period expired or host ended)
        onChannelClosed: useCallback(() => {
            setReceivedInitialSync(false);
            setConnectionStatus('error');
            addToast({ message: 'This presentation has ended', type: 'info' });
        }, [addToast]),
    });

    const viewerCount = participants.filter(p => !p.isHost).length;
    const presenterDisconnected = connectionStatus === 'connected'
        && receivedInitialSync
        && !participants.some(participant => participant.isHost);
    const cursorBroadcastIntervalMs = useMemo(
        () => getAdaptiveCursorBroadcastIntervalMs(viewerCount),
        [viewerCount]
    );
    const canUseViewerAnnotations = presenterSettings.annotationSettings.enabled
        && presenterSettings.viewerPermissions.canAddAnnotations;

    useEffect(() => {
        if (canUseViewerAnnotations) return;
        setAnnotationMode(null);
        setPendingQuestionPos(null);
        setQuestionMessage('');
    }, [canUseViewerAnnotations]);

    useEffect(() => {
        if (audienceToolsEnabled) return;
        setToolbarMinimized(false);
        setShowChat(false);
        setShowViewerList(false);
        setShowPollOverlay(false);
        setAnnotationMode(null);
        setPendingQuestionPos(null);
        setQuestionMessage('');
    }, [audienceToolsEnabled]);

    useEffect(() => {
        if (canChangeAudienceView) return;
        setIsAudienceSettingsOpen(false);
    }, [canChangeAudienceView]);

    // Refs to prevent effect dependency issues
    const joinChannelRef = useRef(joinChannel);
    const leaveChannelRef = useRef(leaveChannel);
    const hasConnectedRef = useRef(false);

    // Keep refs updated
    useEffect(() => {
        joinChannelRef.current = joinChannel;
        leaveChannelRef.current = leaveChannel;
        updatePresenceWithTeamRef.current = updatePresenceWithTeam;
    }, [joinChannel, leaveChannel, updatePresenceWithTeam]);

    // Initialize offline cache
    useEffect(() => {
        initOfflineCache();
    }, []);

    // Update viewer name when profile loads (for logged-in users)
    // Only update after channel is connected to avoid race condition
    useEffect(() => {
        if (connected && profile?.display_name) {
            // Use profile display name for logged-in users
            setViewerName(profile.display_name);
            // Also update presence in the channel
            updateDisplayName(profile.display_name);
        }
    }, [connected, profile?.display_name, updateDisplayName]);

    // Load cached state on mount
    useEffect(() => {
        const loadCachedState = async () => {
            const cached = await getCachedState(channelCode);
            if (cached) {
                setState(normalizeScenarioState(cached.state));
                setCurrentSlideIndex(normalizeSlideIndex(cached.slideIndex, slidesRef.current.length));
                setSyncVersion(cached.version);
                if (cached.settings) {
                    setPresenterSettings(cached.settings);
                }
            }
        };
        loadCachedState();
    }, [channelCode]);

    // Helper to initiate connection (guarded so we don't double-connect)
    const connectToChannel = useCallback(async () => {
        if (hasConnectedRef.current) return;
        setConnectionStatus('connecting');
        hasConnectedRef.current = true;
        await joinChannelRef.current(channelCode);
    }, [channelCode]);

    // Join channel on mount, once a first-time viewer has given a name (or when channel code changes)
    useEffect(() => {
        if (hasConnectedRef.current) return;
        if (needsNameEntry) return;

        void connectToChannel();

        return () => {
            hasConnectedRef.current = false;
            leaveChannelRef.current();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [channelCode, needsNameEntry]);

    // Update connection status based on hook state
    useEffect(() => {
        if (error) {
            if (error === 'Password required' || error === 'Invalid password') {
                setConnectionStatus('password_required');
                if (error === 'Invalid password') {
                    setPasswordError('Wrong password. Please try again.');
                }
                hasConnectedRef.current = false; // Allow retry with password
            } else {
                setConnectionStatus('error');
                hasConnectedRef.current = false;
            }
        } else if (connected) {
            setConnectionStatus('connected');
            setPasswordError(null);
        }
    }, [connected, error]);

    useEffect(() => {
        if (connectionStatus !== 'connected' || receivedInitialSync) return;

        const initialRetry = window.setTimeout(() => {
            requestStateSync();
        }, 1500);
        const retryInterval = window.setInterval(() => {
            requestStateSync();
        }, 5000);

        return () => {
            window.clearTimeout(initialRetry);
            window.clearInterval(retryInterval);
        };
    }, [connectionStatus, receivedInitialSync, requestStateSync]);

    // Detect offline state
    useEffect(() => {
        const handleOnline = () => setIsOffline(false);
        const handleOffline = () => setIsOffline(true);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    // Handle reconnect
    const handleReconnect = useCallback(async () => {
        setConnectionStatus('connecting');
        hasConnectedRef.current = false;
        await leaveChannelRef.current();
        hasConnectedRef.current = true;
        const success = await joinChannelRef.current(channelCode, passwordInput || undefined);
        if (!success) {
            setConnectionStatus('error');
            hasConnectedRef.current = false;
        }
    }, [channelCode, passwordInput]);

    // Handle password submit
    const handlePasswordSubmit = async () => {
        if (!passwordInput.trim()) return;

        setPasswordError(null);
        setConnectionStatus('connecting');
        setIsSyncing(true); // Show syncing state to prevent flashing
        const success = await joinChannelRef.current(channelCode, passwordInput);
        if (!success) {
            setPasswordError('Invalid password');
            setConnectionStatus('password_required');
            setIsSyncing(false);
        }
        // If success, syncing will be turned off after initial state sync
    };

    // Copy URL to clipboard
    const handleCopyUrl = useCallback(() => {
        const url = `${safeLocation.origin}/view?channel=${channelCode}`;
        void safeClipboard.writeText(url).then((didCopy) => {
            if (!didCopy) return;
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    }, [channelCode]);

    // Handle annotation placement
    const handleMapClick = useCallback((position: Position) => {
        if (!annotationMode || !canUseViewerAnnotations) return;

        // Check max annotations
        const myAnnotations = viewerAnnotations.filter(a => a.viewerId === viewerIdRef.current);
        if (myAnnotations.length >= presenterSettings.annotationSettings.maxPerViewer) {
            return;
        }

        // For question marks, show input modal first
        if (annotationMode === 'question') {
            setPendingQuestionPos(position);
            setQuestionMessage('');
            setAnnotationMode(null);
            return;
        }

        // For regular marks, place immediately
        const annotation: ViewerAnnotation = {
            id: `annotation-${Date.now()}`,
            viewerId: viewerIdRef.current,
            viewerName,
            teamId: myTeamId,
            teamColor: myTeamId
                ? presenterSettings.teamSettings.teams.find(t => t.id === myTeamId)?.color
                : undefined,
            position,
            type: annotationMode,
            timestamp: Date.now(),
            visible: presenterSettings.annotationSettings.defaultVisibility,
        };

        // Add to local state immediately so viewer sees their own mark
        setViewerAnnotations(prev => [...prev, annotation]);
        sendAnnotation(annotation);
        setAnnotationMode(null);
    }, [annotationMode, canUseViewerAnnotations, presenterSettings, viewerAnnotations, viewerName, myTeamId, sendAnnotation]);

    // Handle question submission (with optional message)
    const handleQuestionSubmit = useCallback(() => {
        if (!pendingQuestionPos) return;
        if (!canUseViewerAnnotations) {
            setPendingQuestionPos(null);
            setQuestionMessage('');
            return;
        }

        const annotation: ViewerAnnotation = {
            id: `annotation-${Date.now()}`,
            viewerId: viewerIdRef.current,
            viewerName,
            teamId: myTeamId,
            teamColor: myTeamId
                ? presenterSettings.teamSettings.teams.find(t => t.id === myTeamId)?.color
                : undefined,
            position: pendingQuestionPos,
            type: 'question',
            message: questionMessage.trim() || undefined,
            timestamp: Date.now(),
            visible: presenterSettings.annotationSettings.defaultVisibility,
        };

        setViewerAnnotations(prev => [...prev, annotation]);
        sendAnnotation(annotation);
        setPendingQuestionPos(null);
        setQuestionMessage('');
    }, [pendingQuestionPos, canUseViewerAnnotations, questionMessage, viewerName, myTeamId, presenterSettings, sendAnnotation]);

    // Cancel question placement
    const handleQuestionCancel = useCallback(() => {
        setPendingQuestionPos(null);
        setQuestionMessage('');
    }, []);

    // Handle annotation removal (updates local state and broadcasts)
    const handleAnnotationRemove = useCallback((annotationId: string) => {
        setViewerAnnotations(prev => prev.filter(a => a.id !== annotationId));
        removeAnnotation(annotationId);
    }, [removeAnnotation]);

    // Check if viewer can answer a question based on permission settings
    const canAnswerQuestion = useCallback((annotation: ViewerAnnotation): boolean => {
        const permission = presenterSettings.annotationSettings.answerPermission;
        switch (permission) {
            case 'presenter_only':
                return false; // Viewers cannot answer
            case 'anyone':
                return true;
            case 'presenter_and_team':
                // Check if viewer is on the same team as the questioner
                return myTeamId !== undefined && annotation.teamId === myTeamId;
            default:
                return false;
        }
    }, [presenterSettings.annotationSettings.answerPermission, myTeamId]);

    // Handle answer submission
    const handleAnswerSubmit = useCallback((annotationId: string, message: string) => {
        const answer: AnnotationAnswer = {
            id: `answer-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            annotationId,
            viewerId: viewerIdRef.current,
            viewerName,
            teamId: myTeamId,
            teamColor: myTeamId
                ? presenterSettings.teamSettings.teams.find(t => t.id === myTeamId)?.color
                : undefined,
            message,
            timestamp: Date.now(),
            isPresenter: false,
        };

        // Add to local state immediately
        setViewerAnnotations(prev => prev.map(a =>
            a.id === annotationId
                ? { ...a, answers: [...(a.answers || []), answer] }
                : a
        ));

        // Broadcast to others
        sendAnswer(annotationId, answer);
    }, [viewerName, myTeamId, presenterSettings.teamSettings.teams, sendAnswer]);

    // Handle answer removal
    const handleAnswerRemove = useCallback((annotationId: string, answerId: string) => {
        setViewerAnnotations(prev => prev.map(a =>
            a.id === annotationId
                ? { ...a, answers: (a.answers || []).filter(ans => ans.id !== answerId) }
                : a
        ));
        removeAnswer(annotationId, answerId);
    }, [removeAnswer]);

    // Handle vote submission
    const handleVote = useCallback(async (vote: PollVote) => {
        if (!audienceToolsEnabled || !activePoll || vote.pollId !== activePoll.id) {
            addToast({ message: 'Poll is no longer active.', type: 'error' });
            return false;
        }

        const success = await sendVote(vote);
        if (success) {
            votedPollRef.current = getPollRunId(activePoll);
            setHasVoted(true);
            return true;
        }
        addToast({ message: 'Unable to submit vote. Please try again.', type: 'error' });
        return false;
    }, [activePoll, addToast, audienceToolsEnabled, sendVote]);

    // Handle team selection
    const handleTeamSelect = useCallback((teamId: string) => {
        requestTeamJoin(teamId);
        setMyTeamId(teamId || undefined);
        setShowTeamSelector(false);
    }, [requestTeamJoin]);

    const flushPendingCursor = useCallback(() => {
        if (cursorFlushTimeoutRef.current) {
            clearTimeout(cursorFlushTimeoutRef.current);
            cursorFlushTimeoutRef.current = null;
        }

        const cursor = pendingCursorRef.current;
        if (!cursor) return;

        pendingCursorRef.current = null;
        lastCursorSentAtRef.current = Date.now();
        broadcastCursor(cursor);
    }, [broadcastCursor]);

    useEffect(() => {
        return () => {
            if (cursorFlushTimeoutRef.current) {
                clearTimeout(cursorFlushTimeoutRef.current);
                cursorFlushTimeoutRef.current = null;
            }
        };
    }, []);

    // Handle viewer cursor movement (broadcast to presenter)
    const handleViewerCursorMove = useCallback((position: { lat: number; lng: number } | null) => {
        if (!presenterSettings.cursorSettings.showCursors) return;

        // Compute team color inline to avoid TDZ issues
        const teamColor = myTeamId
            ? presenterSettings.teamSettings.teams.find(t => t.id === myTeamId)?.color
            : undefined;

        const cursor: ParticipantCursor = {
            odUserId: viewerIdRef.current,
            displayName: viewerName,
            teamId: myTeamId,
            teamColor: teamColor,
            position: position ? { lat: position.lat, lng: position.lng } : { lat: 0, lng: 0 },
            timestamp: Date.now(),
            visible: position !== null,
        };

        pendingCursorRef.current = cursor;

        if (position === null) {
            flushPendingCursor();
            return;
        }

        const now = Date.now();
        const elapsedMs = now - lastCursorSentAtRef.current;
        if (elapsedMs >= cursorBroadcastIntervalMs) {
            flushPendingCursor();
            return;
        }

        if (!cursorFlushTimeoutRef.current) {
            cursorFlushTimeoutRef.current = setTimeout(() => {
                flushPendingCursor();
            }, cursorBroadcastIntervalMs - elapsedMs);
        }
    }, [viewerName, myTeamId, presenterSettings.cursorSettings.showCursors, presenterSettings.teamSettings.teams, cursorBroadcastIntervalMs, flushPendingCursor]);

    const buildParticipantLocation = useCallback((
        status: LocationSharingStatus,
        position?: Position,
        accuracyMeters?: number,
        errorMessage?: string
    ): ParticipantLocation => ({
        odUserId: viewerIdRef.current,
        displayName: viewerName || 'Viewer',
        teamId: myTeamId,
        teamColor: myTeamId
            ? presenterSettings.teamSettings.teams.find(t => t.id === myTeamId)?.color
            : undefined,
        position: status === 'sharing' ? position : undefined,
        accuracyMeters: status === 'sharing' ? accuracyMeters : undefined,
        timestamp: Date.now(),
        status,
        visible: status === 'sharing' && Boolean(position),
        errorMessage,
    }), [myTeamId, presenterSettings.teamSettings.teams, viewerName]);

    // A ref, because the browser keeps calling the location callback it was given at the start.
    const sharesLocationWithHostOnlyRef = useRef(false);
    useEffect(() => {
        sharesLocationWithHostOnlyRef.current = presenterSettings.locationSettings.locationVisibility === 'presenter_only';
    }, [presenterSettings.locationSettings.locationVisibility]);

    const flushPendingLocation = useCallback(() => {
        if (locationFlushTimeoutRef.current) {
            clearTimeout(locationFlushTimeoutRef.current);
            locationFlushTimeoutRef.current = null;
        }

        const location = pendingLocationRef.current;
        if (!location) return;

        pendingLocationRef.current = null;
        lastLocationSentAtRef.current = Date.now();
        setLocalParticipantLocation(location);
        setLocalLocationStatus(location.status);
        broadcastParticipantLocation(location, { onlyToHost: sharesLocationWithHostOnlyRef.current });
    }, [broadcastParticipantLocation]);

    const queueLocationBroadcast = useCallback((location: ParticipantLocation, immediate = false) => {
        pendingLocationRef.current = location;
        setLocalParticipantLocation(location);
        setLocalLocationStatus(location.status);

        if (immediate || location.status !== 'sharing') {
            flushPendingLocation();
            return;
        }

        const now = Date.now();
        const elapsedMs = now - lastLocationSentAtRef.current;
        if (elapsedMs >= LOCATION_BROADCAST_INTERVAL_MS) {
            flushPendingLocation();
            return;
        }

        if (!locationFlushTimeoutRef.current) {
            locationFlushTimeoutRef.current = setTimeout(() => {
                flushPendingLocation();
            }, LOCATION_BROADCAST_INTERVAL_MS - elapsedMs);
        }
    }, [flushPendingLocation]);

    const stopLocationSharing = useCallback((status: LocationSharingStatus = 'stopped', message?: string) => {
        if (locationWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
            navigator.geolocation.clearWatch(locationWatchIdRef.current);
            locationWatchIdRef.current = null;
        }
        if (locationFlushTimeoutRef.current) {
            clearTimeout(locationFlushTimeoutRef.current);
            locationFlushTimeoutRef.current = null;
        }
        const location = buildParticipantLocation(status, undefined, undefined, message);
        pendingLocationRef.current = null;
        setLocalParticipantLocation(location);
        setLocalLocationStatus(status);
        broadcastParticipantLocation(location, { onlyToHost: sharesLocationWithHostOnlyRef.current });
    }, [broadcastParticipantLocation, buildParticipantLocation]);

    const startLocationSharing = useCallback(() => {
        setLocationPromptRequest(null);

        if (typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.geolocation) {
            stopLocationSharing('unavailable', 'Geolocation is not supported by this browser.');
            addToast({ message: 'Location sharing is not available in this browser.', type: 'error' });
            return;
        }

        if (!window.isSecureContext) {
            stopLocationSharing('unavailable', 'Location sharing requires HTTPS or localhost.');
            addToast({ message: 'Location sharing requires a secure browser context.', type: 'error' });
            return;
        }

        if (locationWatchIdRef.current !== null) {
            navigator.geolocation.clearWatch(locationWatchIdRef.current);
        }

        queueLocationBroadcast(buildParticipantLocation('pending'), true);

        locationWatchIdRef.current = navigator.geolocation.watchPosition(
            (position) => {
                queueLocationBroadcast(
                    buildParticipantLocation(
                        'sharing',
                        {
                            lat: position.coords.latitude,
                            lng: position.coords.longitude,
                        },
                        position.coords.accuracy
                    ),
                    lastLocationSentAtRef.current === 0
                );
            },
            (error) => {
                const denied = error.code === error.PERMISSION_DENIED;
                stopLocationSharing(
                    denied ? 'denied' : 'error',
                    denied ? 'Location permission was denied.' : error.message || 'Unable to read location.'
                );
                addToast({
                    message: denied ? 'Location permission denied.' : 'Unable to share location.',
                    type: 'error',
                });
            },
            {
                enableHighAccuracy: true,
                maximumAge: 5000,
                timeout: 10000,
            }
        );
    }, [addToast, buildParticipantLocation, queueLocationBroadcast, stopLocationSharing]);

    useEffect(() => {
        return () => {
            if (locationWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
                navigator.geolocation.clearWatch(locationWatchIdRef.current);
                locationWatchIdRef.current = null;
            }
            if (locationFlushTimeoutRef.current) {
                clearTimeout(locationFlushTimeoutRef.current);
                locationFlushTimeoutRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        const settings = presenterSettings.locationSettings;
        if (!settings.requestActive) {
            if (localLocationStatus === 'sharing' || localLocationStatus === 'pending') {
                stopLocationSharing('stopped');
            }
            setLocationPromptRequest(null);
            handledLocationRequestIdRef.current = null;
            return;
        }

        const requestId = settings.requestId || 'active-request';
        if (handledLocationRequestIdRef.current === requestId || localLocationStatus === 'sharing') {
            return;
        }

        handledLocationRequestIdRef.current = requestId;
        setLocationPromptRequest({
            active: true,
            requestId: settings.requestId,
            requestedAt: Date.now(),
        });
    }, [
        localLocationStatus,
        presenterSettings.locationSettings,
        stopLocationSharing,
    ]);

    // Handle name change
    const handleNameChange = useCallback((newName: string) => {
        setViewerName(newName);
        safeLocalStorage.setItem('ihl-viewer-name', newName);
        // Update presence in the channel so other participants see the new name
        updateDisplayName(newName);
    }, [updateDisplayName]);

    // Permission-aware tool mode change handler
    const handleToolModeChange = useCallback((mode: ToolMode) => {
        const perms = presenterSettings?.viewerPermissions;
        if (!perms) return;

        // Check if the requested mode is allowed
        const allowed =
            (mode === ToolMode.SELECT) ||
            (mode === ToolMode.PLACE_UNIT && perms.canPlaceUnits) ||
            (mode === ToolMode.DRAW_ARROW && perms.canDrawArrows) ||
            (mode === ToolMode.PLACE_ZONE && perms.canAddZones) ||
            (mode === ToolMode.MEASURE && perms.canMeasure);

        if (allowed) {
            setToolMode(mode);
        }
    }, [presenterSettings?.viewerPermissions]);

    const allowedViewerToolModes = useMemo(() => {
        const perms = presenterSettings?.viewerPermissions;
        const modes: ToolMode[] = [ToolMode.SELECT];
        if (!perms) {
            return modes;
        }
        if (perms.canPlaceUnits) modes.push(ToolMode.PLACE_UNIT);
        if (perms.canDrawArrows) modes.push(ToolMode.DRAW_ARROW);
        if (perms.canAddZones) modes.push(ToolMode.PLACE_ZONE);
        if (perms.canMeasure) modes.push(ToolMode.MEASURE);
        return modes;
    }, [presenterSettings?.viewerPermissions]);

    useEffect(() => {
        const perms = presenterSettings?.viewerPermissions;
        if (!perms) return;

        const stillAllowed =
            toolMode === ToolMode.SELECT ||
            (toolMode === ToolMode.PLACE_UNIT && perms.canPlaceUnits) ||
            (toolMode === ToolMode.DRAW_ARROW && perms.canDrawArrows) ||
            (toolMode === ToolMode.PLACE_ZONE && perms.canAddZones) ||
            (toolMode === ToolMode.MEASURE && perms.canMeasure);

        if (!stillAllowed) {
            setToolMode(ToolMode.SELECT);
        }
    }, [presenterSettings?.viewerPermissions, toolMode]);

    // Permission-aware state update handler - broadcasts edits to host
    const handleViewerUpdateState = useCallback((newState: ScenarioState) => {
        const perms = presenterSettings?.viewerPermissions;
        if (!perms) return;

        // Determine what changed and broadcast it
        // Compare units
        const newUnits = newState.units.filter(u => !state.units.find(ou => ou.id === u.id));
        const newArrows = newState.arrows.filter(a => !state.arrows.find(oa => oa.id === a.id));
        const newZones = newState.zones.filter(z => !state.zones.find(oz => oz.id === z.id));
        const newRulers = newState.rulers.filter(r => !state.rulers.find(or => or.id === r.id));

        // Broadcast new items if permissions allow
        let nextState = state;
        let didUpdate = false;

        if (perms.canPlaceUnits && newUnits.length > 0) {
            newUnits.forEach(unit => {
                broadcastViewerEdit({ type: 'ADD_UNIT', payload: unit });
            });
            nextState = { ...nextState, units: [...nextState.units, ...newUnits] };
            didUpdate = true;
        }
        if (perms.canDrawArrows && newArrows.length > 0) {
            newArrows.forEach(arrow => {
                broadcastViewerEdit({ type: 'ADD_ARROW', payload: arrow });
            });
            nextState = { ...nextState, arrows: [...nextState.arrows, ...newArrows] };
            didUpdate = true;
        }
        if (perms.canAddZones && newZones.length > 0) {
            newZones.forEach(zone => {
                broadcastViewerEdit({ type: 'ADD_ZONE', payload: zone });
            });
            nextState = { ...nextState, zones: [...nextState.zones, ...newZones] };
            didUpdate = true;
        }
        if (perms.canMeasure && newRulers.length > 0) {
            newRulers.forEach(ruler => {
                broadcastViewerEdit({ type: 'ADD_RULER', payload: ruler });
            });
            nextState = { ...nextState, rulers: [...nextState.rulers, ...newRulers] };
            didUpdate = true;
        }

        if (didUpdate) {
            setState(nextState);
        }
    }, [presenterSettings?.viewerPermissions, state, broadcastViewerEdit]);

    // Handle initial name entry (first-time users)
    const handleNameSubmit = useCallback(() => {
        const trimmed = nameInput.trim();
        if (trimmed.length >= 2) {
            setViewerName(trimmed);
            safeLocalStorage.setItem('ihl-viewer-name', trimmed);
            setNeedsNameEntry(false);
            // Update presence once connected (safe to call even before connect)
            updateDisplayName(trimmed);
        }
    }, [nameInput, updateDisplayName]);

    // Viewers pick a team themselves unless the presenter assigns them, whenever they join.
    const mustChooseTeam = receivedInitialSync
        && !myTeamId
        && !presenterSettings.teamSettings.autoAssign
        && presenterSettings.teamSettings.teams.length > 0;

    // Get my team color
    const myTeamColor = myTeamId
        ? presenterSettings.teamSettings.teams.find(t => t.id === myTeamId)?.color
        : undefined;

    const canMeasure = presenterSettings?.viewerPermissions?.canMeasure ?? false;

    const mergedTempShapes = useMemo(
        () => [...presenterTempShapes, ...viewerTempShapes],
        [presenterTempShapes, viewerTempShapes]
    );

    const visibleParticipantLocations = useMemo(() => {
        const remoteLocations = participantLocations.filter(location => location.odUserId !== viewerIdRef.current);
        return localParticipantLocation
            ? [...remoteLocations, localParticipantLocation]
            : remoteLocations;
    }, [localParticipantLocation, participantLocations]);

    const handleViewerTempShapesUpdate = useCallback((shapes: TempShape[]) => {
        if (!canMeasure) return;
        const presenterIds = new Set(presenterTempShapes.map(shape => shape.id));
        const nextViewerShapes = shapes.filter(shape => !presenterIds.has(shape.id));
        setViewerTempShapes(nextViewerShapes);
    }, [canMeasure, presenterTempShapes]);

    // Filter visible annotations
    const visibleAnnotations = viewerAnnotations.filter(a => {
        // Always show own annotations
        if (a.viewerId === viewerIdRef.current) return true;
        // Show all-visible annotations
        if (a.visible === 'all') return true;
        // Show team-visible annotations to same team members
        if (a.visible === 'team' && a.teamId && a.teamId === myTeamId) return true;
        // Presenter-only annotations are filtered out for viewers
        return false;
    });

    // Render password prompt
    const renderPasswordPrompt = () => (
        <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black/90 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
            <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-5 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-6">
                <div className="flex justify-center mb-4">
                    <div className="w-16 h-16 rounded-full bg-yellow-500/20 flex items-center justify-center">
                        <Lock className="w-8 h-8 text-yellow-500" />
                    </div>
                </div>
                <h2 className="text-xl font-bold text-white text-center mb-2">
                    Password Required
                </h2>
                <p className="text-sm text-gray-400 text-center mb-4">
                    This presentation is password protected
                </p>
                <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handlePasswordSubmit()}
                    placeholder="Enter password"
                    className="w-full bg-black/30 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 mb-3"
                    autoFocus
                />
                {passwordError && (
                    <p className="text-sm text-red-400 mb-3 text-center">{passwordError}</p>
                )}
                <button
                    onClick={handlePasswordSubmit}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-lg transition-colors"
                >
                    Join Presentation
                </button>
            </div>
        </div>
    );

    // Render status badge
    const renderStatusBadge = () => {
        switch (connectionStatus) {
            case 'connecting':
                return (
                    <div className="absolute top-6 left-6 z-[1000] bg-yellow-500 text-black p-3 rounded-xl shadow-[0_0_20px_rgba(234,179,8,0.4)] pointer-events-none border border-yellow-400/50 flex flex-col items-center justify-center gap-1 min-w-[80px] aspect-square transition-all">
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <div className="flex flex-col items-center leading-none mt-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider">Connecting</span>
                        </div>
                    </div>
                );
            case 'error':
            case 'disconnected':
                return (
                    <div
                        className="absolute top-6 left-6 z-[1000] bg-red-500 text-white p-3 rounded-xl shadow-[0_0_20px_rgba(239,68,68,0.4)] border border-red-400/50 flex flex-col items-center justify-center gap-1 min-w-[80px] aspect-square transition-all cursor-pointer hover:bg-red-600"
                        onClick={handleReconnect}
                        title="Click to reconnect"
                    >
                        <WifiOff className="w-6 h-6" />
                        <div className="flex flex-col items-center leading-none mt-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider">
                                {error || 'Disconnected'}
                            </span>
                            <span className="text-[9px] flex items-center gap-1 opacity-75">
                                <RefreshCw className="w-3 h-3" /> Tap to retry
                            </span>
                        </div>
                    </div>
                );
            case 'password_required':
                return null; // Full-screen password prompt shown instead
            case 'connected':
            default:
                // Note: The "not activated" state is now handled by early return above
                return (
                    <div
                        className="absolute top-0 left-0 right-0 z-[1000] flex items-center justify-center pointer-events-none"
                        style={{ top: presenterSettings.viewSettings.showTopBar ? '48px' : '0' }}
                    >
                        <div
                            className="pointer-events-auto bg-[#1a1a1c]/90 backdrop-blur-sm text-white px-4 py-1.5 rounded-b-lg border border-t-0 border-white/10 flex items-center gap-3 transition-all cursor-pointer hover:bg-[#2c2c2e]"
                            onClick={() => setShowProfileModal(true)}
                            title="Click to edit profile"
                        >
                            <div className="flex items-center gap-2">
                                <Eye className="w-4 h-4 text-blue-400" />
                                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-300">Audience View</span>
                            </div>
                            <div className="w-px h-4 bg-white/10" />
                            <div className="flex items-center gap-1.5">
                                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                                <span className="text-[10px] font-medium text-gray-400">Live</span>
                            </div>
                            <div className="w-px h-4 bg-white/10" />
                            <div className="flex items-center gap-1">
                                <Users className="w-3 h-3 text-gray-500" />
                                <span className="text-[10px] font-medium text-gray-500">{viewerCount}</span>
                            </div>
                        </div>
                    </div>
                );
        }
    };

    // Render annotation tools - bottom center horizontal layout (draggable)
    const renderAnnotationTools = () => {
        // Check if presenter has enabled the audience tools
        if (!audienceToolsEnabled) return null;

        const annotationsEnabled = canUseViewerAnnotations;
        const chatEnabled = presenterSettings.chatSettings.enabled;
        const hasAnnotationButtons = annotationsEnabled
            && presenterSettings.annotationSettings.allowedTypes.length > 0;
        const showPollButton = Boolean(activePoll);
        const showViewerListButton = presenterSettings.teamSettings.viewerListVisibility !== 'none';

        // Don't render if nothing is enabled
        if (!hasAnnotationButtons && !chatEnabled && !showPollButton && !showViewerListButton) return null;

        // If minimized locally, render a restore button with notification badges
        if (toolbarMinimized) {
            const leftOffset = (panelsReserveMapSpace && leftOpen && presenterSettings.viewSettings.showToolbar) ? scaledLeftWidth + 24 : 24;
            const hasActivePoll = activePoll && !hasVoted;
            const totalNotifications = unreadChats + (hasActivePoll ? 1 : 0);

            return (
                <button
                    onClick={() => setToolbarMinimized(false)}
                    className="fixed z-[1000] h-10 w-10 rounded-full border border-white/10 bg-[#1a1a1c]/90 text-gray-300 shadow-lg backdrop-blur-sm transition-all hover:bg-white/10 hover:text-white"
                    style={{
                        left: isMobileViewport ? 'calc(var(--safe-left) + 12px)' : `${leftOffset}px`,
                        top: isMobileViewport ? 'calc(var(--safe-top) + 56px)' : '64px',
                    }}
                    title="Show audience tools"
                >
                    <GripVertical className="w-5 h-5" />
                    {totalNotifications > 0 && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full text-[10px] font-bold flex items-center justify-center text-white">
                            {totalNotifications > 99 ? '99+' : totalNotifications}
                        </span>
                    )}
                    {hasActivePoll && (
                        <span className="absolute -bottom-1 -right-1 w-3 h-3 bg-yellow-500 rounded-full animate-ping" />
                    )}
                </button>
            );
        }

        const myAnnotationCount = viewerAnnotations.filter(a => a.viewerId === viewerIdRef.current).length;
        const canAddMore = myAnnotationCount < presenterSettings.annotationSettings.maxPerViewer;

        // Calculate responsive positioning based on panel states (only used if not dragged)
        const showsOpenTimeline = presenterSettings.viewSettings.showTimeline && bottomOpen;
        const bottomOffset = showsOpenTimeline
            ? scaledBottomHeight + 24
            : presenterSettings.viewSettings.showTimeline ? 44 : 24;

        // Calculate right offset like legend does - position from right edge, accounting for info panel
        const rightOffset = (panelsReserveMapSpace && rightOpen && presenterSettings.viewSettings.showInfoPanel)
            ? scaledRightWidth + 20
            : 20;

        // Use dragged position if available OR during active drag, otherwise use calculated position
        // Check isToolbarDragging to switch positioning immediately when drag starts (not just on drag end)
        const positionStyle: React.CSSProperties = isToolbarDragging || toolbarDragPos
            ? {
                left: `${toolbarDragPos?.x ?? 0}px`,
                top: `${toolbarDragPos?.y ?? 0}px`,
                right: 'auto',
                bottom: 'auto',
                transform: 'none'
            }
            : isMobileViewport
                ? {
                    left: 'var(--safe-left)',
                    right: 'var(--safe-right)',
                    width: 'fit-content',
                    marginInline: 'auto',
                    // Above the scale and the legend button, which take the lowest row.
                    bottom: `calc(${bottomOffset + (showsOpenTimeline ? 40 : 56)}px + var(--safe-bottom))`,
                    transform: 'none',
                }
                : {
                // Use right/bottom positioning like MapLegend - naturally stays in viewport
                right: `${rightOffset}px`,
                bottom: `${bottomOffset}px`,
                left: 'auto',
                transform: 'none'
            };

        return (
            <div
                ref={toolbarRef}
                className={`absolute z-[1000] max-w-[calc(100vw-var(--safe-left)-var(--safe-right)-16px)] overflow-x-auto bg-[#1a1a1c]/90 backdrop-blur-sm border border-white/10 rounded-xl p-1 flex items-center gap-1 ${isToolbarDragging ? 'shadow-lg ring-1 ring-blue-500/50 cursor-grabbing' : 'transition-all duration-300'}`}
                style={positionStyle}
            >
                {/* Drag handle */}
                <div
                    {...toolbarDragProps}
                    className="px-2 py-3 -my-1 text-gray-500 hover:text-gray-300 transition-colors touch-none"
                    title="Drag to move"
                >
                    <GripVertical className="w-5 h-5" />
                </div>

                {annotationsEnabled && presenterSettings.annotationSettings.allowedTypes.includes('mark') && (
                    <button
                        onClick={() => setAnnotationMode(annotationMode === 'mark' ? null : 'mark')}
                        disabled={!canAddMore}
                        className={`p-2.5 rounded-lg transition-all ${
                            annotationMode === 'mark'
                                ? 'bg-blue-600 text-white'
                                : 'text-gray-300 hover:bg-white/10'
                        } ${!canAddMore ? 'opacity-50 cursor-not-allowed' : ''}`}
                        title="Mark a point"
                    >
                        <MapPin className="w-5 h-5" />
                    </button>
                )}
                {annotationsEnabled && presenterSettings.annotationSettings.allowedTypes.includes('question') && (
                    <button
                        onClick={() => setAnnotationMode(annotationMode === 'question' ? null : 'question')}
                        disabled={!canAddMore}
                        className={`p-2.5 rounded-lg transition-all ${
                            annotationMode === 'question'
                                ? 'bg-blue-600 text-white'
                                : 'text-gray-300 hover:bg-white/10'
                        } ${!canAddMore ? 'opacity-50 cursor-not-allowed' : ''}`}
                        title="Mark a question"
                    >
                        <HelpCircle className="w-5 h-5" />
                    </button>
                )}
                {/* Chat button with divider */}
                {chatEnabled && (
                    <>
                        {hasAnnotationButtons && (
                            <div className="w-px h-6 bg-white/10 mx-0.5 self-center" />
                        )}
                        <button
                            onClick={() => (showChat ? closeChat() : setShowChat(true))}
                            className={`p-2.5 rounded-lg transition-all relative ${
                                showChat
                                    ? 'bg-blue-600 text-white'
                                    : 'text-gray-300 hover:bg-white/10'
                            }`}
                            title="Chat"
                        >
                            <MessageSquare className="w-5 h-5" />
                            {unreadChats > 0 && (
                                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-[9px] font-bold flex items-center justify-center text-white">
                                    {unreadChats > 99 ? '99+' : unreadChats}
                                </span>
                            )}
                        </button>
                    </>
                )}
                {/* Polls button */}
                {showPollButton && (
                    <>
                    {(hasAnnotationButtons || chatEnabled) && <div className="w-px h-6 bg-white/10 mx-0.5 self-center" />}
                    <button
                        onClick={() => activePoll && setShowPollOverlay(!showPollOverlay)}
                        className={`p-2.5 rounded-lg transition-all relative ${
                            activePoll
                                ? showPollOverlay
                                    ? 'bg-yellow-600 text-white'
                                    : 'bg-yellow-600/50 text-yellow-200 animate-pulse'
                                : 'text-gray-500 cursor-not-allowed'
                        }`}
                        title={activePoll ? (showPollOverlay ? 'Hide Poll' : 'Answer Poll') : 'No active poll'}
                        disabled={!activePoll}
                    >
                        <BarChart3 className="w-5 h-5" />
                        {activePoll && !hasVoted && !showPollOverlay && (
                            <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full animate-ping" />
                        )}
                    </button>
                    </>
                )}
                {/* Users button - show when visibility allows */}
                {showViewerListButton && (
                    <>
                        {(hasAnnotationButtons || chatEnabled || showPollButton) && <div className="w-px h-6 bg-white/10 mx-0.5 self-center" />}
                        <button
                            onClick={() => setShowViewerList(!showViewerList)}
                            className={`p-2.5 rounded-lg transition-all ${
                                showViewerList
                                    ? 'bg-blue-600 text-white'
                                    : 'text-gray-300 hover:bg-white/10'
                            }`}
                            title="Users"
                        >
                            <Users className="w-5 h-5" />
                        </button>
                    </>
                )}

                {/* Minimize button */}
                <div className="w-px h-6 bg-white/10 mx-0.5 self-center" />
                <button
                    onClick={() => setToolbarMinimized(true)}
                    className="p-2.5 rounded-lg text-gray-400 hover:text-gray-200 hover:bg-white/10 transition-all"
                    title="Minimize"
                >
                    <Minus className="w-5 h-5" />
                </button>
            </div>
        );
    };

    // Render team badge
    const renderTeamBadge = () => {
        if (!presenterSettings.teamSettings.enabled || !myTeamId) return null;

        const team = presenterSettings.teamSettings.teams.find(t => t.id === myTeamId);
        if (!team) return null;

        return (
            <div
                className="absolute top-6 right-6 z-[1000] bg-[#1a1a1c]/90 border border-white/10 rounded-xl px-3 py-2 flex items-center gap-2 cursor-pointer hover:bg-white/10"
                onClick={() => presenterSettings.teamSettings.allowTeamSwitch && setShowTeamSelector(true)}
            >
                <div
                    className="w-4 h-4 rounded-full"
                    style={{ backgroundColor: team.color }}
                />
                <span className="text-sm text-white font-medium">{team.name}</span>
            </div>
        );
    };

    // Share modal
    const renderShareModal = () => {
        if (!showShareModal) return null;

        const shareUrl = `${window.location.origin}/view?channel=${channelCode}`;
        const qrDataUrl = createQrCodeDataUrl(shareUrl);

        return (
            <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6">
                <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-4 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-6">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-bold text-white">Share Presentation</h2>
                        <button
                            onClick={() => setShowShareModal(false)}
                            className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* QR Code */}
                    <div className="bg-white rounded-xl p-4 mb-4 flex items-center justify-center">
                        {qrDataUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                                src={qrDataUrl}
                                alt="QR Code"
                                className="w-48 h-48"
                            />
                        ) : (
                            <div className="w-48 h-48 bg-gray-100 rounded-lg flex items-center justify-center">
                                <QrCode className="w-16 h-16 text-gray-400" />
                            </div>
                        )}
                    </div>

                    {/* URL */}
                    <div className="mb-4">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1 block">
                            Share Link
                        </label>
                        <div className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center">
                            <input
                                type="text"
                                value={shareUrl}
                                readOnly
                                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm font-mono text-white"
                            />
                            <button
                                onClick={handleCopyUrl}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-500 min-[420px]:w-auto"
                            >
                                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                {copied ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                    </div>

                    {/* Viewer count */}
                    <div className="flex items-center justify-center gap-2 text-gray-400 text-sm">
                        <Users className="w-4 h-4" />
                        <span>{viewerCount} viewer{viewerCount !== 1 ? 's' : ''} connected</span>
                    </div>
                </div>
            </div>
        );
    };

    // Show name entry prompt for first-time users
    useEffect(() => {
        const updateAdvisorBounds = () => {
            const container = mapContainerRef.current;
            if (!container) return;
            const rect = container.getBoundingClientRect();

            if (rect.width <= 0 || rect.height <= 0) return;

            const next = {
                left: rect.left,
                top: rect.top,
                right: rect.right,
                bottom: rect.bottom,
            };

            setAdvisorMapBounds(prev => {
                if (
                    prev &&
                    Math.abs(prev.left - next.left) < 0.5 &&
                    Math.abs(prev.top - next.top) < 0.5 &&
                    Math.abs(prev.right - next.right) < 0.5 &&
                    Math.abs(prev.bottom - next.bottom) < 0.5
                ) {
                    return prev;
                }
                return next;
            });
        };

        updateAdvisorBounds();
        window.addEventListener('resize', updateAdvisorBounds);

        let resizeObserver: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
            resizeObserver = new ResizeObserver(updateAdvisorBounds);
            resizeObserver.observe(mapContainerRef.current);
        }

        return () => {
            window.removeEventListener('resize', updateAdvisorBounds);
            resizeObserver?.disconnect();
        };
    }, [
        leftOpen,
        rightOpen,
        bottomOpen,
        presenterSettings.viewSettings.showTopBar,
        presenterSettings.viewSettings.showToolbar,
        presenterSettings.viewSettings.showInfoPanel,
        presenterSettings.viewSettings.showTimeline,
    ]);

    if (needsNameEntry) {
        return (
            <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
                <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-5 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-6">
                    <h2 className="text-lg font-bold text-white mb-2">Welcome</h2>
                    <p className="text-sm text-gray-400 mb-4">Enter your display name to join the presentation.</p>
                    <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleNameSubmit()}
                        placeholder="Your name"
                        maxLength={20}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-500 mb-4 focus:outline-none focus:border-blue-500"
                        autoFocus
                    />
                    <button
                        onClick={handleNameSubmit}
                        disabled={nameInput.trim().length < 2}
                        className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
                    >
                        Continue
                    </button>
                </div>
            </div>
        );
    }

    // Show channel closed message if the presentation has permanently ended
    if (isChannelClosed) {
        return (
            <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-[#0a0a0c] px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
                <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-5 text-center shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-8">
                    <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-500/10 flex items-center justify-center">
                        <X className="w-10 h-10 text-red-400" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-3">Presentation Ended</h2>
                    <p className="text-gray-400 mb-6">
                        This presentation has ended and the channel is no longer available.
                    </p>
                    <button
                        onClick={() => safeLocation.navigate('/')}
                        className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-lg transition-colors"
                    >
                        Go to Home
                    </button>
                </div>
            </div>
        );
    }

    // Show password prompt if needed
    if (connectionStatus === 'password_required') {
        return renderPasswordPrompt();
    }

    // Show syncing overlay while waiting for initial state after password auth
    if (isSyncing) {
        return (
            <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-12 h-12 text-blue-500 animate-spin" />
                    <p className="text-white text-sm font-medium">Syncing...</p>
                </div>
            </div>
        );
    }

    // Block sandbox access until presentation is activated (presenter goes live)
    if (connectionStatus === 'connected' && !receivedInitialSync) {
        return (
            <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-[#0a0a0c] px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
                <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-5 text-center shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-8">
                    <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-yellow-500/10 flex items-center justify-center">
                        <Clock className="w-10 h-10 text-yellow-400" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-3">Presentation Not Activated</h2>
                    <p className="text-gray-400 mb-6">
                        The presenter hasn&apos;t started the session yet. This page will automatically update when the presentation begins.
                    </p>
                    <div className="flex items-center justify-center gap-2 text-gray-500 text-sm">
                        <Users className="w-4 h-4" />
                        <span>{viewerCount} viewer{viewerCount !== 1 ? 's' : ''} waiting</span>
                    </div>
                </div>
            </div>
        );
    }

    // Toggle functions for panels
    const toggleLeft = () => setLeftOpen(prev => !prev);
    const toggleRight = () => setRightOpen(prev => !prev);
    const toggleBottom = () => setBottomOpen(prev => !prev);

    // No-op handlers for read-only components
    const noop = () => {};
    const audienceAdvisorInteractive = presenterSettings.viewSettings.showIHLAdvisor
        && presenterSettings.viewSettings.audienceAIAdvisorMode === 'INTERACTIVE';

    return (
        <div className={`h-dvh w-screen overflow-hidden relative ${themeColors.bgMain}`}>
            {/* Toast notifications */}
            <ToastContainer />
            {presenterDisconnected && (
                <div className="fixed left-1/2 top-[calc(var(--safe-top)+0.75rem)] z-[1400] flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-sm font-medium text-amber-100 shadow-lg backdrop-blur">
                    <WifiOff className="h-4 w-4 shrink-0 text-amber-200" />
                    <span>Presenter disconnected. Waiting for reconnect.</span>
                </div>
            )}

            {/* TOP BAR */}
            {presenterSettings.viewSettings.showTopBar && (
                <TopBar
                    scenarioName={presenterScenarioName || `Channel: ${channelCode}`}
                    onRename={noop}
                    onNew={noop}
                    onExport={noop}
                    onImport={noop}
                    onOpenSettings={() => {
                        if (canChangeAudienceView) {
                            setIsAudienceSettingsOpen(true);
                        }
                    }}
                    onAddImage={noop}
                    uiTheme={uiTheme}
                    colorMode={localColorMode}
                    viewMode="STANDARD"
                    onSetViewMode={noop}
                    isLinting={false}
                    mapEngine={mapEngine}
                    onSetMapEngine={handleSetMapEngine}
                    mapTheme={mapTheme}
                    onSetMapTheme={handleSetMapTheme}
                    mapGlobeEnabled={mapGlobeEnabled}
                    onSetMapGlobeEnabled={setMapGlobeEnabled}
                    mapSkyEnabled={mapSkyEnabled}
                    onSetMapSkyEnabled={setMapSkyEnabled}
                    onOpenProfile={noop}
                    onStartPresentation={noop}
                    isPresenting={false}
                    isAudienceView={true}
                    viewerName={viewerName}
                    activeProjectName={null}
                    hasUnsavedCloudChanges={false}
                    canOpenSettings={canChangeAudienceView}
                    displaySettingsProps={{
                        showGrid,
                        setShowGrid,
                        snapToGrid,
                        setSnapToGrid,
                        symbolSize,
                        setSymbolSize,
                        arrowThickness,
                        setArrowThickness,
                        gridType,
                        setGridType,
                        gridSize,
                        setGridSize,
                        gridSnapAnchor,
                        setGridSnapAnchor,
                        showLabels,
                        setShowLabels,
                        showUnitLabels,
                        setShowUnitLabels,
                        showStatus,
                        setShowStatus,
                    }}
                />
            )}

            {/* IHL ADVISOR - Read-only for audience */}
            {presenterSettings.viewSettings.showIHLAdvisor && (
                <Suspense fallback={null}>
                    <AdvisorPanel
                        currentState={state}
                        slides={slides}
                        currentSlideIndex={currentSlideIndex}
                        mapBounds={advisorMapBounds || undefined}
                        rightPanelOpen={panelsReserveMapSpace && rightOpen && presenterSettings.viewSettings.showInfoPanel}
                        leftPanelOpen={panelsReserveMapSpace && leftOpen && presenterSettings.viewSettings.showToolbar}
                        bottomPanelOpen={bottomOpen && presenterSettings.viewSettings.showTimeline}
                        scaledLeftWidth={scaledLeftWidth}
                        scaledRightWidth={scaledRightWidth}
                        scaledBottomHeight={scaledBottomHeight}
                        uiTheme={uiTheme}
                        onUpdateState={noop}
                        interactionMode={audienceAdvisorInteractive ? 'interactive' : 'readOnlyMirror'}
                        mirroredState={advisorMirrorState}
                    />
                </Suspense>
            )}

            {/* LEFT PANEL - Toolbar */}
            {presenterSettings.viewSettings.showToolbar && (
                <div className={`absolute top-0 left-0 h-full z-20 transition-transform duration-300 ease-in-out ${leftOpen ? 'translate-x-0' : '-translate-x-full'}`} style={{ top: presenterSettings.viewSettings.showTopBar ? '48px' : '0' }}>
                    <div className={`h-full border-r backdrop-blur-sm overflow-hidden flex flex-col ${themeColors.panelBg} ${themeColors.panelBorder}`} style={{ width: `${scaledLeftWidth}px`, maxWidth: 'calc(100vw - var(--safe-left) - var(--safe-right) - 40px)' }}>
                        <Toolbar
                            toolMode={toolMode} setToolMode={handleToolModeChange}
                            selectedFaction={selectedFaction} setSelectedFaction={setSelectedFaction}
                            selectedUnitType={selectedUnitType} setSelectedUnitType={setSelectedUnitType}
                            unitDefinitions={unitDefinitions} setUnitDefinitions={setUnitDefinitions}
                            factions={factions} setFactions={setFactions}
                            arrowThickness={arrowThickness} setArrowThickness={setArrowThickness}
                            colorMode={localColorMode}
                            symbolStandard={symbolStandard}
                            mapTheme={mapTheme}
                            selectedZoneShape={selectedZoneShape} setSelectedZoneShape={setSelectedZoneShape}
                            selectedZoneColor={selectedZoneColor} setSelectedZoneColor={setSelectedZoneColor}
                            selectedZoneLabel={selectedZoneLabel} setSelectedZoneLabel={setSelectedZoneLabel}
                            selectedPenColor={selectedPenColor} setSelectedPenColor={setSelectedPenColor}
                            markPersistence={markPersistence} setMarkPersistence={setMarkPersistence}
                            selectedArrowColor={selectedArrowColor} setSelectedArrowColor={setSelectedArrowColor}
                            selectedArrowLabel={selectedArrowLabel} setSelectedArrowLabel={setSelectedArrowLabel}
                            uiTheme={uiTheme}
                            activeArrowType={activeArrowType}
                            setActiveArrowType={setActiveArrowType}
                            activeArrowPathMode="STRAIGHT"
                            setActiveArrowPathMode={noop}
                            readOnly={allowedViewerToolModes.length === 1}
                            allowedToolModes={allowedViewerToolModes}
                            canEditLibrary={false}
                            canEditFactions={false}
                        />
                    </div>
                    <button
                        onClick={toggleLeft}
                        aria-label={leftOpen ? "Collapse sandbox panel" : "Expand sandbox panel"}
                        aria-expanded={leftOpen}
                        className={`absolute top-1/2 -translate-y-1/2 left-full w-6 h-28 border border-l-0 rounded-r-md flex flex-col items-center justify-center gap-1 z-50 transition-colors ${themeColors.panelButtonBg} ${themeColors.panelBorder}`}
                    >
                        {leftOpen ? <ChevronLeft size={10} className={themeColors.sideButtonText} /> : <ChevronRight size={10} className={themeColors.sideButtonText} />}
                        <span className={`[writing-mode:vertical-rl] rotate-180 text-[9px] font-bold uppercase tracking-wider ${themeColors.sideButtonText}`}>Sandbox</span>
                    </button>
                </div>
            )}

            {/* RIGHT PANEL - InfoPanel */}
            {presenterSettings.viewSettings.showInfoPanel && (
                <div className={`absolute top-0 right-0 h-full z-20 transition-transform duration-300 ease-in-out ${rightOpen ? 'translate-x-0' : 'translate-x-full'}`} style={{ top: presenterSettings.viewSettings.showTopBar ? '48px' : '0' }}>
                    <div className={`h-full border-l backdrop-blur-sm overflow-hidden flex flex-col ${themeColors.panelBg} ${themeColors.panelBorder}`} style={{ width: `${scaledRightWidth}px`, maxWidth: 'calc(100vw - var(--safe-left) - var(--safe-right) - 40px)' }}>
                        <AudienceInfoPanel
                            currentState={state}
                            selection={selection}
                            colorMode={localColorMode}
                            mapTheme={mapTheme}
                            unitDefinitions={unitDefinitions}
                            factions={factions}
                            uiTheme={uiTheme}
                        />
                    </div>
                    <button
                        onClick={toggleRight}
                        aria-label={rightOpen ? "Collapse intelligence panel" : "Expand intelligence panel"}
                        aria-expanded={rightOpen}
                        className={`absolute top-1/2 -translate-y-1/2 right-full w-6 h-28 border border-r-0 rounded-l-md flex flex-col items-center justify-center gap-1 z-50 transition-colors ${themeColors.panelButtonBg} ${themeColors.panelBorder}`}
                    >
                        {rightOpen ? <ChevronRight size={10} className={themeColors.sideButtonText} /> : <ChevronLeft size={10} className={themeColors.sideButtonText} />}
                        <span className={`[writing-mode:vertical-rl] text-[9px] font-bold uppercase tracking-wider ${themeColors.sideButtonText}`}>Intelligence</span>
                    </button>
                </div>
            )}

            {/* BOTTOM TIMELINE */}
            {presenterSettings.viewSettings.showTimeline && (
                <div
                    className="absolute bottom-0 z-30 transition-all duration-300 ease-in-out"
                    style={{
                        height: bottomOpen
                            ? panelsReserveMapSpace ? `${scaledBottomHeight}px` : `calc(min(55dvh, ${scaledBottomHeight}px) + var(--safe-bottom))`
                            : 'calc(20px + var(--safe-bottom))',
                        left: panelsReserveMapSpace
                            ? presenterSettings.viewSettings.showToolbar && leftOpen ? `${scaledLeftWidth}px` : '0'
                            : 'var(--safe-left)',
                        right: panelsReserveMapSpace
                            ? presenterSettings.viewSettings.showInfoPanel && rightOpen ? `${scaledRightWidth}px` : '0'
                            : 'var(--safe-right)',
                        paddingBottom: bottomOpen ? 'var(--safe-bottom)' : '0',
                    }}
                >
                    <div className={`relative w-full h-full backdrop-blur-sm border-t ${themeColors.panelBg} ${themeColors.panelBorder}`}>
                        <div className="absolute -top-5 left-1/2 -translate-x-1/2 z-40">
                            <button
                                onClick={toggleBottom}
                                aria-label={bottomOpen ? "Collapse timeline" : "Expand timeline"}
                                aria-expanded={bottomOpen}
                                className={`h-5 px-4 border border-b-0 rounded-t-md flex items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-wider ${themeColors.panelButtonBg} ${themeColors.panelBorder} ${themeColors.sideButtonText}`}
                            >
                                {bottomOpen ? <ChevronDown size={10} /> : <ChevronUp size={10} />} Timeline
                            </button>
                        </div>
                        {bottomOpen ? (
                            <Timeline
                                slides={slides}
                                currentSlideIndex={currentSlideIndex}
                                setCurrentSlideIndex={noop}
                                scenarioTimeline={scenarioTimeline}
                                onSetTimelineMode={noop}
                                onSetScenarioTime={noop}
                                onAddTimelineEvent={() => ''}
                                onRecordCurrentStateAtTime={noop}
                                onGenerateTimelineFromPhases={noop}
                                onAddSlide={noop}
                                onCopySlide={noop}
                                onDeleteSlide={noop}
                                onMoveSlide={noop}
                                onRenameSlide={noop}
                                onUpdateSlideTiming={noop}
                                onUpdateSlidePhaseType={noop}
                                uiTheme={uiTheme}
                                readOnly={true}
                            />
                        ) : (
                            <div className={`w-full h-full flex items-center justify-between px-8 cursor-pointer transition-colors ${uiTheme === 'LIGHT' ? 'hover:bg-slate-100' : 'hover:bg-[#2c2c2e]'}`} onClick={toggleBottom}>
                                <TimelineCollapsedSummary
                                    slide={slides[normalizeSlideIndex(currentSlideIndex, slides.length)]}
                                    currentSlideIndex={currentSlideIndex}
                                    slideCount={slides.length}
                                    scenarioTimeline={scenarioTimeline}
                                    uiTheme={uiTheme}
                                    textClassName={themeColors.sideButtonText}
                                />
                            </div>
                        )}
                    </div>
                </div>
            )}

            {renderStatusBadge()}
            {renderShareModal()}
            {renderAnnotationTools()}
            {renderTeamBadge()}

            {/* Offline indicator */}
            <OfflineIndicator
                isOffline={isOffline && connectionStatus !== 'connected'}
                lastSyncTime={lastSyncTime || undefined}
                onRetry={handleReconnect}
                isRetrying={connectionStatus === 'connecting'}
            />

            <AudienceLocationPrompt
                request={locationPromptRequest}
                status={localLocationStatus}
                requestActive={presenterSettings.locationSettings.requestActive}
                onDecline={() => {
                    setLocationPromptRequest(null);
                    stopLocationSharing('denied', 'Viewer declined the in-app prompt.');
                }}
                onShare={startLocationSharing}
                onStop={() => stopLocationSharing('stopped')}
            />

            {/* Team selector modal */}
            {(showTeamSelector || mustChooseTeam) && presenterSettings.teamSettings.enabled && (
                <TeamSelector
                    teams={presenterSettings.teamSettings.teams}
                    currentTeamId={myTeamId}
                    onSelectTeam={handleTeamSelect}
                    allowSwitch={presenterSettings.teamSettings.allowTeamSwitch}
                    viewerName={viewerName}
                />
            )}

            {/* Viewer profile modal */}
            <ViewerProfileModal
                isOpen={showProfileModal}
                onClose={() => setShowProfileModal(false)}
                viewerName={viewerName}
                onNameChange={handleNameChange}
                participants={participants}
                channelCode={channelCode}
            />

            {/* Audience settings modal */}
            {canChangeAudienceView && (
                <AudienceSettingsModal
                    isOpen={isAudienceSettingsOpen}
                    onClose={() => setIsAudienceSettingsOpen(false)}
                    uiTheme={uiTheme}
                    setUiTheme={setUiTheme}
                    uiScale={uiScale}
                    setUiScale={setUiScale}
                    colorMode={localColorMode}
                    setColorMode={setLocalColorMode}
                />
            )}

            {/* Poll voter overlay */}
            {audienceToolsEnabled && activePoll && showPollOverlay && (
                <PollVoter
                    key={activePoll.id}
                    poll={activePoll}
                    viewerId={viewerIdRef.current}
                    viewerName={viewerName}
                    teamId={myTeamId}
                    teamColor={myTeamColor}
                    onVote={handleVote}
                    hasVoted={hasVoted}
                    results={pollResults?.pollId === activePoll.id ? pollResults : null}
                    onClose={() => setShowPollOverlay(false)}
                />
            )}
            {audienceToolsEnabled && !activePoll && pollResults?.isFinal && (
                <PollAudienceResults results={pollResults} onClose={() => setPollResults(null)} />
            )}

            {/* Chat panel */}
            <ChatPanel
                isOpen={audienceToolsEnabled && presenterSettings.chatSettings.enabled && showChat}
                onClose={closeChat}
                messages={chatMessages}
                onSendMessage={(msg) => {
                    void sendChatMessage(msg).then(success => {
                        if (!success) {
                            addToast({ message: 'Message failed to send.', type: 'error' });
                        }
                    });
                }}
                onRemoveMessage={(id) => {
                    removeChatMessage(id);
                    setChatMessages(prev => prev.filter(m => m.id !== id));
                }}
                viewerId={viewerIdRef.current}
                viewerName={viewerName}
                teamId={myTeamId}
                teamColor={myTeamColor}
                chatSettings={presenterSettings.chatSettings}
                participants={participants}
                teams={presenterSettings.teamSettings.teams}
            />

            {/* Connected Users panel */}
            <ViewerListPanel
                isOpen={audienceToolsEnabled && showViewerList}
                onClose={() => setShowViewerList(false)}
                participants={participants}
                teams={presenterSettings.teamSettings.teams}
                myUserId={viewerIdRef.current}
                myTeamId={myTeamId}
                visibility={presenterSettings.teamSettings.viewerListVisibility}
                allowTeamSwitch={presenterSettings.teamSettings.allowTeamSwitch}
                onRequestTeamChange={handleTeamSelect}
            />

            {/* Map Container - positioned based on visible panels */}
            <div
                ref={mapContainerRef}
                className="absolute z-10"
                style={{
                    top: presenterSettings.viewSettings.showTopBar ? '48px' : '0',
                    left: panelsReserveMapSpace && presenterSettings.viewSettings.showToolbar && leftOpen ? `${scaledLeftWidth}px` : '0',
                    right: panelsReserveMapSpace && presenterSettings.viewSettings.showInfoPanel && rightOpen ? `${scaledRightWidth}px` : '0',
                    bottom: presenterSettings.viewSettings.showTimeline
                        ? bottomOpen
                            ? panelsReserveMapSpace ? `${scaledBottomHeight}px` : `calc(min(55dvh, ${scaledBottomHeight}px) + var(--safe-bottom))`
                            : 'calc(20px + var(--safe-bottom))'
                        : '0',
                }}
            >
                <MapBoard
                    state={state}
                    // Permission-aware props for collaborative editing
                    toolMode={annotationMode ? ToolMode.SELECT : toolMode}
                    onSetToolMode={handleToolModeChange}
                    selectedFaction={selectedFaction}
                    selectedUnitType={selectedUnitType}
                    unitDefinitions={unitDefinitions}
                    factions={factions}
                    selection={selection}
                    onSelect={setSelection}
                    onUpdateState={handleViewerUpdateState}

                    // Synced Display Props
                    symbolSize={symbolSize}
                    arrowThickness={arrowThickness}
                    showLabels={showLabels}
                    showUnitLabels={showUnitLabels}
                    setShowUnitLabels={() => {}}
                    showStatus={showStatus}
                    showGrid={showGrid}
                    snapToGrid={snapToGrid}
                    gridType={gridType}
                    gridSize={gridSize}
                    gridSnapAnchor={gridSnapAnchor}
                    symbolStandard={symbolStandard}
                    colorMode={localColorMode}
                    mapTheme={mapTheme}
                    mapEngine={mapEngine}
                    mapTerrainEnabled={mapTerrainEnabled}
                    mapTerrainDemProvider={mapTerrainDemProvider}
                    onSetMapTerrainEnabled={setMapTerrainEnabled}
                    mapBuildingsEnabled={mapBuildingsEnabled}
                    onSetMapBuildingsEnabled={setMapBuildingsEnabled}
                    mapGlobeEnabled={mapGlobeEnabled}
                    onSetMapGlobeEnabled={setMapGlobeEnabled}
                    mapSkyEnabled={mapSkyEnabled}
                    onSetMapSkyEnabled={setMapSkyEnabled}
                    mapMaritimeZones={mapMaritimeZones}
                    onToggleMaritimeZone={handleToggleMaritimeZone}
                    selectedZoneShape={selectedZoneShape}
                    selectedZoneColor={selectedZoneColor}
                    selectedZoneLabel={selectedZoneLabel}
                    selectedPenColor={selectedPenColor}
                    markPersistence={markPersistence}

                    // Camera (only force view when sync is enabled)
                    forcedView={presenterSettings.viewSettings.syncViewerCamera ? forcedView : undefined}

                    // Temp Shapes
                    tempShapes={mergedTempShapes}
                    onUpdateTempShapes={canMeasure ? handleViewerTempShapesUpdate : undefined}

                    // Audience View Props
                    laserPointer={presenterSettings.pointerSettings.enabled ? pointer : null}
                    viewerAnnotations={visibleAnnotations}
                    viewerId={viewerIdRef.current}
                    viewerName={viewerName}
                    onAnnotationRemove={handleAnnotationRemove}
                    onAnnotationAnswer={handleAnswerSubmit}
                    onAnnotationAnswerRemove={handleAnswerRemove}
                    canAnswerQuestion={canAnswerQuestion}
                    isPresenter={false}
                    onMapClick={annotationMode ? handleMapClick : undefined}

                    // Participant Cursors
                    participantCursors={participantCursors}
                    cursorSettings={presenterSettings.cursorSettings}
                    participantLocations={visibleParticipantLocations}
                    locationSettings={presenterSettings.locationSettings}
                    myUserId={viewerIdRef.current}
                    myTeamId={myTeamId}

                    // Viewer cursor broadcasting
                    onViewerCursorMove={presenterSettings.cursorSettings.showCursors ? handleViewerCursorMove : undefined}

                    // Legend/zoom use position:fixed (viewport-relative), so they need panel info to offset correctly
                    rightPanelOpen={panelsReserveMapSpace && rightOpen && presenterSettings.viewSettings.showInfoPanel}
                    bottomPanelOpen={bottomOpen && presenterSettings.viewSettings.showTimeline}
                    scaledRightWidth={scaledRightWidth}
                    scaledBottomHeight={scaledBottomHeight}

                    // Legend visibility (controlled by presenter)
                    showMapControls={presenterSettings.viewSettings.showMapControls}
                    showMapLayerControls={presenterSettings.viewSettings.showMapLayerControls}
                    showLegend={presenterSettings.viewSettings.showLegend}
                />
            </div>

            {/* Question Input Modal */}
            {pendingQuestionPos && (
                <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
                    <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-5 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh]">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center">
                                <HelpCircle className="w-5 h-5 text-blue-400" />
                            </div>
                            <div>
                                <h3 className="text-white font-semibold">Add Question</h3>
                            </div>
                        </div>
                        <textarea
                            value={questionMessage}
                            onChange={(e) => setQuestionMessage(e.target.value)}
                            placeholder="Type your question here (optional)..."
                            className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-white placeholder-gray-500 text-sm resize-none mb-4"
                            rows={3}
                            autoFocus
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleQuestionSubmit();
                                }
                            }}
                        />
                        <div className="flex flex-col-reverse gap-2 min-[420px]:flex-row">
                            <button
                                onClick={handleQuestionCancel}
                                className="flex-1 py-2 px-4 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg text-sm font-medium transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleQuestionSubmit}
                                className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
                            >
                                Place Mark
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AudienceView;
