
import React, { useEffect, useCallback, useMemo, lazy, Suspense, useRef, useState } from 'react';
import MapBoard, { MapBoardRef } from './components/MapBoard';
import { normalizeMaritimeZoneKeys, type MaritimeZoneKey } from './components/map/maritimeZones';
import TopBar from './components/TopBar';
import MapErrorBoundary from './components/MapErrorBoundary';
import AIErrorBoundary from './components/AIErrorBoundary';
import { useAuth } from './contexts/AuthContext';
import { Loader2 } from 'lucide-react';
import SandboxPanels from './components/app/SandboxPanels';
import PresenterOverlay from './components/app/PresenterOverlay';

// Lazy load heavy optional components
const SettingsModal = lazy(() => import('./components/SettingsModal'));
const ProfileModal = lazy(() => import('./components/ProfileModal'));
const PresenterShareModal = lazy(() => import('./components/PresenterShareModal'));
const ConfirmModal = lazy(() => import('./components/ConfirmModal'));
const KeyboardShortcutsModal = lazy(() => import('./components/KeyboardShortcutsModal'));
const AdvisorPanel = lazy(() => import('./components/AdvisorPanel'));
const CloudSaveSlotsModal = lazy(() => import('./components/CloudSaveSlotsModal'));
const StartupModal = lazy(() => import('./components/StartupModal'));
const ExportScenarioModal = lazy(() => import('./components/ExportScenarioModal'));

import { ToolMode, Slide, PresenterSettings, Poll, PollVote, PointerState, ChatMessage, UnitDefinition, FactionDefinition, ViewerAnnotation, AnnotationAnswer, Position, BoundingBox, MapUnit, ViewerEdit, AIAdvisorMirrorState, MapTheme, ScenarioTimeline, AddMapImageOptions, McpEditLogEntry, AIActivityLogEntry, AIControlSettings, AILiveSessionAction, ScenarioMapItemType, CameraState } from './types';
import { TouchDragData } from './hooks/useTouchDrag';
import { AlertTriangle } from 'lucide-react';
import { useIHLSearcher } from './hooks/useIHLSearcher';
import { useProtectedSites } from './hooks/useProtectedSites';
import { usePresenterChannel } from './hooks/usePresenterChannel';
import { useScenarioPersistence } from './hooks/useScenarioPersistence';
import { usePresenterModeController } from './hooks/usePresenterModeController';

// Import contexts
import {
    useScenarioContext,
    useToolContext,
    useDisplaySettingsContext,
    useUIContext,
    useToast,
} from './contexts';
import ToastContainer from './components/Toast';
import { openScenario, type CurrentScenarioFile } from './services/scenario/schema';
import { describeScenarioRepair } from './services/scenario/repair';
import { generateId } from './utils/id';
import { getResultsForAudience, isValidVote } from './utils/pollResults';
import { assignTeamMembers } from './utils/teamAssignment';
import { downloadJsonText, downloadScenarioCompressed, readScenarioFile, isScenarioFile } from './utils/fileUtils';
import { DEFAULT_FACTIONS, DEFAULT_PRESENTER_SETTINGS, DEFAULT_UNIT_DEFINITIONS, migrateLegacyUnitDefinitions, migrateLegacyFactionDefinitions } from './constants';
import { createOwnershipFields } from './utils/ownership';
import { computeStateDiff, estimateDeltaSize, estimateStateSize } from './utils/stateDiff';
import { safeConfirm, safeLocalStorage, safeLocation } from './utils/browserGuards';
import { getSmartGridPosition, snapUnitsToGrid } from './utils/mapUtils';
import {
    countScenarioElements,
    getAdaptivePresenterSyncDelayMs,
    shouldUseDeltaSync,
} from './utils/presenterScale';
import { applyViewerEditsToState } from './utils/viewerEditSync';
import { handleAppKeyboardShortcut } from './utils/appKeyboardShortcuts';
import { readStoredPanelVisibility, resolvePanelVisibility } from './utils/panelVisibility';
import { SCENARIO_MAP_ITEM_TYPES, setSingleSelection } from './utils/selection';
import { findKnownFactionUnitDefinition, resolveKnownFactionId } from './utils/toolGuards';
import { getDefaultBaseLayerForEngine, isBaseLayerCompatibleWithEngine } from './utils/mapEngineLayers';
import { MAP_ENGINE_IDS, type MapEngineId } from './services/map/contracts';
import { normalizeScenarioTimeline } from './services/timeline';
import { deserializePresenterSettings } from './utils/presenterSettingsUtils';
import { buildScenarioExportPayload, ScenarioExportOptions } from './services/scenario/exportOptions';
import { INITIAL_MAP_VIEW } from './config/map.config';
import { applyDocumentDisplayAccessibility } from './utils/documentAccessibility';
import { getCameraForState } from './utils/scenarioCamera';

const NEW_SCENARIO_CAMERA: CameraState = {
    center: { lat: INITIAL_MAP_VIEW.position[0], lng: INITIAL_MAP_VIEW.position[1] },
    zoom: INITIAL_MAP_VIEW.zoom,
};

const MCP_MAP_THEMES: readonly MapTheme[] = [
    'DARK',
    'LIGHT',
    'OSM',
    'GRAY',
    'OPEN_TOPO',
    'SATELLITE',
    'TERRAIN',
    'POSITRON',
    'BRIGHT',
    'LIBERTY',
    'LIBERTY_3D',
];

const App: React.FC = () => {
    // --- Auth Context (always called) ---
    const { user, profile, isGuest } = useAuth();
    const [localViewerId] = useState(() => {
        const stored = safeLocalStorage.getItem('ihl-viewer-id');
        if (stored) return stored;
        const newId = `viewer-${generateId()}`;
        safeLocalStorage.setItem('ihl-viewer-id', newId);
        return newId;
    });
    const effectiveViewerId = user?.id || localViewerId;

    // Track if startup modal should be shown (for logged-in users)
    const [showStartupModal, setShowStartupModal] = useState(true);
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [advisorEnabled, setAdvisorEnabled] = useState(false);
    const [advisorOpenRequestId, setAdvisorOpenRequestId] = useState(0);
    const [presenterEnabled, setPresenterEnabled] = useState(false);

    // --- Scenario Context (always called) ---
    const {
        scenarioName, setScenarioName,
        slides, amendSlides,
        currentSlideIndex, setCurrentSlideIndex,
        currentState,
        scenarioTimeline, setScenarioTimeline,
        hasTimelineDraft, slidesToSave, timelineToSave,
        unitDefinitions, setUnitDefinitions,
        factions, setFactions,
        handleStateUpdate,
        handleUpdateNotes,
        handleUpdateOperationalNotes,
        handleUpdateROE,
        handleAddSlide,
        handleCopySlide,
        handleDeleteSlide,
        handleMoveSlide,
        handleRenameSlide,
        handleUpdateSlideNotes,
        handleUpdateSlideTiming,
        handleUpdateSlidePhaseType,
        handleNavigateSlide,
        handleReplaceSlides,
        setSlideCamera,
        setTimelineMode,
        setScenarioTime,
        addTimelineEvent,
        deleteTimelineEvent,
        recordCurrentStateAtTime,
        generateTimelineFromSlides,
        resetScenario,
        handleAddMapImage,
        undo,
        redo,
        canUndo,
        canRedo,
    } = useScenarioContext();

    // --- Tool Context (always called) ---
    const {
        toolMode, setToolMode,
        selectedFaction, setSelectedFaction,
        selectedUnitType,
        selection, setSelection,
        activeArrowType, setActiveArrowType,
        activeArrowPathMode, setActiveArrowPathMode,
        handleSelectUnitType,
    } = useToolContext();

    // --- Display Settings Context (always called) ---
    const {
        symbolSize, setSymbolSize,
        arrowThickness, setArrowThickness,
        showLabels, setShowLabels,
        showMapLabels, setShowMapLabels,
        showUnitLabels, setShowUnitLabels,
        showStatus, setShowStatus,
        symbolStandard, setSymbolStandard,
        colorMode, setColorMode,
        uiTheme, setUiTheme,
        mapTheme, setMapTheme,
        mapEngine, setMapEngine,
        mapTerrainEnabled, setMapTerrainEnabled,
        mapTerrainDemProvider, setMapTerrainDemProvider,
        mapBuildingsEnabled, setMapBuildingsEnabled,
        mapGlobeEnabled, setMapGlobeEnabled,
        mapSkyEnabled, setMapSkyEnabled,
        mapMaritimeZones, setMapMaritimeZones,
        uiScale, setUiScale,
        gridType, setGridType,
        gridSize, setGridSize,
        gridSnapAnchor, setGridSnapAnchor,
        selectedZoneShape, setSelectedZoneShape,
        selectedZoneColor, setSelectedZoneColor,
        selectedZoneLabel, setSelectedZoneLabel,
        selectedPenColor, setSelectedPenColor,
        markPersistence, setMarkPersistence,
        selectedArrowColor, setSelectedArrowColor,
        selectedArrowLabel, setSelectedArrowLabel,
        themeColors,
        getCurrentSettings,
        applySettings,
    } = useDisplaySettingsContext();
    const [showGrid, setShowGrid] = useState(false);
    const [snapToGrid, setSnapToGrid] = useState(false);
    const previousSnapGridSettingsRef = useRef({ snapToGrid, gridType, gridSize, gridSnapAnchor });
    const lastRealMapSelectionRef = useRef<{ engine: Exclude<MapEngineId, 'blank'>; baseLayer: MapTheme }>({
        engine: 'maplibre-3d',
        baseLayer: 'DARK',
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
    }, [mapEngine, mapTheme, setMapTheme]);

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
    }, [mapEngine, mapTheme, setMapEngine, setMapTheme]);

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
    }, [mapEngine, setMapTheme]);

    const handleToggleMaritimeZone = useCallback((zone: MaritimeZoneKey) => {
        setMapMaritimeZones((prev) => (
            prev.includes(zone) ? prev.filter((key) => key !== zone) : [...prev, zone]
        ));
    }, [setMapMaritimeZones]);

    useEffect(() => {
        const previous = previousSnapGridSettingsRef.current;
        const gridSettingsChanged = previous.gridType !== gridType
            || previous.gridSize !== gridSize
            || previous.gridSnapAnchor !== gridSnapAnchor;
        const snapJustEnabled = snapToGrid && !previous.snapToGrid;

        previousSnapGridSettingsRef.current = { snapToGrid, gridType, gridSize, gridSnapAnchor };

        if (!snapToGrid || (!gridSettingsChanged && !snapJustEnabled) || currentState.units.length === 0) {
            return;
        }

        const result = snapUnitsToGrid(currentState.units, gridType, gridSize, gridSnapAnchor);
        if (!result.changed) {
            return;
        }

        handleStateUpdate({
            ...currentState,
            units: result.units,
        });
    }, [currentState, gridSize, gridSnapAnchor, gridType, handleStateUpdate, snapToGrid]);

    // --- Apply display accessibility classes to the document shell ---
    useEffect(() => {
        return applyDocumentDisplayAccessibility(uiTheme, colorMode);
    }, [uiTheme, colorMode]);

    // --- Scaled Panel Dimensions based on UI Scale (memoized to prevent re-renders) ---
    const scaledLeftWidth = useMemo(() => Math.round(256 * (uiScale / 100)), [uiScale]);   // Base: 256px (w-64)
    const scaledRightWidth = useMemo(() => Math.round(320 * (uiScale / 100)), [uiScale]);  // Base: 320px (w-80)
    const scaledBottomHeight = useMemo(() => Math.round(192 * (uiScale / 100)), [uiScale]); // Base: 192px (h-48)
    const clampedLeftWidth = useMemo(() => Math.min(scaledLeftWidth, 360), [scaledLeftWidth]);
    const clampedRightWidth = useMemo(() => Math.min(scaledRightWidth, 380), [scaledRightWidth]);
    const clampedBottomHeight = useMemo(() => Math.min(scaledBottomHeight, 360), [scaledBottomHeight]);

    // --- UI Context (always called) ---
    const {
        leftOpen,
        rightOpen,
        bottomOpen, setBottomOpen,
        isMobileViewport,
        applyPanelVisibility,
        closePanels,
        isSettingsOpen,
        tempShapes, setTempShapes,
        viewportBounds, setViewportBounds,
        aiCameraView, setAiCameraView,
        viewMode, setViewMode,
        dataProvider,
        toggleLeft,
        toggleRight,
        toggleBottom,
        openSettings,
        closeSettings,
        isProfileOpen,
        openProfile,
        closeProfile,
    } = useUIContext();

    const panelsReserveMapSpace = !isMobileViewport;

    const advisorLauncherStyle = useMemo(() => ({
        right: `${panelsReserveMapSpace && rightOpen ? clampedRightWidth + 16 : 16}px`,
        top: '16px',
    }), [panelsReserveMapSpace, rightOpen, clampedRightWidth]);

    // --- Toast Context ---
    const { addToast } = useToast();

    // --- IHL Searcher Hook (always called) ---
    const { searchResults, isSearching } = useIHLSearcher({
        arrows: currentState.arrows,
        units: currentState.units,
        buildingClassifications: currentState.buildingClassifications,
        dataProvider,
        enabled: viewMode === 'IHL_SEARCHER',
        onProviderFallback: (requested, actual) => {
            addToast({
                message: `${requested} unavailable, using ${actual} as fallback`,
                type: 'warning',
            });
        },
    });

    // --- Protected Sites Hook (always called) ---
    const { protectedSites, activeSiteCategories, handleToggleSiteCategory, error: protectedSitesError } = useProtectedSites({
        viewportBounds,
        providerId: dataProvider,
    });

    useEffect(() => {
        if (!protectedSitesError) return;
        addToast({
            message: 'Protected sites could not be looked up. The map may be missing hospitals, schools and religious sites.',
            type: 'warning',
        });
    }, [protectedSitesError, addToast]);

    // --- Presenter Channel (Supabase Realtime) ---
    const [isPresenterModalOpen, setIsPresenterModalOpen] = useState(false);
    const [presentationMode, setPresentationMode] = useState<'configuring' | 'live' | null>(null);

    // --- Confirm Modal State ---
    const [confirmModal, setConfirmModal] = useState<{
        title: string;
        message: string;
        variant?: 'default' | 'danger';
        confirmLabel?: string;
        cancelLabel?: string;
        onConfirm: () => void;
    } | null>(null);

    // --- Keyboard Shortcuts Modal State ---
    const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
    const [presenterChatMessages, setPresenterChatMessages] = useState<ChatMessage[]>([]);
    const [presenterAnnotations, setPresenterAnnotations] = useState<ViewerAnnotation[]>([]);
    const [pollVotes, setPollVotes] = useState<Record<string, PollVote[]>>({});
    const pollVotesRef = useRef(pollVotes);
    const lastVotedPollIdRef = useRef<string | null>(null);
    const pollResultsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [advisorMirrorState, setAdvisorMirrorState] = useState<AIAdvisorMirrorState | null>(null);
    const [mcpEditLog, setMcpEditLog] = useState<McpEditLogEntry[]>([]);

    // Presenter toolbar state
    const [presenterAnnotationMode, setPresenterAnnotationMode] = useState<'mark' | 'question' | null>(null);
    const [presenterPendingQuestionPos, setPresenterPendingQuestionPos] = useState<Position | null>(null);
    const [presenterQuestionMessage, setPresenterQuestionMessage] = useState('');
    // MapBoard ref (for touch drag-and-drop coordinate conversion)
    const mapBoardRef = useRef<MapBoardRef>(null);
    const mapWorkspaceRef = useRef<HTMLDivElement>(null);
    const [advisorMapBounds, setAdvisorMapBounds] = useState<{
        left: number;
        top: number;
        right: number;
        bottom: number;
    } | null>(null);
    const [followPhaseCamera, setFollowPhaseCamera] = useState(false);

    // Use refs to get current values in callbacks without re-creating them
    const currentStateRef = useRef(currentState);
    const chatMessagesRef = useRef(presenterChatMessages);
    const presenterAnnotationsRef = useRef(presenterAnnotations);
    const advisorMirrorStateRef = useRef<AIAdvisorMirrorState | null>(advisorMirrorState);
    const currentSlideIndexRef = useRef(currentSlideIndex);
    const mapViewRef = useRef<CameraState | null>(null);
    const unitDefinitionsRef = useRef(unitDefinitions);
    const factionsRef = useRef(factions);
    const tempShapesRef = useRef(tempShapes);
    const getCurrentSettingsRef = useRef(getCurrentSettings);
    const slidesForSyncRef = useRef(slides);
    const scenarioTimelineRef = useRef(scenarioTimeline);
    const scenarioNameRef = useRef(scenarioName);
    const presentationModeRef = useRef(presentationMode);
    const slidesVersionRef = useRef(0);
    const lastSentSlidesVersionRef = useRef(0);
    const scenarioTimelineVersionRef = useRef(0);
    const lastSentScenarioTimelineVersionRef = useRef(0);
    const settingsVersionRef = useRef(0);
    const lastSentSettingsVersionRef = useRef(0);
    const presenterSettingsForViewerEditsRef = useRef<PresenterSettings>(DEFAULT_PRESENTER_SETTINGS);

    // Visible map canvas bounds for dragging and maximizing the advisor panel.
    useEffect(() => {
        const updateAdvisorMapBounds = () => {
            const container = mapWorkspaceRef.current;
            if (!container) return;

            const rect = container.getBoundingClientRect();
            const next = {
                left: rect.left + (panelsReserveMapSpace && leftOpen ? clampedLeftWidth : 0),
                top: rect.top,
                right: rect.right - (panelsReserveMapSpace && rightOpen ? clampedRightWidth : 0),
                bottom: rect.bottom - (bottomOpen ? clampedBottomHeight : 20),
            };

            if (next.right <= next.left || next.bottom <= next.top) return;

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

        updateAdvisorMapBounds();
        window.addEventListener('resize', updateAdvisorMapBounds);

        let resizeObserver: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && mapWorkspaceRef.current) {
            resizeObserver = new ResizeObserver(updateAdvisorMapBounds);
            resizeObserver.observe(mapWorkspaceRef.current);
        }

        return () => {
            window.removeEventListener('resize', updateAdvisorMapBounds);
            resizeObserver?.disconnect();
        };
    }, [leftOpen, rightOpen, bottomOpen, clampedLeftWidth, clampedRightWidth, clampedBottomHeight, panelsReserveMapSpace]);

    // Track versions to limit broadcast payload size
    useEffect(() => {
        slidesVersionRef.current += 1;
    }, [slides]);

    useEffect(() => {
        scenarioTimelineVersionRef.current += 1;
    }, [scenarioTimeline]);

    useEffect(() => {
        settingsVersionRef.current += 1;
    }, [unitDefinitions, factions, getCurrentSettings]);

    // Track assigned team members for auto-assign
    const assignedViewersRef = useRef<Set<string>>(new Set());

    const applyCollaborativeViewerEdits = useCallback((edits: ViewerEdit[]) => {
        const latestState = currentStateRef.current;
        const nextState = applyViewerEditsToState(latestState, edits, {
            permissions: presenterSettingsForViewerEditsRef.current.viewerPermissions,
        });
        if (nextState !== latestState) {
            handleStateUpdate(nextState);
        }
    }, [handleStateUpdate]);

    // Presenter channel hook with sync request callback
    const {
        channelCode: presenterChannelCode,
        isHost: isPresenting,
        connected: presenterConnected,
        error: presenterError,
        isChannelClosed,
        participants: presenterParticipants,
        channelPassword,
        createChannel,
        broadcastState,
        broadcastCamera,
        broadcastTempShapes,
        leaveChannel,
        // Channel persistence for reconnection after page refresh
        isReconnecting: presenterIsReconnecting,
        reconnectToChannel,
        loadPersistedChannelCode,
        // New enhanced features
        presenterSettings,
        setPresenterSettingsExternal,
        broadcastSettings,
        broadcastPointer,
        setChannelPassword,
        generatePassword,
        broadcastPollStart,
        broadcastPollClose,
        broadcastPollResults,
        assignTeam,
        participantCursors,
        participantLocations,
        sendAnnotation,
        removeAnnotation,
        sendAnswer,
        removeAnswer,
        clearAllAnnotations,
        sendChatMessage,
        removeChatMessage,
        clearChat,
        closeChannelPermanently,
        broadcastDeltas,
        broadcastLocationRequest,
    } = usePresenterChannel({
        enabled: presenterEnabled,
        onSyncRequest: useCallback(() => {
            // Only respond to sync requests when presentation is 'live', not during 'configuring'
            // This ensures viewers see "Waiting" screen until presenter goes live
            if (presentationModeRef.current !== 'live') {
                return null;
            }
            return {
                state: currentStateRef.current,
                currentSlideIndex: currentSlideIndexRef.current,
                slides: slidesForSyncRef.current,
                scenarioTimeline: scenarioTimelineRef.current,
                scenarioName: scenarioNameRef.current,
                camera: mapViewRef.current ?? undefined,
                tempShapes: tempShapesRef.current,
                settings: {
                    unitDefinitions: unitDefinitionsRef.current,
                    factions: factionsRef.current,
                    ...getCurrentSettingsRef.current(),
                },
                advisorMirrorState: advisorMirrorStateRef.current,
                chatMessages: chatMessagesRef.current,
            };
        }, []),
        // Chat message callbacks for persistence
        onChatMessageAdd: useCallback((message: ChatMessage) => {
            setPresenterChatMessages(prev => {
                if (prev.find(m => m.id === message.id)) return prev;
                return [...prev, message];
            });
        }, []),
        onChatMessageRemove: useCallback((messageId: string) => {
            setPresenterChatMessages(prev => prev.filter(m => m.id !== messageId));
        }, []),
        onChatClear: useCallback(() => {
            setPresenterChatMessages([]);
        }, []),
        // Annotation callbacks for viewer marks
        onAnnotationAdd: useCallback((annotation: ViewerAnnotation) => {
            setPresenterAnnotations(prev => {
                if (prev.find(a => a.id === annotation.id)) return prev;
                return [...prev, annotation];
            });
        }, []),
        onAnnotationRemove: useCallback((annotationId: string) => {
            setPresenterAnnotations(prev => prev.filter(a => a.id !== annotationId));
        }, []),
        onAnnotationsClear: useCallback(() => {
            setPresenterAnnotations([]);
        }, []),
        // Answer callbacks for Q&A
        onAnswerAdd: useCallback((annotationId: string, answer: AnnotationAnswer) => {
            setPresenterAnnotations(prev => prev.map(a =>
                a.id === annotationId
                    ? (a.answers || []).some(existing => existing.id === answer.id)
                        ? a
                        : { ...a, answers: [...(a.answers || []), answer] }
                    : a
            ));
        }, []),
        onAnswerRemove: useCallback((annotationId: string, answerId: string) => {
            setPresenterAnnotations(prev => prev.map(a =>
                a.id === annotationId
                    ? { ...a, answers: (a.answers || []).filter(ans => ans.id !== answerId) }
                    : a
            ));
        }, []),
        // Poll vote tracking
        onPollVote: useCallback((vote: PollVote) => {
            const poll = presenterSettingsForViewerEditsRef.current.polls.find(p => p.id === vote.pollId);
            if (!isValidVote(poll, vote)) return;
            lastVotedPollIdRef.current = vote.pollId;
            setPollVotes(prev => {
                const existingVotes = prev[vote.pollId] || [];
                const dedupedVotes = [
                    ...existingVotes.filter(v => v.viewerId !== vote.viewerId),
                    vote,
                ];
                return {
                    ...prev,
                    [vote.pollId]: dedupedVotes,
                };
            });
        }, []),
        // Viewer edit callback (collaborative editing when permissions allow)
        onViewerEdit: useCallback((edit: ViewerEdit) => {
            applyCollaborativeViewerEdits([edit]);
        }, [applyCollaborativeViewerEdits]),
        onViewerEditBatch: useCallback((edits: ViewerEdit[]) => {
            applyCollaborativeViewerEdits(edits);
        }, [applyCollaborativeViewerEdits]),
    });

    useEffect(() => {
        if (presenterEnabled && presenterError) addToast({ message: presenterError, type: 'error' });
    }, [presenterEnabled, presenterError, addToast]);

    const presenterViewerCount = presenterParticipants.filter(participant => !participant.isHost).length;

    useEffect(() => {
        if (!effectiveViewerId) return;

        const hasMissingOwnership = (items: { createdByViewerId?: string; createdByViewerName?: string; isPresenterCreated?: boolean; createdAt?: number }[] | undefined) =>
            (items || []).some(item => !item.createdByViewerId && !item.createdByViewerName && !item.isPresenterCreated && !item.createdAt);

        const needsBackfill = slides.some(slide =>
            hasMissingOwnership(slide.state.units) ||
            hasMissingOwnership(slide.state.arrows) ||
            hasMissingOwnership(slide.state.zones) ||
            hasMissingOwnership(slide.state.rulers) ||
            hasMissingOwnership(slide.state.annotations) ||
            hasMissingOwnership(slide.state.drawings) ||
            hasMissingOwnership(slide.state.mapImages)
        );

        if (!needsBackfill) return;

        // The user has not done this, so it is not a step to undo.
        amendSlides(prev => {
            const ownership = createOwnershipFields({
                isPresenter: isPresenting,
                viewerId: effectiveViewerId,
                viewerName: undefined,
            });

            const ensureOwnership = <T extends { createdByViewerId?: string; createdByViewerName?: string; isPresenterCreated?: boolean; createdAt?: number }>(
                items: T[] | undefined
            ): T[] | undefined => {
                if (!items || items.length === 0) return items;
                let changed = false;
                const next = items.map(item => {
                    if (item.createdByViewerId || item.createdByViewerName || item.isPresenterCreated || item.createdAt) return item;
                    changed = true;
                    return { ...item, ...ownership };
                });
                return changed ? next : items;
            };

            return prev.map(slide => {
                const units = ensureOwnership(slide.state.units);
                const arrows = ensureOwnership(slide.state.arrows);
                const zones = ensureOwnership(slide.state.zones || []);
                const rulers = ensureOwnership(slide.state.rulers);
                const annotations = ensureOwnership(slide.state.annotations || []);
                const drawings = ensureOwnership(slide.state.drawings || []);
                const mapImages = ensureOwnership(slide.state.mapImages || []);
                const buildingClassifications = ensureOwnership(slide.state.buildingClassifications || []);

                const slideChanged =
                    units !== slide.state.units ||
                    arrows !== slide.state.arrows ||
                    zones !== slide.state.zones ||
                    rulers !== slide.state.rulers ||
                    annotations !== slide.state.annotations ||
                    drawings !== slide.state.drawings ||
                    mapImages !== slide.state.mapImages ||
                    buildingClassifications !== slide.state.buildingClassifications;

                if (!slideChanged) return slide;

                return {
                    ...slide,
                    state: {
                        ...slide.state,
                        units: units || slide.state.units,
                        arrows: arrows || slide.state.arrows,
                        zones: zones || slide.state.zones,
                        rulers: rulers || slide.state.rulers,
                        annotations: annotations || slide.state.annotations,
                        drawings: drawings || slide.state.drawings,
                        mapImages: mapImages || slide.state.mapImages,
                        buildingClassifications: buildingClassifications || slide.state.buildingClassifications,
                    },
                };
            });
        });
    }, [effectiveViewerId, isPresenting, amendSlides, slides]);

    // Derived presentation mode based on explicit presenter intent (live only when started)
    const effectivePresentationMode = useMemo<'configuring' | 'live' | null>(() => {
        if (isChannelClosed) return null;
        return presentationMode;
    }, [isChannelClosed, presentationMode]);
    const isLivePresentation = effectivePresentationMode === 'live';

    // Keep refs in sync when source values change
    useEffect(() => {
        currentStateRef.current = currentState;
        currentSlideIndexRef.current = currentSlideIndex;
        unitDefinitionsRef.current = unitDefinitions;
        factionsRef.current = factions;
        tempShapesRef.current = tempShapes;
        getCurrentSettingsRef.current = getCurrentSettings;
        chatMessagesRef.current = presenterChatMessages;
        presenterAnnotationsRef.current = presenterAnnotations;
        advisorMirrorStateRef.current = advisorMirrorState;
        slidesForSyncRef.current = slides;
        scenarioTimelineRef.current = scenarioTimeline;
        scenarioNameRef.current = scenarioName;
        presentationModeRef.current = effectivePresentationMode;
        presenterSettingsForViewerEditsRef.current = presenterSettings;
    }, [
        currentState,
        currentSlideIndex,
        unitDefinitions,
        factions,
        tempShapes,
        getCurrentSettings,
        presenterChatMessages,
        presenterAnnotations,
        advisorMirrorState,
        slides,
        scenarioTimeline,
        scenarioName,
        effectivePresentationMode,
        presenterSettings,
    ]);

    // Several changes can come before the next render, so each builds on the one before
    // through the ref and not on the rendered settings.
    const updatePresenterSettings = useCallback((change: (current: PresenterSettings) => PresenterSettings) => {
        const updatedSettings = change(presenterSettingsForViewerEditsRef.current);
        presenterSettingsForViewerEditsRef.current = updatedSettings;
        setPresenterSettingsExternal(updatedSettings);
        if (isPresenting && presenterConnected) broadcastSettings(updatedSettings);
    }, [isPresenting, presenterConnected, setPresenterSettingsExternal, broadcastSettings]);

    /** Puts viewers in teams. `teamByViewer` has the id of the team, or '' for none. */
    const updateTeamMembers = useCallback((teamByViewer: Map<string, string>) => {
        updatePresenterSettings(current => ({
            ...current,
            teamSettings: assignTeamMembers(current.teamSettings, teamByViewer),
        }));
    }, [updatePresenterSettings]);

    const isValidTeamSelection = useCallback((teamId: string): boolean => {
        if (teamId === '') return true; // Unassign
        return presenterSettings.teamSettings.teams.some(team => team.id === teamId);
    }, [presenterSettings.teamSettings.teams]);

    const handleAssignTeamFromPresenter = useCallback((viewerId: string, teamId: string) => {
        if (!isValidTeamSelection(teamId)) {
            addToast({ message: 'Cannot assign to an unknown team.', type: 'warning' });
            return;
        }
        assignTeam(viewerId, teamId);
        updateTeamMembers(new Map([[viewerId, teamId]]));
    }, [isValidTeamSelection, addToast, assignTeam, updateTeamMembers]);

    // Auto-assign viewers to teams when they join (round-robin)
    useEffect(() => {
        if (!isPresenting || !presenterSettings.teamSettings.enabled || !presenterSettings.teamSettings.autoAssign) {
            return;
        }

        const teams = presenterSettings.teamSettings.teams;
        if (teams.length === 0) return;

        // Find new viewers that haven't been assigned
        const newViewers = presenterParticipants.filter(p =>
            !p.isHost &&
            !p.teamId &&
            !assignedViewersRef.current.has(p.odUserId)
        );

        if (newViewers.length === 0) return;

        // Count current members per team
        const teamCounts = new Map<string, number>();
        teams.forEach(t => teamCounts.set(t.id, 0));

        presenterParticipants.forEach(p => {
            if (p.teamId && teamCounts.has(p.teamId)) {
                teamCounts.set(p.teamId, (teamCounts.get(p.teamId) || 0) + 1);
            }
        });

        // Assign new viewers using round-robin (least members first)
        const assignments = new Map<string, string>();
        newViewers.forEach(viewer => {
            // Find team with fewest members
            let minCount = Infinity;
            let targetTeamId = teams[0].id;

            teamCounts.forEach((count, teamId) => {
                if (count < minCount) {
                    minCount = count;
                    targetTeamId = teamId;
                }
            });

            // Assign and update count
            assignTeam(viewer.odUserId, targetTeamId);
            assignments.set(viewer.odUserId, targetTeamId);
            teamCounts.set(targetTeamId, (teamCounts.get(targetTeamId) || 0) + 1);
            assignedViewersRef.current.add(viewer.odUserId);
        });
        updateTeamMembers(assignments);
    }, [isPresenting, presenterParticipants, presenterSettings.teamSettings, assignTeam, updateTeamMembers]);

    // Track participant join/leave for notifications
    const previousParticipantsRef = useRef<typeof presenterParticipants>([]);

    useEffect(() => {
        if (!isPresenting || !presenterConnected) {
            previousParticipantsRef.current = [];
            return;
        }

        const previousParticipants = previousParticipantsRef.current;

        // Skip initial load (when previous is empty but current has participants)
        if (previousParticipants.length === 0 && presenterParticipants.length > 0) {
            previousParticipantsRef.current = [...presenterParticipants];
            return;
        }

        const previousIds = new Set(previousParticipants.map(p => p.odUserId));
        const currentIds = new Set(presenterParticipants.map(p => p.odUserId));

        const joined = presenterParticipants.filter(p => !p.isHost && !previousIds.has(p.odUserId));
        const left = previousParticipants.filter(p => !p.isHost && !currentIds.has(p.odUserId));

        // Aggregate when several participants change at once (join waves in large
        // rooms arrive in coalesced presence batches) to avoid flooding the host
        // with one toast per viewer.
        if (joined.length > 3) {
            addToast({ message: `${joined.length} viewers joined`, type: 'info', duration: 3000 });
        } else {
            joined.forEach(p => {
                addToast({ message: `${p.displayName || 'A viewer'} joined`, type: 'info', duration: 3000 });
            });
        }

        if (left.length > 3) {
            addToast({ message: `${left.length} viewers left`, type: 'info', duration: 3000 });
        } else {
            left.forEach(p => {
                addToast({ message: `${p.displayName || 'A viewer'} left`, type: 'info', duration: 3000 });
            });
        }

        previousParticipantsRef.current = [...presenterParticipants];
    }, [presenterParticipants, isPresenting, presenterConnected, addToast]);

    // Track initial auth check
    // Only update viewport bounds when we actually need protected sites data to avoid extra renders
    const boundsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastViewportBoundsRef = useRef<BoundingBox | null>(null);
    const handleBoundsChange = useCallback((bounds: BoundingBox) => {
        if (!(viewMode === 'IHL_SEARCHER' || activeSiteCategories.length > 0)) return;
        if (boundsDebounceRef.current) {
            clearTimeout(boundsDebounceRef.current);
        }
        boundsDebounceRef.current = setTimeout(() => {
            const prev = lastViewportBoundsRef.current;
            const delta = 0.0005; // Skip tiny movements to avoid churn
            const hasMeaningfulChange = !prev ||
                Math.abs(prev.north - bounds.north) > delta ||
                Math.abs(prev.south - bounds.south) > delta ||
                Math.abs(prev.east - bounds.east) > delta ||
                Math.abs(prev.west - bounds.west) > delta;

            if (!hasMeaningfulChange) {
                return;
            }

            lastViewportBoundsRef.current = bounds;
            setViewportBounds(bounds);
        }, 180);
    }, [viewMode, activeSiteCategories.length, setViewportBounds]);

    // Global keyboard shortcuts for help modal (?) and tool selection
    useEffect(() => {
        const hasBlockingOverlayOpen = isSettingsOpen
            || isProfileOpen
            || isPresenterModalOpen
            || Boolean(confirmModal)
            || showStartupModal
            || isShortcutsModalOpen;

        const handleKeyDown = (e: KeyboardEvent) => {
            handleAppKeyboardShortcut(e, {
                hasBlockingOverlayOpen,
                // Escape first leaves the tool or the selection, and only then folds the panels.
                hasOpenPanels: (leftOpen || rightOpen || bottomOpen) && toolMode === ToolMode.SELECT && !selection,
                onOpenShortcuts: () => setIsShortcutsModalOpen(true),
                onClosePanels: closePanels,
                onToggleLeft: toggleLeft,
                onToggleRight: toggleRight,
                onToggleBottom: toggleBottom,
                onSetToolMode: setToolMode,
            });
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        bottomOpen,
        closePanels,
        confirmModal,
        isPresenterModalOpen,
        isProfileOpen,
        isSettingsOpen,
        isShortcutsModalOpen,
        leftOpen,
        rightOpen,
        selection,
        setToolMode,
        toolMode,
        showStartupModal,
        toggleBottom,
        toggleLeft,
        toggleRight,
    ]);

    // Throttle ref for presenter state sync
    const presenterSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastPresenterSyncAtRef = useRef(0);
    // Track previous state for delta sync
    const previousBroadcastStateRef = useRef<typeof currentState | null>(null);

    // Auto-broadcast state changes when presenting (trailing throttle).
    // A pure debounce starves viewers during continuous updates such as
    // timeline playback, so guarantee a broadcast every syncDelayMs instead.
    // Only broadcasts when presentationMode is 'live', not during 'configuring'
    // Uses delta sync when beneficial to reduce bandwidth
    useEffect(() => {
        if (!isPresenting || !presenterConnected || !isLivePresentation) return;

        const scenarioElementCount = countScenarioElements(currentState);
        const syncDelayMs = getAdaptivePresenterSyncDelayMs(presenterViewerCount, scenarioElementCount);
        const elapsedSinceLastSync = Date.now() - lastPresenterSyncAtRef.current;
        const waitMs = Math.max(0, Math.min(syncDelayMs, syncDelayMs - elapsedSinceLastSync));

        if (presenterSyncTimeoutRef.current) {
            clearTimeout(presenterSyncTimeoutRef.current);
        }
        presenterSyncTimeoutRef.current = setTimeout(() => {
            lastPresenterSyncAtRef.current = Date.now();
            const includeSlides = slidesVersionRef.current !== lastSentSlidesVersionRef.current;
            const includeScenarioTimeline = scenarioTimelineVersionRef.current !== lastSentScenarioTimelineVersionRef.current;
            const includeSettings = settingsVersionRef.current !== lastSentSettingsVersionRef.current;

            // Compute deltas from previous state
            const deltas = computeStateDiff(previousBroadcastStateRef.current, currentState);
            const deltaSize = estimateDeltaSize(deltas);
            const fullStateSize = estimateStateSize(currentState);

            const useDeltaSync = !includeScenarioTimeline && shouldUseDeltaSync({
                hasPreviousState: previousBroadcastStateRef.current !== null,
                deltaCount: deltas.length,
                deltaSize,
                fullStateSize,
                includeSlides,
                includeSettings,
                viewerCount: presenterViewerCount,
                scenarioElementCount,
            });

            if (useDeltaSync) {
                // Send only the deltas
                broadcastDeltas(deltas);
            } else {
                // Send full state
                broadcastState({
                    state: currentState,
                    currentSlideIndex,
                    slides: includeSlides ? slides : undefined,
                    scenarioTimeline: includeScenarioTimeline ? scenarioTimeline : undefined,
                    scenarioName,
                    camera: mapViewRef.current ?? undefined,
                    settings: {
                        unitDefinitions,
                        factions,
                        ...getCurrentSettings(),
                    },
                    presenterSettings,
                    advisorMirrorState,
                });
            }

            // Update previous state ref
            previousBroadcastStateRef.current = currentState;

            if (includeSlides) {
                lastSentSlidesVersionRef.current = slidesVersionRef.current;
            }
            if (includeScenarioTimeline) {
                lastSentScenarioTimelineVersionRef.current = scenarioTimelineVersionRef.current;
            }
            if (includeSettings) {
                lastSentSettingsVersionRef.current = settingsVersionRef.current;
            }
        }, waitMs);

        return () => {
            if (presenterSyncTimeoutRef.current) {
                clearTimeout(presenterSyncTimeoutRef.current);
            }
        };
    }, [currentState, currentSlideIndex, slides, scenarioTimeline, scenarioName, unitDefinitions, factions, getCurrentSettings, isPresenting, presenterConnected, broadcastState, broadcastDeltas, presenterSettings, advisorMirrorState, isLivePresentation, presenterViewerCount]);

    // Camera Sync Handler
    const handleCameraMove = useCallback((center: Position, zoom: number, camera?: CameraState) => {
        const nextCamera: CameraState = camera ? { ...camera, center, zoom } : { center, zoom };
        // Track current map view for phase coordinate setting
        mapViewRef.current = nextCamera;
        // Broadcast camera to audience when presenting (only if sync is enabled and live)
        if (isPresenting && presenterConnected && isLivePresentation && presenterSettings.viewSettings.syncViewerCamera) {
            broadcastCamera(nextCamera);
        }
        setAiCameraView(undefined);
    }, [isPresenting, presenterConnected, isLivePresentation, presenterSettings.viewSettings.syncViewerCamera, broadcastCamera, setAiCameraView]);

    // Get current map view for Timeline "Set Coordinates" feature
    const getCurrentMapView = useCallback(() => mapViewRef.current, []);

    const handleToggleFollowPhaseCamera = useCallback(() => {
        setFollowPhaseCamera(prev => !prev);
    }, []);

    const prevFollowRef = useRef(followPhaseCamera);
    const prevFollowSlideIndexRef = useRef(currentSlideIndex);
    useEffect(() => {
        const justEnabled = followPhaseCamera && !prevFollowRef.current;
        const slideChanged = prevFollowSlideIndexRef.current !== currentSlideIndex;
        const currentSlide = slides[currentSlideIndex];

        if (!followPhaseCamera) {
            prevFollowRef.current = followPhaseCamera;
            prevFollowSlideIndexRef.current = currentSlideIndex;
            return;
        }

        if (justEnabled) {
            const view = mapViewRef.current;
            if (view && currentSlide) {
                setSlideCamera(currentSlide.id, view);
                mapBoardRef.current?.setView(view.center, view.zoom, view);
            } else if (currentSlide?.camera) {
                mapBoardRef.current?.setView(currentSlide.camera.center, currentSlide.camera.zoom, currentSlide.camera);
            }
        } else if (slideChanged && currentSlide?.camera) {
            mapBoardRef.current?.setView(currentSlide.camera.center, currentSlide.camera.zoom, currentSlide.camera);
        }

        prevFollowRef.current = followPhaseCamera;
        prevFollowSlideIndexRef.current = currentSlideIndex;
    }, [followPhaseCamera, currentSlideIndex, slides, setSlideCamera]);

    const handleUpdateTempShapes = useCallback((shapes: typeof tempShapes) => {
        setTempShapes(shapes);
        // Broadcast temp shapes to audience when presenting (only when live)
        if (isPresenting && presenterConnected && isLivePresentation) {
            broadcastTempShapes(shapes);
        }
    }, [setTempShapes, isPresenting, presenterConnected, isLivePresentation, broadcastTempShapes]);

    // Touch drag-and-drop handler for mobile unit placement
    // Uses MapBoard ref to convert screen coordinates to lat/lng directly
    const handleTouchDragEnd = useCallback((data: TouchDragData, position: { x: number; y: number }) => {
        // Convert screen position to lat/lng using MapBoard ref
        const latLng = mapBoardRef.current?.screenToLatLng(position.x, position.y);
        if (!latLng) return; // Drop was outside map bounds

        const faction = resolveKnownFactionId(data.faction, factions);
        const def = findKnownFactionUnitDefinition(data.typeId, faction, factions, unitDefinitions);
        if (!def || !faction) return;

        // Create the new unit with ownership (presenter is creating this)
        const newUnit: MapUnit = {
            id: generateId(),
            faction,
            type: def.id,
            position: snapToGrid
                ? getSmartGridPosition(latLng, currentState.units, gridType, gridSize, gridSnapAnchor)
                : latLng,
            label: def.defaultLabel || undefined,
            ...createOwnershipFields({ isPresenter: true })
        };

        // Add to state using handleStateUpdate from scenario context
        handleStateUpdate({
            ...currentState,
            units: [...currentState.units, newUnit],
        });
    }, [currentState, factions, gridSize, gridSnapAnchor, gridType, handleStateUpdate, snapToGrid, unitDefinitions]);

    const broadcastFullPresenterState = useCallback(() => {
        if (!isPresenting || !presenterConnected) return;

        broadcastState({
            state: currentState,
            currentSlideIndex,
            slides,
            scenarioTimeline,
            scenarioName,
            camera: mapViewRef.current ?? undefined,
            tempShapes,
            settings: {
                unitDefinitions,
                factions,
                ...getCurrentSettings(),
            },
            presenterSettings,
            advisorMirrorState,
            chatMessages: presenterChatMessages,
        });

        lastSentSlidesVersionRef.current = slidesVersionRef.current;
        lastSentScenarioTimelineVersionRef.current = scenarioTimelineVersionRef.current;
        lastSentSettingsVersionRef.current = settingsVersionRef.current;
    }, [
        isPresenting,
        presenterConnected,
        broadcastState,
        currentState,
        currentSlideIndex,
        slides,
        scenarioTimeline,
        scenarioName,
        tempShapes,
        unitDefinitions,
        factions,
        getCurrentSettings,
        presenterSettings,
        advisorMirrorState,
        presenterChatMessages,
    ]);

    const {
        isStartingPresentation,
        handleStartPresentation,
        getPersistedChannelCode,
        handleReconnectToChannel,
        handleGenerateChannelCode,
        handleStartPresentationFromModal,
    } = usePresenterModeController({
        userId: user?.id,
        isLivePresentation,
        presenterChannelCode,
        presenterConnected,
        createChannel,
        reconnectToChannel,
        loadPersistedChannelCode,
        setPresenterEnabled,
        setIsPresenterModalOpen,
        setPresentationMode,
        presentationModeRef,
        broadcastFullPresenterState,
        addToast,
    });

    // End presentation handler - permanently closes the channel
    const handleEndPresentation = useCallback(async () => {
        try {
            // Permanently close the channel (notifies viewers and marks as closed in DB)
            await closeChannelPermanently();
            setPresentationMode(null);
            presentationModeRef.current = null;
            setIsPresenterModalOpen(false);
            setPresenterEnabled(false);

            // Clear accumulated presentation data to prevent memory leaks
            setPresenterChatMessages([]);
            setPresenterAnnotations([]);
            setPollVotes({});
            assignedViewersRef.current.clear();
            addToast({ message: 'Presentation ended', type: 'info' });
        } catch (error) {
            console.error('Failed to end presentation:', error);
            addToast({ message: 'Could not end the presentation. Check your connection and try again.', type: 'error' });
            throw error;
        }
    }, [addToast, closeChannelPermanently]);

    // Refresh channel handler - generates a new channel code
    const handleRefreshChannel = useCallback(async () => {
        if (presenterChannelCode) {
            await closeChannelPermanently();
        } else {
            await leaveChannel();
        }
        await createChannel();
        setPresentationMode('configuring');
        presentationModeRef.current = 'configuring';
    }, [closeChannelPermanently, createChannel, leaveChannel, presenterChannelCode]);

    // Handle presenter settings update (broadcasts to viewers)
    const handleUpdatePresenterSettings = useCallback((settings: PresenterSettings) => {
        const currentLocationRequest = presenterSettings.locationSettings;
        const nextLocationRequest = settings.locationSettings;
        setPresenterSettingsExternal(settings);
        broadcastSettings(settings);
        if (
            currentLocationRequest.requestActive !== nextLocationRequest.requestActive
            || currentLocationRequest.requestId !== nextLocationRequest.requestId
        ) {
            broadcastLocationRequest({
                active: nextLocationRequest.requestActive,
                requestId: nextLocationRequest.requestId,
                requestedAt: Date.now(),
            });
        }
        addToast({ message: 'Settings synced to viewers', type: 'success' });
    }, [presenterSettings.locationSettings, setPresenterSettingsExternal, broadcastSettings, broadcastLocationRequest, addToast]);

    // Poll management handlers
    const handleAddPoll = useCallback((poll: Poll) => {
        updatePresenterSettings(current => ({ ...current, polls: [...current.polls, poll] }));
    }, [updatePresenterSettings]);

    const handleUpdatePoll = useCallback((poll: Poll) => {
        const current = presenterSettingsForViewerEditsRef.current;
        const isActivePoll = current.activePollId === poll.id;
        const updatedPoll: Poll = isActivePoll
            ? {
                ...poll,
                status: 'active',
                startedAt: poll.startedAt ?? current.polls.find(p => p.id === poll.id)?.startedAt ?? Date.now(),
            }
            : poll;
        updatePresenterSettings(settings => ({
            ...settings,
            polls: settings.polls.map(p => p.id === poll.id ? updatedPoll : p),
        }));
        if (isActivePoll) broadcastPollStart(updatedPoll);
    }, [updatePresenterSettings, broadcastPollStart]);

    const handleDeletePoll = useCallback((pollId: string) => {
        const wasActivePoll = presenterSettingsForViewerEditsRef.current.activePollId === pollId;
        updatePresenterSettings(settings => ({
            ...settings,
            polls: settings.polls.filter(p => p.id !== pollId),
            activePollId: wasActivePoll ? null : settings.activePollId,
        }));
        if (wasActivePoll) broadcastPollClose(pollId);
        setPollVotes(prev => {
            const newVotes = { ...prev };
            delete newVotes[pollId];
            return newVotes;
        });
    }, [updatePresenterSettings, broadcastPollClose]);

    /** Shows viewers how a poll went, if the presenter chose that. */
    const sendPollResults = useCallback((pollId: string) => {
        const { polls, teamSettings } = presenterSettingsForViewerEditsRef.current;
        const poll = polls.find(p => p.id === pollId);
        const results = poll && getResultsForAudience(poll, polls, pollVotesRef.current, teamSettings.enabled ? teamSettings.teams : []);
        if (results) broadcastPollResults(results);
    }, [broadcastPollResults]);

    useEffect(() => {
        pollVotesRef.current = pollVotes;
        // Many can vote at once, so the results go out at most twice a second.
        if (!lastVotedPollIdRef.current || pollResultsTimerRef.current) return;
        pollResultsTimerRef.current = setTimeout(() => {
            pollResultsTimerRef.current = null;
            if (lastVotedPollIdRef.current) sendPollResults(lastVotedPollIdRef.current);
        }, 500);
    }, [pollVotes, sendPollResults]);

    const handleActivatePoll = useCallback((pollId: string | null) => {
        const { polls, activePollId } = presenterSettingsForViewerEditsRef.current;
        const now = Date.now();
        const close = (poll: Poll): Poll => (poll.status === 'active' ? { ...poll, status: 'closed', closedAt: now } : poll);
        const poll = polls.find(p => p.id === pollId);
        if (poll) {
            const activatedPoll: Poll = { ...poll, status: 'active', startedAt: now, closedAt: undefined };
            updatePresenterSettings(settings => ({
                ...settings,
                polls: settings.polls.map(p => p.id === pollId ? activatedPoll : close(p)),
                activePollId: pollId,
            }));
            broadcastPollStart(activatedPoll);
        } else if (!pollId && activePollId) {
            updatePresenterSettings(settings => ({ ...settings, polls: settings.polls.map(close), activePollId: null }));
            broadcastPollClose(activePollId);
            sendPollResults(activePollId);
        }
    }, [updatePresenterSettings, broadcastPollStart, broadcastPollClose, sendPollResults]);

    // A poll with a time limit closes by itself. Votes sent at the last moment get time to arrive.
    const timedPoll = presenterSettings.polls.find(p => p.id === presenterSettings.activePollId && p.timeLimitSeconds && p.startedAt);
    const pollClosesAt = timedPoll ? timedPoll.startedAt! + timedPoll.timeLimitSeconds! * 1000 + 1500 : null;
    useEffect(() => {
        if (pollClosesAt === null) return;
        const timer = setTimeout(() => handleActivatePoll(null), Math.max(0, pollClosesAt - Date.now()));
        return () => clearTimeout(timer);
    }, [pollClosesAt, handleActivatePoll]);

    // Legacy poll creation handler (for backwards compatibility)
    const handleCreatePoll = useCallback((poll: Poll) => {
        handleAddPoll(poll);
        // If poll is active, also broadcast it
        if (poll.status === 'active') {
            broadcastPollStart(poll);
        }
    }, [handleAddPoll, broadcastPollStart]);

    // Learn-mode bridge: add AND launch a poll in one settings update so the
    // freshly created poll cannot be missed by a stale activate lookup.
    const handlePushLearnPoll = useCallback((poll: Poll) => {
        handleAddPoll(poll);
        handleActivatePoll(poll.id);
    }, [handleAddPoll, handleActivatePoll]);

    // Handle presenter map click for annotations
    const handlePresenterMapClick = useCallback((position: Position) => {
        if (!presenterAnnotationMode) return;

        if (presenterAnnotationMode === 'question') {
            setPresenterPendingQuestionPos(position);
            setPresenterQuestionMessage('');
            setPresenterAnnotationMode(null);
            return;
        }

        // For marks, place immediately
        const annotation: ViewerAnnotation = {
            id: `annotation-${Date.now()}`,
            viewerId: user?.id || 'presenter',
            viewerName: user?.email?.split('@')[0] || 'Presenter',
            position,
            type: presenterAnnotationMode,
            timestamp: Date.now(),
            visible: 'all',
        };

        setPresenterAnnotations(prev => [...prev, annotation]);
        sendAnnotation(annotation);
        setPresenterAnnotationMode(null);
    }, [presenterAnnotationMode, user, sendAnnotation]);

    // Handle presenter question submit
    const handlePresenterQuestionSubmit = useCallback(() => {
        if (!presenterPendingQuestionPos) return;

        const annotation: ViewerAnnotation = {
            id: `annotation-${Date.now()}`,
            viewerId: user?.id || 'presenter',
            viewerName: user?.email?.split('@')[0] || 'Presenter',
            position: presenterPendingQuestionPos,
            type: 'question',
            message: presenterQuestionMessage.trim() || undefined,
            timestamp: Date.now(),
            visible: 'all',
        };

        setPresenterAnnotations(prev => [...prev, annotation]);
        sendAnnotation(annotation);
        setPresenterPendingQuestionPos(null);
        setPresenterQuestionMessage('');
    }, [presenterPendingQuestionPos, presenterQuestionMessage, user, sendAnnotation]);

    // Handle presenter question cancel
    const handlePresenterQuestionCancel = useCallback(() => {
        setPresenterPendingQuestionPos(null);
        setPresenterQuestionMessage('');
    }, []);

    // Handle presenter annotation removal (presenter can remove any annotation)
    const handlePresenterAnnotationRemove = useCallback((annotationId: string) => {
        setPresenterAnnotations(prev => prev.filter(a => a.id !== annotationId));
        removeAnnotation(annotationId);
    }, [removeAnnotation]);

    // Handle presenter answering a question
    const handlePresenterAnswerSubmit = useCallback((annotationId: string, message: string) => {
        const answer: AnnotationAnswer = {
            id: `answer-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            annotationId,
            viewerId: user?.id || 'presenter',
            viewerName: user?.email?.split('@')[0] || 'Presenter',
            message,
            timestamp: Date.now(),
            isPresenter: true,
        };

        // Add to local state immediately
        setPresenterAnnotations(prev => prev.map(a =>
            a.id === annotationId
                ? { ...a, answers: [...(a.answers || []), answer] }
                : a
        ));

        // Broadcast to viewers
        sendAnswer(annotationId, answer);
    }, [user, sendAnswer]);

    // Handle presenter removing an answer
    const handlePresenterAnswerRemove = useCallback((annotationId: string, answerId: string) => {
        setPresenterAnnotations(prev => prev.map(a =>
            a.id === annotationId
                ? { ...a, answers: (a.answers || []).filter(ans => ans.id !== answerId) }
                : a
        ));
        removeAnswer(annotationId, answerId);
    }, [removeAnswer]);

    const handleLaunchAdvisor = useCallback(() => {
        setAdvisorEnabled(true);
        setAdvisorOpenRequestId(prev => prev + 1);
    }, []);

    const appendAIActivityLog = useCallback((entryInput: Omit<AIActivityLogEntry, 'id' | 'timestamp'> & Partial<Pick<AIActivityLogEntry, 'id' | 'timestamp'>>) => {
        const entry: AIActivityLogEntry = {
            id: entryInput.id ?? `ai-log-${generateId()}`,
            timestamp: entryInput.timestamp ?? new Date().toISOString(),
            ...entryInput,
        };
        // Retention: AI activity entries expire after 24 hours.
        const expiryCutoff = Date.now() - 24 * 60 * 60 * 1000;
        updatePresenterSettings(current => ({
            ...current,
            aiActivityLog: [entry, ...(current.aiActivityLog ?? [])]
                .filter((item) => {
                    const time = Date.parse(item.timestamp);
                    return Number.isFinite(time) && time >= expiryCutoff;
                })
                .slice(0, 200),
        }));
    }, [updatePresenterSettings]);

    const handleUpdateAIControlSettings = useCallback((settings: AIControlSettings) => {
        updatePresenterSettings(current => ({ ...current, aiControlSettings: settings }));
        appendAIActivityLog({
            kind: 'SYSTEM',
            source: 'PRESENTER',
            status: 'COMPLETED',
            visibility: 'BOTH',
            summary: 'Updated AI control settings',
            permissionMode: settings.permissionMode,
            output: settings,
        });
    }, [appendAIActivityLog, updatePresenterSettings]);

    const handleClearAIActivityLog = useCallback(() => {
        updatePresenterSettings(current => ({ ...current, aiActivityLog: [] }));
        // Clear must empty the whole visible feed, including MCP edit entries.
        setMcpEditLog([]);
    }, [updatePresenterSettings]);

    const handleMcpLiveSessionAction = useCallback((action: AILiveSessionAction) => {
        const payload = action.payload && typeof action.payload === 'object' ? action.payload : {};
        const controlSettings = presenterSettingsForViewerEditsRef.current.aiControlSettings;
        const actionLabel = action.summary || action.type.replace(/_/g, ' ').toLowerCase();
        const logAction = (
            status: AIActivityLogEntry['status'],
            summary: string,
            detail?: string,
            output?: unknown,
        ) => appendAIActivityLog({
            kind: 'LIVE_SESSION',
            source: 'MCP',
            status,
            visibility: 'BOTH',
            summary,
            detail,
            clientId: action.clientId,
            clientName: action.clientName,
            requestId: action.requestId ?? action.id,
            slotId: action.slotId,
            slotName: action.slotName,
            phaseId: action.phaseId,
            input: action,
            output,
        });

        if (controlSettings.permissionMode === 'OBSERVE_ONLY') {
            logAction('BLOCKED', `Blocked MCP live action: ${actionLabel}`, 'Observe Only is active.');
            addToast({ message: 'MCP live action blocked by Observe Only mode.', type: 'warning' });
            return;
        }

        const riskyAction = action.type === 'SET_PRESENTATION_MODE'
            || action.type === 'START_POLL'
            || action.type === 'CLOSE_POLL';
        const requiresPreview = controlSettings.permissionMode === 'PREVIEW_FIRST'
            || (controlSettings.permissionMode === 'ASK_FOR_RISKY_ACTIONS' && riskyAction);
        if (requiresPreview && !safeConfirm(`MCP agent wants to ${actionLabel}. Apply this live session action?`)) {
            logAction('BLOCKED', `Declined MCP live action: ${actionLabel}`);
            return;
        }

        const readNumber = (value: unknown): number | null => {
            if (typeof value === 'number' && Number.isFinite(value)) return value;
            if (typeof value === 'string' && value.trim()) {
                const parsed = Number(value);
                return Number.isFinite(parsed) ? parsed : null;
            }
            return null;
        };
        const readString = (value: unknown): string | null => (
            typeof value === 'string' && value.trim() ? value : null
        );
        const readBoolean = (value: unknown): boolean | null => (
            typeof value === 'boolean' ? value : null
        );
        const readRecord = (value: unknown): Record<string, unknown> | null => (
            value && typeof value === 'object' && !Array.isArray(value)
                ? value as Record<string, unknown>
                : null
        );
        const isMapThemeValue = (value: string): value is MapTheme => (
            MCP_MAP_THEMES.includes(value as MapTheme)
        );
        const isMapEngineValue = (value: string): value is MapEngineId => (
            (MAP_ENGINE_IDS as readonly string[]).includes(value)
        );

        try {
            if (action.type === 'SET_CAMERA') {
                const lat = readNumber(payload.lat);
                const lng = readNumber(payload.lng);
                const currentCamera = mapViewRef.current;
                const zoom = readNumber(payload.zoom) ?? currentCamera?.zoom ?? NEW_SCENARIO_CAMERA.zoom;
                if (lat == null || lng == null) throw new Error('SET_CAMERA requires lat and lng.');
                const center = { lat, lng };
                const nextCamera: CameraState = { center, zoom };
                const bearing = readNumber(payload.bearing) ?? currentCamera?.bearing;
                const pitch = readNumber(payload.pitch) ?? currentCamera?.pitch;
                if (typeof bearing === 'number') nextCamera.bearing = bearing;
                if (typeof pitch === 'number') nextCamera.pitch = pitch;
                setAiCameraView(nextCamera);
                handleCameraMove(center, zoom, nextCamera);
                mapBoardRef.current?.setView(center, zoom, nextCamera);
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, nextCamera);
                return;
            }

            if (action.type === 'SET_DISPLAY_SETTINGS') {
                const settingsPayload = readRecord(payload.settings) ?? payload;
                const viewPayload = readRecord(payload.viewSettings) ?? payload;

                const mapEngineValue = readString(settingsPayload.mapEngine);
                if (mapEngineValue && isMapEngineValue(mapEngineValue)) handleSetMapEngine(mapEngineValue);
                const mapThemeValue = readString(settingsPayload.mapTheme);
                if (mapThemeValue && isMapThemeValue(mapThemeValue)) handleSetMapTheme(mapThemeValue);

                const terrainEnabled = readBoolean(settingsPayload.mapTerrainEnabled);
                if (terrainEnabled !== null) setMapTerrainEnabled(terrainEnabled);
                const buildingsEnabled = readBoolean(settingsPayload.mapBuildingsEnabled);
                if (buildingsEnabled !== null) setMapBuildingsEnabled(buildingsEnabled);
                const globeEnabled = readBoolean(settingsPayload.mapGlobeEnabled);
                if (globeEnabled !== null) setMapGlobeEnabled(globeEnabled);
                const skyEnabled = readBoolean(settingsPayload.mapSkyEnabled);
                if (skyEnabled !== null) setMapSkyEnabled(skyEnabled);
                if (Array.isArray(settingsPayload.mapMaritimeZones)) {
                    setMapMaritimeZones(normalizeMaritimeZoneKeys(settingsPayload.mapMaritimeZones));
                }
                const mapLabels = readBoolean(settingsPayload.showMapLabels);
                if (mapLabels !== null) setShowMapLabels(mapLabels);
                const labels = readBoolean(settingsPayload.showLabels);
                if (labels !== null) setShowLabels(labels);
                const unitLabels = readBoolean(settingsPayload.showUnitLabels);
                if (unitLabels !== null) setShowUnitLabels(unitLabels);
                const status = readBoolean(settingsPayload.showStatus);
                if (status !== null) setShowStatus(status);

                const symbolSizeValue = readNumber(settingsPayload.symbolSize);
                if (symbolSizeValue !== null) setSymbolSize(Math.round(symbolSizeValue));
                const arrowThicknessValue = readNumber(settingsPayload.arrowThickness);
                if (arrowThicknessValue !== null) setArrowThickness(Math.round(arrowThicknessValue));
                const gridSizeValue = readNumber(settingsPayload.gridSize);
                if (gridSizeValue !== null) setGridSize(Math.round(gridSizeValue));
                const uiScaleValue = readNumber(settingsPayload.uiScale);
                if (uiScaleValue !== null) setUiScale(Math.round(uiScaleValue));

                const terrainProviderValue = readString(settingsPayload.mapTerrainDemProvider);
                if (terrainProviderValue === 'MAPTERHORN' || terrainProviderValue === 'AWS_MAPZEN') {
                    setMapTerrainDemProvider(terrainProviderValue);
                }
                const gridTypeValue = readString(settingsPayload.gridType);
                if (gridTypeValue === 'RECT' || gridTypeValue === 'HEX') setGridType(gridTypeValue);
                const gridAnchorValue = readString(settingsPayload.gridSnapAnchor);
                if (gridAnchorValue === 'JUNCTION' || gridAnchorValue === 'CENTER') setGridSnapAnchor(gridAnchorValue);
                const symbolStandardValue = readString(settingsPayload.symbolStandard);
                if (symbolStandardValue === 'APP-6' || symbolStandardValue === 'MIL-STD-2525') {
                    setSymbolStandard(symbolStandardValue);
                }
                const colorModeValue = readString(settingsPayload.colorMode);
                if (colorModeValue === 'STANDARD' || colorModeValue === 'PROTANOPIA' || colorModeValue === 'DEUTERANOPIA' || colorModeValue === 'TRITANOPIA' || colorModeValue === 'HIGH_CONTRAST') {
                    setColorMode(colorModeValue);
                }
                const uiThemeValue = readString(settingsPayload.uiTheme);
                if (uiThemeValue === 'DARK' || uiThemeValue === 'LIGHT') setUiTheme(uiThemeValue);
                const zoneShapeValue = readString(settingsPayload.selectedZoneShape);
                if (zoneShapeValue === 'CIRCLE' || zoneShapeValue === 'RECTANGLE' || zoneShapeValue === 'TRIANGLE') {
                    setSelectedZoneShape(zoneShapeValue);
                }
                const zoneColorValue = readString(settingsPayload.selectedZoneColor);
                if (zoneColorValue) setSelectedZoneColor(zoneColorValue);
                const zoneLabelValue = readString(settingsPayload.selectedZoneLabel);
                if (zoneLabelValue !== null) setSelectedZoneLabel(zoneLabelValue);
                const penColorValue = readString(settingsPayload.selectedPenColor);
                if (penColorValue) setSelectedPenColor(penColorValue);
                const markPersistenceValue = readString(settingsPayload.markPersistence);
                if (markPersistenceValue === 'TEMPORARY' || markPersistenceValue === 'PERMANENT') {
                    setMarkPersistence(markPersistenceValue);
                }
                const arrowColorValue = readString(settingsPayload.selectedArrowColor);
                if (arrowColorValue !== null) setSelectedArrowColor(arrowColorValue);
                const arrowLabelValue = readString(settingsPayload.selectedArrowLabel);
                if (arrowLabelValue !== null) setSelectedArrowLabel(arrowLabelValue);

                applyPanelVisibility(prev => ({
                    leftOpen: typeof viewPayload.leftPanelOpen === 'boolean' ? viewPayload.leftPanelOpen : prev.leftOpen,
                    rightOpen: typeof viewPayload.rightPanelOpen === 'boolean' ? viewPayload.rightPanelOpen : prev.rightOpen,
                    bottomOpen: typeof viewPayload.bottomPanelOpen === 'boolean' ? viewPayload.bottomPanelOpen : prev.bottomOpen,
                }));
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, {
                    settings: settingsPayload,
                    viewSettings: viewPayload,
                });
                return;
            }

            if (action.type === 'SELECT_ITEM') {
                const rawType = typeof payload.itemType === 'string'
                    ? payload.itemType
                    : typeof payload.type === 'string'
                        ? payload.type
                        : '';
                const itemType = rawType.toUpperCase() as ScenarioMapItemType;
                const ids = Array.isArray(payload.ids)
                    ? payload.ids.filter((id): id is string => typeof id === 'string')
                    : typeof payload.id === 'string'
                        ? [payload.id]
                        : [];
                if (!SCENARIO_MAP_ITEM_TYPES.includes(itemType) || ids.length === 0) {
                    throw new Error('SELECT_ITEM requires a valid itemType and at least one id.');
                }
                setSelection(setSingleSelection(itemType, ids));
                setToolMode(ToolMode.SELECT);
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, { itemType, ids });
                return;
            }

            if (action.type === 'SET_TOOL_MODE') {
                const nextToolMode = typeof payload.toolMode === 'string' ? payload.toolMode : payload.mode;
                if (typeof nextToolMode !== 'string' || !Object.values(ToolMode).includes(nextToolMode as ToolMode)) {
                    throw new Error('SET_TOOL_MODE requires a valid toolMode.');
                }
                setToolMode(nextToolMode as ToolMode);
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, { toolMode: nextToolMode });
                return;
            }

            if (action.type === 'SET_PANEL_VISIBILITY') {
                applyPanelVisibility(prev => ({
                    leftOpen: typeof payload.leftOpen === 'boolean' ? payload.leftOpen : prev.leftOpen,
                    rightOpen: typeof payload.rightOpen === 'boolean' ? payload.rightOpen : prev.rightOpen,
                    bottomOpen: typeof payload.bottomOpen === 'boolean' ? payload.bottomOpen : prev.bottomOpen,
                }));
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`);
                return;
            }

            if (action.type === 'SET_ADVISOR') {
                const shouldOpen = payload.open !== false;
                setAdvisorEnabled(shouldOpen);
                if (shouldOpen) {
                    setAdvisorOpenRequestId(prev => prev + 1);
                }
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, { open: shouldOpen });
                return;
            }

            if (action.type === 'SET_PHASE') {
                const phaseIndexFromPayload = readNumber(payload.phaseIndex);
                const phaseId = typeof payload.phaseId === 'string' ? payload.phaseId : undefined;
                const nextIndex = phaseId
                    ? slides.findIndex(slide => slide.id === phaseId)
                    : phaseIndexFromPayload;
                if (nextIndex == null || nextIndex < 0 || nextIndex >= slides.length) {
                    throw new Error('SET_PHASE requires a valid phaseId or phaseIndex.');
                }
                setCurrentSlideIndex(nextIndex);
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, { phaseIndex: nextIndex });
                return;
            }

            if (action.type === 'SET_PRESENTATION_MODE') {
                const nextMode = payload.mode;
                if (nextMode === 'live') {
                    if (!presenterChannelCode || !presenterConnected) {
                        throw new Error('Generate and connect a presenter channel before switching to live mode.');
                    }
                    void handleStartPresentationFromModal();
                } else if (nextMode === 'configuring') {
                    setPresenterEnabled(true);
                    setPresentationMode('configuring');
                    presentationModeRef.current = 'configuring';
                    setIsPresenterModalOpen(true);
                } else if (nextMode === null || nextMode === 'off') {
                    setPresentationMode(null);
                    presentationModeRef.current = null;
                    setPresenterEnabled(false);
                    setIsPresenterModalOpen(false);
                } else {
                    throw new Error('SET_PRESENTATION_MODE requires mode live, configuring, or off.');
                }
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, { mode: nextMode });
                return;
            }

            if (action.type === 'START_POLL') {
                if (typeof payload.pollId !== 'string') throw new Error('START_POLL requires pollId.');
                handleActivatePoll(payload.pollId);
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`, undefined, { pollId: payload.pollId });
                return;
            }

            if (action.type === 'CLOSE_POLL') {
                handleActivatePoll(null);
                logAction('APPLIED', `Applied MCP live action: ${actionLabel}`);
                return;
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : 'MCP live action failed.';
            logAction('FAILED', `Failed MCP live action: ${actionLabel}`, message);
            addToast({ message, type: 'error' });
        }
    }, [
        addToast,
        appendAIActivityLog,
        applyPanelVisibility,
        handleActivatePoll,
        handleCameraMove,
        handleSetMapEngine,
        handleSetMapTheme,
        handleStartPresentationFromModal,
        presenterChannelCode,
        presenterConnected,
        presenterSettingsForViewerEditsRef,
        presentationModeRef,
        setAiCameraView,
        setCurrentSlideIndex,
        setArrowThickness,
        setColorMode,
        setGridSize,
        setGridSnapAnchor,
        setGridType,
        setMapBuildingsEnabled,
        setMapGlobeEnabled,
        setMapMaritimeZones,
        setMapSkyEnabled,
        setMapTerrainDemProvider,
        setMapTerrainEnabled,
        setMarkPersistence,
        setSelectedArrowColor,
        setSelectedArrowLabel,
        setSelectedPenColor,
        setSelectedZoneColor,
        setSelectedZoneLabel,
        setSelectedZoneShape,
        setSelection,
        setShowLabels,
        setShowMapLabels,
        setShowStatus,
        setShowUnitLabels,
        setSymbolSize,
        setSymbolStandard,
        setToolMode,
        setUiScale,
        setUiTheme,
        slides,
    ]);

    useEffect(() => () => {
        if (boundsDebounceRef.current) {
            clearTimeout(boundsDebounceRef.current);
        }
    }, []);

    // Pointer tracking state and refs
    const pointerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pointerFrameRef = useRef<number | null>(null);
    const pendingPointerPositionRef = useRef<{ lat: number; lng: number } | null>(null);
    const lastPointerRef = useRef<PointerState | null>(null);
    const [localPresenterPointer, setLocalPresenterPointer] = useState<PointerState | null>(null);

    const publishPresenterPointer = useCallback((position: { lat: number; lng: number } | null) => {
        // Clear hide timeout
        if (pointerTimeoutRef.current) {
            clearTimeout(pointerTimeoutRef.current);
            pointerTimeoutRef.current = null;
        }

        if (position) {
            const pointerState: PointerState = {
                position: { lat: position.lat, lng: position.lng },
                style: presenterSettings.pointerSettings.style,
                color: presenterSettings.pointerSettings.color,
                visible: true,
                timestamp: Date.now(),
            };
            lastPointerRef.current = pointerState;
            setLocalPresenterPointer(pointerState);
            broadcastPointer(pointerState);

            // Keep the presenter pointer visible long enough for viewers to follow it.
            pointerTimeoutRef.current = setTimeout(() => {
                broadcastPointer(null);
                lastPointerRef.current = null;
                setLocalPresenterPointer(null);
                pointerTimeoutRef.current = null;
            }, 10000);
        } else {
            broadcastPointer(null);
            lastPointerRef.current = null;
            setLocalPresenterPointer(null);
        }
    }, [
        broadcastPointer,
        presenterSettings.pointerSettings.color,
        presenterSettings.pointerSettings.style,
    ]);

    // Handle pointer position update from map (broadcast to viewers)
    const handlePointerMove = useCallback((position: { lat: number; lng: number } | null) => {
        if (!isPresenting || !presenterConnected || !isLivePresentation || !presenterSettings.pointerSettings.enabled) {
            return;
        }

        if (!position) {
            if (pointerFrameRef.current !== null) {
                window.cancelAnimationFrame(pointerFrameRef.current);
                pointerFrameRef.current = null;
            }
            pendingPointerPositionRef.current = null;
            publishPresenterPointer(null);
            return;
        }

        pendingPointerPositionRef.current = position;
        if (pointerFrameRef.current !== null) {
            return;
        }

        pointerFrameRef.current = window.requestAnimationFrame(() => {
            pointerFrameRef.current = null;
            const latestPosition = pendingPointerPositionRef.current;
            pendingPointerPositionRef.current = null;
            if (latestPosition) {
                publishPresenterPointer(latestPosition);
            }
        });
    }, [
        isLivePresentation,
        isPresenting,
        presenterConnected,
        presenterSettings.pointerSettings.enabled,
        publishPresenterPointer,
    ]);

    useEffect(() => {
        if (isPresenting && presenterConnected && isLivePresentation && presenterSettings.pointerSettings.enabled) {
            return;
        }

        if (pointerFrameRef.current !== null) {
            window.cancelAnimationFrame(pointerFrameRef.current);
            pointerFrameRef.current = null;
        }
        pendingPointerPositionRef.current = null;
        if (pointerTimeoutRef.current) {
            clearTimeout(pointerTimeoutRef.current);
            pointerTimeoutRef.current = null;
        }
        lastPointerRef.current = null;
        setLocalPresenterPointer(null);
        if (isPresenting && presenterConnected && isLivePresentation) {
            broadcastPointer(null);
        }
    }, [
        broadcastPointer,
        isLivePresentation,
        isPresenting,
        presenterConnected,
        presenterSettings.pointerSettings.enabled,
    ]);

    useEffect(() => () => {
        if (pointerFrameRef.current !== null) {
            window.cancelAnimationFrame(pointerFrameRef.current);
        }
        if (pointerTimeoutRef.current) {
            clearTimeout(pointerTimeoutRef.current);
        }
    }, []);

    const applyLoadedSlides = useCallback((incomingSlides: Slide[] | undefined, source: 'imported' | 'saved') => {
        if (!Array.isArray(incomingSlides) || incomingSlides.length === 0) {
            handleReplaceSlides([]);
            addToast({
                message: `${source === 'imported' ? 'Imported' : 'Loaded'} scenario had no phases. Created default Phase 1.`,
                type: 'warning'
            });
            return;
        }

        handleReplaceSlides(incomingSlides);
    }, [handleReplaceSlides, addToast]);

    const applyScenarioData = useCallback((
        data: CurrentScenarioFile,
        source: 'saved' | 'imported' = 'saved'
    ) => {
        // Cast to allow checking for legacy V1/V2 properties after V3 migration
        const anyData = data as Record<string, unknown>;
        if (data.scenarioName) setScenarioName(data.scenarioName);
        applyLoadedSlides(data.slides as unknown as Slide[], source);
        setScenarioTimeline(normalizeScenarioTimeline(data.scenarioTimeline));
        // Migrate legacy formats to new format (V1 has unitDefinitions, V2 has libraries in factions)
        setUnitDefinitions(anyData.unitDefinitions
            ? migrateLegacyUnitDefinitions(anyData.unitDefinitions as UnitDefinition[])
            : DEFAULT_UNIT_DEFINITIONS
        );
        // Without factions nothing can be placed, and those of the previous scenario don't belong here.
        setFactions(data.factions?.length
            ? migrateLegacyFactionDefinitions(data.factions as FactionDefinition[])
            : DEFAULT_FACTIONS);
        if (data.settings) applySettings(data.settings);
        setMcpEditLog(data.mcpEditLog ?? []);
        // Restore view settings using the shared panel-visibility resolver.
        applyPanelVisibility(resolvePanelVisibility({
            isMobile: isMobileViewport,
            viewSettings: data.viewSettings ?? null,
            storedState: readStoredPanelVisibility(),
        }));
        // Restore presenter settings
        if (anyData.presenterSettings) {
            setPresenterSettingsExternal(deserializePresenterSettings(anyData.presenterSettings));
        }
        setSelection(null);
        // Show the place the exercise is about.
        const firstPhase = data.slides?.[0] as Slide | undefined;
        const camera = firstPhase && (firstPhase.camera ?? getCameraForState(firstPhase.state, {
            width: Math.min(600, window.innerWidth - 80),
            height: 400,
        }));
        if (camera) mapBoardRef.current?.setView(camera.center, camera.zoom, camera);
    }, [
        setScenarioName,
        applyLoadedSlides,
        setScenarioTimeline,
        setUnitDefinitions,
        setFactions,
        applySettings,
        setMcpEditLog,
        applyPanelVisibility,
        isMobileViewport,
        setPresenterSettingsExternal,
        setSelection,
    ]);

    const handleUnreadableGuestCopy = useCallback((text: string, markAsDownloaded: () => void) => {
        setConfirmModal({
            title: 'Your last session could not be opened',
            message: 'The scenario saved on this device is damaged. It is still here. Download it as a file to keep it, or to have someone look at it.',
            confirmLabel: 'Download',
            cancelLabel: 'Not Now',
            onConfirm: () => {
                downloadJsonText(text, 'unreadable_scenario');
                markAsDownloaded();
                setConfirmModal(null);
            },
        });
    }, []);

    const handleGuestScenarioFound = useCallback((guestScenarioName: string, open: () => void) => {
        setConfirmModal({
            title: 'Continue your guest scenario?',
            message: `You made "${guestScenarioName}" on this device before you signed in. Open it now? You can then save it to the cloud. Otherwise it stays on this device.`,
            confirmLabel: 'Open It',
            cancelLabel: 'Leave It',
            onConfirm: () => {
                open();
                setShowStartupModal(false);
                setConfirmModal(null);
            },
        });
    }, []);

    const {
        scenarioPayload,
        saveStatus,
        lastSavedAt,
        openCloudSaves: handleOpenCloudSaves,
        isCloudSavesModalOpen,
        setIsCloudSavesModalOpen,
        cloudSaveSlots,
        hasRequestedCloudSaveSlots,
        isCloudSaveSlotsLoading,
        cloudSaveSlotsError,
        refreshCloudSaveSlots,
        activeCloudSaveSlotId,
        activeProjectName,
        clearActiveProject,
        createCloudSaveFromCurrent,
        saveCurrentToCloudSlot,
        loadFromCloudSlot,
        renameCloudSaveById,
        deleteCloudSaveById,
        cloudActionType,
        cloudActionSlotId,
        hasUnsavedCloudChanges,
        triggerCloudSave,
        saveOnThisDevice,
    } = useScenarioPersistence({
        userId: user?.id,
        isGuest,
        isStartupSelectionPending: showStartupModal,
        scenarioName,
        setScenarioName,
        slides: slidesToSave,
        scenarioTimeline: timelineToSave,
        unitDefinitions,
        factions,
        mcpEditLog,
        getCurrentSettings,
        leftOpen,
        rightOpen,
        bottomOpen,
        presenterSettings,
        addToast,
        applyScenarioData,
        onMcpLiveSessionAction: handleMcpLiveSessionAction,
        onUnreadableGuestCopy: handleUnreadableGuestCopy,
        onGuestScenarioFound: handleGuestScenarioFound,
    });

    useEffect(() => {
        if (!showStartupModal || !user || hasRequestedCloudSaveSlots || isCloudSaveSlotsLoading) return;
        void refreshCloudSaveSlots();
    }, [
        showStartupModal,
        user,
        hasRequestedCloudSaveSlots,
        isCloudSaveSlotsLoading,
        refreshCloudSaveSlots,
    ]);

    // Manual save: Ctrl+S / Cmd+S and explicit Save button/menu.
    const handleManualSaveNow = useCallback(async () => {
        if (!user) {
            if (!isGuest) {
                addToast({ message: 'Sign in to save to cloud.', type: 'info' });
            } else if (saveOnThisDevice()) {
                addToast({ message: 'Saved on this device.', type: 'success' });
            } else {
                addToast({ message: 'Could not save on this device. Export the scenario to a file to keep it.', type: 'error' });
            }
            return;
        }
        if (activeCloudSaveSlotId) {
            // Save to active project
            const result = await triggerCloudSave();
            if (result.ok) {
                addToast({ message: `Saved to "${result.slot?.slotName ?? 'the cloud'}".`, type: 'success' });
            } else if (result.reason === 'in_progress') {
                addToast({ message: 'Still saving. Your latest changes are saved right after.', type: 'info' });
            } else if (result.reason === 'disabled' || result.reason === 'slot_selection_required') {
                addToast({ message: result.message ?? 'The scenario was not saved.', type: 'warning' });
            }
            // Any other error has already been shown by the save itself.
        } else {
            // No active project - open cloud saves modal to create one
            void handleOpenCloudSaves();
            addToast({ message: 'Save your scenario to create a project.', type: 'info' });
        }
    }, [user, isGuest, activeCloudSaveSlotId, triggerCloudSave, saveOnThisDevice, handleOpenCloudSaves, addToast]);

    useEffect(() => {
        const handleCtrlS = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                void handleManualSaveNow();
            }
        };
        window.addEventListener('keydown', handleCtrlS);
        return () => window.removeEventListener('keydown', handleCtrlS);
    }, [handleManualSaveNow]);

    // Beforeunload warning for unsaved changes
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (hasUnsavedCloudChanges && (user || activeCloudSaveSlotId)) {
                e.preventDefault();
                e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
                return e.returnValue;
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [hasUnsavedCloudChanges, user, activeCloudSaveSlotId]);

    const handleLoadCloudSlotCore = useCallback(async (slotId: string) => {
        const loaded = await loadFromCloudSlot(slotId);
        if (loaded) {
            setShowStartupModal(false);
        }
    }, [loadFromCloudSlot]);

    const handleLoadCloudSlotWithConfirm = useCallback((slotId: string) => {
        const slot = cloudSaveSlots.find((candidate) => candidate.id === slotId);
        const slotName = slot?.slotName || 'Selected Slot';

        if (!hasUnsavedCloudChanges) {
            void handleLoadCloudSlotCore(slotId);
            return;
        }

        setConfirmModal({
            title: 'Replace Current Scenario?',
            message: `Load "${slotName}" from cloud? Unsaved local changes will be replaced.`,
            variant: 'danger',
            confirmLabel: 'Load Slot',
            onConfirm: () => {
                setConfirmModal(null);
                void handleLoadCloudSlotCore(slotId);
            },
        });
    }, [cloudSaveSlots, hasUnsavedCloudChanges, handleLoadCloudSlotCore]);

    const handleDeleteCloudSlotWithConfirm = useCallback((slotId: string) => {
        const slot = cloudSaveSlots.find((candidate) => candidate.id === slotId);
        const slotName = slot?.slotName || 'Selected Slot';

        setConfirmModal({
            title: 'Delete Cloud Save Slot?',
            message: `Delete "${slotName}"? This cannot be undone.`,
            variant: 'danger',
            confirmLabel: 'Delete Slot',
            onConfirm: () => {
                setConfirmModal(null);
                void deleteCloudSaveById(slotId);
            },
        });
    }, [cloudSaveSlots, deleteCloudSaveById]);

    const handleSaveToCloudSlotWithConfirm = useCallback((slotId: string) => {
        const slot = cloudSaveSlots.find((candidate) => candidate.id === slotId);
        const slotName = slot?.slotName || 'Selected Slot';

        setConfirmModal({
            title: 'Overwrite Cloud Save?',
            message: `Save current scenario to "${slotName}"? This will overwrite that project.`,
            variant: 'danger',
            confirmLabel: 'Save Here',
            onConfirm: () => {
                setConfirmModal(null);
                void saveCurrentToCloudSlot(slotId);
            },
        });
    }, [cloudSaveSlots, saveCurrentToCloudSlot]);

    const handleExportScenario = useCallback(async (exportOptions: ScenarioExportOptions) => {
        const scenarioData = {
            ...buildScenarioExportPayload(scenarioPayload, exportOptions),
            timestamp: new Date().toISOString(),
        };
        const filename = scenarioName.replace(/[^a-z0-9]/gi, '_').toLowerCase() + '_export';
        try {
            await downloadScenarioCompressed(scenarioData, filename);
            setIsExportModalOpen(false);
            addToast({ message: 'Scenario exported successfully', type: 'success' });
        } catch (err) {
            addToast({ message: err instanceof Error ? err.message : 'Failed to export scenario', type: 'error' });
        }
    }, [scenarioName, scenarioPayload, addToast]);

    const handleImportScenarioCore = useCallback(async (file: File) => {
        // Validate file extension
        if (!isScenarioFile(file)) {
            addToast({ message: 'Invalid file type. Please select a .json or .wargame file.', type: 'error' });
            return;
        }

        try {
            // Read and decompress if needed (handles both .json and .wargame)
            const rawData = await readScenarioFile(file);
            const { data, repair } = openScenario(JSON.stringify(rawData));
            applyScenarioData(data, 'imported');
            clearActiveProject(); // Imported scenarios are untitled
            setShowStartupModal(false);
            const repairMessage = describeScenarioRepair(repair);
            addToast(repairMessage
                ? { message: repairMessage, type: 'warning' }
                : { message: 'Scenario imported successfully', type: 'success' });
        } catch (err) {
            addToast({ message: err instanceof Error ? err.message : 'Failed to import scenario. Invalid file format.', type: 'error' });
        }
    }, [applyScenarioData, clearActiveProject, addToast]);

    const handleImportScenario = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!hasUnsavedCloudChanges) {
            await handleImportScenarioCore(file);
            return;
        }

        setConfirmModal({
            title: 'Unsaved Changes',
            message: 'You have unsaved changes. Discard them and import a scenario?',
            variant: 'danger',
            confirmLabel: 'Discard & Import',
            onConfirm: () => {
                setConfirmModal(null);
                void handleImportScenarioCore(file);
            },
        });
    }, [hasUnsavedCloudChanges, handleImportScenarioCore]);

    const handleNewScenarioCore = useCallback(() => {
        resetScenario();
        clearActiveProject();
        setSelection(null);
        setTempShapes([]);
        setAiCameraView(undefined);
        setMapTerrainEnabled(false);
        setMapBuildingsEnabled(false);
        setMapGlobeEnabled(false);
        setMapSkyEnabled(false);
        setToolMode(ToolMode.SELECT);
        mapViewRef.current = NEW_SCENARIO_CAMERA;
        mapBoardRef.current?.setView(NEW_SCENARIO_CAMERA.center, NEW_SCENARIO_CAMERA.zoom);
        setShowStartupModal(false);
    }, [
        resetScenario,
        clearActiveProject,
        setSelection,
        setToolMode,
        setTempShapes,
        setAiCameraView,
        setMapTerrainEnabled,
        setMapBuildingsEnabled,
        setMapGlobeEnabled,
        setMapSkyEnabled,
    ]);

    const handleNewScenario = useCallback(() => {
        if (!hasUnsavedCloudChanges) {
            handleNewScenarioCore();
            return;
        }
        setConfirmModal({
            title: 'Unsaved Changes',
            message: 'You have unsaved changes. Discard them and start a new scenario?',
            variant: 'danger',
            confirmLabel: 'Discard & New',
            onConfirm: () => {
                setConfirmModal(null);
                handleNewScenarioCore();
            },
        });
    }, [hasUnsavedCloudChanges, handleNewScenarioCore]);

    const handleResetMap = useCallback(() => {
        handleStateUpdate({
            ...currentState,
            units: [],
            arrows: [],
            zones: [],
            annotations: [],
            rulers: [],
            drawings: [],
            mapImages: [],
            buildingClassifications: [],
        });
        setSelection(null);
    }, [currentState, handleStateUpdate, setSelection]);

    const handleAddMapImageWrapper = useCallback((imageUrl: string, options: AddMapImageOptions = {}) => {
        const currentViewportBounds = mapBoardRef.current?.getEngineAdapter()?.getViewportBounds() ?? viewportBounds;
        const viewportOverlayBounds: [[number, number], [number, number]] | undefined = currentViewportBounds
            ? [
                [currentViewportBounds.south, currentViewportBounds.west],
                [currentViewportBounds.north, currentViewportBounds.east],
            ]
            : undefined;
        const center = options.center
            ?? (currentViewportBounds
                ? {
                    lat: (currentViewportBounds.north + currentViewportBounds.south) / 2,
                    lng: (currentViewportBounds.east + currentViewportBounds.west) / 2,
                }
                : { lat: 51.505, lng: -0.09 });
        const resolvedOptions: AddMapImageOptions = {
            ...options,
            center,
            bounds: options.bounds ?? (options.fitToViewport ? viewportOverlayBounds : undefined),
        };

        const newId = handleAddMapImage(imageUrl, resolvedOptions);
        setSelection(setSingleSelection('IMAGE', [newId]));
        setToolMode(ToolMode.SELECT);
    }, [viewportBounds, handleAddMapImage, setSelection, setToolMode]);

    const handleAdvisorMirrorStateChange = useCallback((nextState: AIAdvisorMirrorState) => {
        setAdvisorMirrorState(nextState);
    }, []);

    // Memoized handlers for inline functions (prevents re-renders)
    const handleExpandTimeline = useCallback(() => setBottomOpen(true), [setBottomOpen]);
    const handleToolbarToolModeSelect = useCallback((mode: ToolMode) => {
        // On phones and tablets the menu covers the map, where the tool is used.
        if (isMobileViewport && mode !== ToolMode.SELECT) {
            closePanels();
        }
    }, [closePanels, isMobileViewport]);

    const toolbarProps = useMemo(() => ({
        toolMode,
        setToolMode,
        selectedFaction,
        setSelectedFaction,
        selectedUnitType,
        setSelectedUnitType: handleSelectUnitType,
        unitDefinitions,
        setUnitDefinitions,
        factions,
        setFactions,
        arrowThickness,
        setArrowThickness,
        colorMode,
        symbolStandard,
        mapTheme,
        selectedZoneShape,
        setSelectedZoneShape,
        selectedZoneColor,
        setSelectedZoneColor,
        selectedZoneLabel,
        setSelectedZoneLabel,
        selectedPenColor,
        setSelectedPenColor,
        markPersistence,
        setMarkPersistence,
        selectedArrowColor,
        setSelectedArrowColor,
        selectedArrowLabel,
        setSelectedArrowLabel,
        uiTheme,
        activeArrowType,
        setActiveArrowType,
        activeArrowPathMode,
        setActiveArrowPathMode,
        onToolModeSelect: handleToolbarToolModeSelect,
        onTouchDragEnd: handleTouchDragEnd,
    }), [
        toolMode,
        setToolMode,
        selectedFaction,
        setSelectedFaction,
        selectedUnitType,
        handleSelectUnitType,
        unitDefinitions,
        setUnitDefinitions,
        factions,
        setFactions,
        arrowThickness,
        setArrowThickness,
        colorMode,
        symbolStandard,
        mapTheme,
        selectedZoneShape,
        setSelectedZoneShape,
        selectedZoneColor,
        setSelectedZoneColor,
        selectedZoneLabel,
        setSelectedZoneLabel,
        selectedPenColor,
        setSelectedPenColor,
        markPersistence,
        setMarkPersistence,
        selectedArrowColor,
        setSelectedArrowColor,
        selectedArrowLabel,
        setSelectedArrowLabel,
        uiTheme,
        activeArrowType,
        setActiveArrowType,
        activeArrowPathMode,
        setActiveArrowPathMode,
        handleToolbarToolModeSelect,
        handleTouchDragEnd,
    ]);

    const displaySettingsProps = useMemo(() => ({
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
    }), [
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
    ]);

    const infoPanelProps = useMemo(() => ({
        currentState,
        selection,
        onUpdateState: handleStateUpdate,
        onUpdateNotes: handleUpdateNotes,
        onUpdateOperationalNotes: handleUpdateOperationalNotes,
        onUpdateROE: handleUpdateROE,
        colorMode,
        mapTheme,
        unitDefinitions,
        factions,
        uiTheme,
        lintResults: searchResults,
        arrowThickness,
    }), [
        arrowThickness,
        currentState,
        selection,
        handleStateUpdate,
        handleUpdateNotes,
        handleUpdateOperationalNotes,
        handleUpdateROE,
        colorMode,
        mapTheme,
        unitDefinitions,
        factions,
        uiTheme,
        searchResults,
    ]);

    const updateTimelineClock = useCallback((updates: Partial<ScenarioTimeline['clock']>) => {
        setScenarioTimeline(prev => ({
            ...prev,
            clock: {
                ...prev.clock,
                ...updates,
            },
        }));
    }, [setScenarioTimeline]);

    const updateTimelineSettings = useCallback((updates: Partial<NonNullable<ScenarioTimeline['settings']>>) => {
        setScenarioTimeline(prev => ({
            ...prev,
            settings: {
                ...(prev.settings ?? {}),
                ...updates,
            },
        }));
    }, [setScenarioTimeline]);

    useEffect(() => {
        const previousHtmlOverflow = document.documentElement.style.overflow;
        const previousBodyOverflow = document.body.style.overflow;
        const previousHtmlOverscroll = document.documentElement.style.overscrollBehavior;
        const previousBodyOverscroll = document.body.style.overscrollBehavior;

        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        document.documentElement.style.overscrollBehavior = 'none';
        document.body.style.overscrollBehavior = 'none';

        return () => {
            document.documentElement.style.overflow = previousHtmlOverflow;
            document.body.style.overflow = previousBodyOverflow;
            document.documentElement.style.overscrollBehavior = previousHtmlOverscroll;
            document.body.style.overscrollBehavior = previousBodyOverscroll;
        };
    }, []);

    /** Moving in time drops map edits that are not recorded, so ask first. */
    const confirmLosingDraft = useCallback((proceed: () => void) => {
        if (!hasTimelineDraft) {
            proceed();
            return;
        }
        setConfirmModal(open => open ?? {
            title: 'Changes Not Recorded',
            message: 'You have changed the map at this point in time without pressing Record. Discard the changes and go on? Cancel to go back and record them.',
            variant: 'danger',
            confirmLabel: 'Discard Changes',
            onConfirm: () => {
                setConfirmModal(null);
                proceed();
            },
        });
    }, [hasTimelineDraft]);
    const handleSetTimelineMode = useCallback((mode: ScenarioTimeline['clock']['mode']) => {
        if (mode !== scenarioTimeline.clock.mode) confirmLosingDraft(() => setTimelineMode(mode));
    }, [confirmLosingDraft, scenarioTimeline.clock.mode, setTimelineMode]);
    const handleSetScenarioTime = useCallback((time: number) => {
        confirmLosingDraft(() => setScenarioTime(time));
    }, [confirmLosingDraft, setScenarioTime]);
    const handleDeleteTimelineEvent = useCallback((eventId: string) => {
        confirmLosingDraft(() => deleteTimelineEvent(eventId));
    }, [confirmLosingDraft, deleteTimelineEvent]);
    const handleGenerateTimeline = useCallback(() => {
        confirmLosingDraft(generateTimelineFromSlides);
    }, [confirmLosingDraft, generateTimelineFromSlides]);

    const timelineProps = useMemo(() => ({
        slides,
        currentSlideIndex,
        setCurrentSlideIndex,
        scenarioTimeline,
        onSetTimelineMode: handleSetTimelineMode,
        onSetScenarioTime: handleSetScenarioTime,
        onUpdateTimelineClock: updateTimelineClock,
        onUpdateTimelineSettings: updateTimelineSettings,
        onAddTimelineEvent: addTimelineEvent,
        onDeleteTimelineEvent: handleDeleteTimelineEvent,
        onRecordCurrentStateAtTime: recordCurrentStateAtTime,
        onGenerateTimelineFromPhases: handleGenerateTimeline,
        onAddSlide: handleAddSlide,
        onCopySlide: handleCopySlide,
        onDeleteSlide: handleDeleteSlide,
        onMoveSlide: handleMoveSlide,
        onRenameSlide: handleRenameSlide,
        onUpdateSlideNotes: handleUpdateSlideNotes,
        onUpdateSlideTiming: handleUpdateSlideTiming,
        onUpdateSlidePhaseType: handleUpdateSlidePhaseType,
        uiTheme,
        isPresenting,
        getCurrentMapView,
        onSetSlideCamera: setSlideCamera,
        followPhaseCamera,
        onToggleFollowPhaseCamera: handleToggleFollowPhaseCamera,
    }), [
        slides,
        currentSlideIndex,
        setCurrentSlideIndex,
        scenarioTimeline,
        handleSetTimelineMode,
        handleSetScenarioTime,
        updateTimelineClock,
        updateTimelineSettings,
        addTimelineEvent,
        handleDeleteTimelineEvent,
        recordCurrentStateAtTime,
        handleGenerateTimeline,
        handleAddSlide,
        handleCopySlide,
        handleDeleteSlide,
        handleMoveSlide,
        handleRenameSlide,
        handleUpdateSlideNotes,
        handleUpdateSlideTiming,
        handleUpdateSlidePhaseType,
        uiTheme,
        isPresenting,
        getCurrentMapView,
        setSlideCamera,
        followPhaseCamera,
        handleToggleFollowPhaseCamera,
    ]);

    // Memoized computed values
    const highestRisk = useMemo(() =>
        searchResults.find(r => r.riskLevel === 'HIGH') || searchResults.find(r => r.riskLevel === 'MEDIUM'),
        [searchResults]
    );

    const lintResultsForMap = useMemo(() =>
        viewMode === 'IHL_SEARCHER' ? searchResults : [],
        [viewMode, searchResults]
    );

    // --- RENDER LOGIC (after all hooks) ---

    // Main app content
    return (
        <div
            className={`fixed inset-x-0 top-0 flex h-dvh min-h-0 w-screen flex-col overflow-hidden overscroll-none font-sans selection:bg-blue-500/30 select-none ${uiTheme === 'LIGHT' ? 'bg-slate-100 text-slate-900' : 'bg-[#0a0a0a] text-gray-200'}`}
        >
            {/* Toast notifications */}
            <ToastContainer />

            <TopBar
                scenarioName={scenarioName}
                onRename={setScenarioName}
                onNew={handleNewScenario}
                onExport={() => setIsExportModalOpen(true)}
                onImport={handleImportScenario}
                onOpenSettings={openSettings}
                onAddImage={handleAddMapImageWrapper}
                uiTheme={uiTheme}
                colorMode={colorMode}
                viewMode={viewMode}
                onSetViewMode={setViewMode}
                isSearching={isSearching}
                isLinting={isSearching}
                mapEngine={mapEngine}
                onSetMapEngine={handleSetMapEngine}
                mapTheme={mapTheme}
                onSetMapTheme={handleSetMapTheme}
                showMapLabels={showMapLabels}
                onSetShowMapLabels={setShowMapLabels}
                mapGlobeEnabled={mapGlobeEnabled}
                onSetMapGlobeEnabled={setMapGlobeEnabled}
                mapSkyEnabled={mapSkyEnabled}
                onSetMapSkyEnabled={setMapSkyEnabled}
                onOpenLogin={() => safeLocation.navigate('/auth?next=%2Fsandbox')}
                onOpenCloudSaves={handleOpenCloudSaves}
                onOpenProfile={openProfile}
                onStartPresentation={handleStartPresentation}
                isPresenting={isPresenting && isLivePresentation}
                isWaiting={Boolean(presenterChannelCode) && !isLivePresentation}
                currentSlide={slides[currentSlideIndex]}
                onResetMap={handleResetMap}
                onUndo={undo}
                onRedo={redo}
                canUndo={canUndo}
                canRedo={canRedo}
                saveStatus={saveStatus}
                lastSavedAt={lastSavedAt}
                activeProjectName={activeProjectName}
                hasUnsavedCloudChanges={hasUnsavedCloudChanges}
                onSave={handleManualSaveNow}
                displaySettingsProps={displaySettingsProps}
            />

            <Suspense fallback={null}>
                {isExportModalOpen && (
                    <ExportScenarioModal
                        isOpen={isExportModalOpen}
                        uiTheme={uiTheme}
                        onClose={() => setIsExportModalOpen(false)}
                        onExport={handleExportScenario}
                    />
                )}
            </Suspense>

            <Suspense fallback={null}>
                {isSettingsOpen && (
                    <SettingsModal
                        isOpen={isSettingsOpen} onClose={closeSettings}
                        colorMode={colorMode} setColorMode={setColorMode}
                        uiTheme={uiTheme} setUiTheme={setUiTheme}
                        uiScale={uiScale} setUiScale={setUiScale}
                        mapTerrainDemProvider={mapTerrainDemProvider}
                        setMapTerrainDemProvider={setMapTerrainDemProvider}
                    />
                )}
            </Suspense>

            <Suspense fallback={null}>
                {isProfileOpen && (
                    <ProfileModal
                        isOpen={isProfileOpen}
                        onClose={closeProfile}
                        uiTheme={uiTheme}
                    />
                )}
            </Suspense>

            <Suspense fallback={null}>
                {isPresenterModalOpen && (
                    <PresenterShareModal
                        isOpen={isPresenterModalOpen}
                        onClose={() => {
                            setIsPresenterModalOpen(false);
                        }}
                        channelCode={presenterChannelCode}
                        hasPassword={Boolean(channelPassword)}
                        generatedPassword={channelPassword || undefined}
                        participants={presenterParticipants}
                        onEndPresentation={handleEndPresentation}
                        onRefreshChannel={handleRefreshChannel}
                        presenterSettings={presenterSettings}
                        onUpdateSettings={handleUpdatePresenterSettings}
                        onSetPassword={setChannelPassword}
                        onGeneratePassword={generatePassword}
                        onCreatePoll={handleCreatePoll}
                        onAssignTeam={handleAssignTeamFromPresenter}
                        onClearAllAnnotations={() => {
                            setPresenterAnnotations([]);
                            clearAllAnnotations();
                        }}
                        annotationCount={presenterAnnotations.length}
                        mode={effectivePresentationMode ?? 'configuring'}
                        onStartPresentation={handleStartPresentationFromModal}
                        isStarting={isStartingPresentation}
                        // Channel code generation (explicit, not automatic)
                        onGenerateCode={handleGenerateChannelCode}
                        isReconnecting={presenterIsReconnecting}
                        // Reconnect to persisted session (explicit, not automatic)
                        persistedChannelCode={getPersistedChannelCode()}
                        onReconnect={handleReconnectToChannel}
                        // Poll management props
                        pollVotes={pollVotes}
                        onAddPoll={handleAddPoll}
                        onUpdatePoll={handleUpdatePoll}
                        onDeletePoll={handleDeletePoll}
                        onActivatePoll={handleActivatePoll}
                        participantLocations={participantLocations}
                    />
                )}
            </Suspense>

            {/* Confirm Modal */}
            <Suspense fallback={null}>
                {confirmModal && (
                    <ConfirmModal
                        isOpen={true}
                        title={confirmModal.title}
                        message={confirmModal.message}
                        variant={confirmModal.variant ?? 'default'}
                        confirmLabel={confirmModal.confirmLabel ?? 'Confirm'}
                        cancelLabel={confirmModal.cancelLabel ?? 'Cancel'}
                        onConfirm={confirmModal.onConfirm}
                        onCancel={() => setConfirmModal(null)}
                    />
                )}
            </Suspense>

            {/* Startup Modal - shown on app load for logged-in users */}
            <Suspense fallback={null}>
                {showStartupModal && (
                    <StartupModal
                        isOpen={showStartupModal}
                        uiTheme={uiTheme}
                        isLoggedIn={Boolean(user)}
                        slots={cloudSaveSlots}
                        isLoading={isCloudSaveSlotsLoading}
                        error={cloudSaveSlotsError}
                        activeSlotId={activeCloudSaveSlotId}
                        actionType={cloudActionType}
                        actionSlotId={cloudActionSlotId}
                        onRefresh={() => { void refreshCloudSaveSlots({ showErrorToast: true }); }}
                        onNewScenario={handleNewScenario}
                        onImportScenario={handleImportScenario}
                        onLoadSlot={handleLoadCloudSlotWithConfirm}
                        onRenameSlot={(slotId, slotName) => { void renameCloudSaveById(slotId, slotName); }}
                        onDeleteSlot={handleDeleteCloudSlotWithConfirm}
                    />
                )}
            </Suspense>

            <Suspense fallback={null}>
                {isCloudSavesModalOpen && (
                    <CloudSaveSlotsModal
                        isOpen={isCloudSavesModalOpen}
                        uiTheme={uiTheme}
                        defaultSlotName={scenarioName}
                        slots={cloudSaveSlots}
                        hasLoadedSlots={hasRequestedCloudSaveSlots}
                        isLoading={isCloudSaveSlotsLoading}
                        error={cloudSaveSlotsError}
                        activeSlotId={activeCloudSaveSlotId}
                        actionType={cloudActionType}
                        actionSlotId={cloudActionSlotId}
                        onRefresh={() => { void refreshCloudSaveSlots({ showErrorToast: true }); }}
                        onClose={() => setIsCloudSavesModalOpen(false)}
                        onCreateSlot={(slotName) => { void createCloudSaveFromCurrent(slotName); }}
                        onSaveToSlot={handleSaveToCloudSlotWithConfirm}
                        onLoadSlot={handleLoadCloudSlotWithConfirm}
                        onRenameSlot={(slotId, slotName) => { void renameCloudSaveById(slotId, slotName); }}
                        onDeleteSlot={handleDeleteCloudSlotWithConfirm}
                    />
                )}
            </Suspense>

            {/* Keyboard Shortcuts Modal */}
            <Suspense fallback={null}>
                {isShortcutsModalOpen && (
                    <KeyboardShortcutsModal
                        isOpen={isShortcutsModalOpen}
                        onClose={() => setIsShortcutsModalOpen(false)}
                        uiTheme={uiTheme}
                    />
                )}
            </Suspense>

            <div ref={mapWorkspaceRef} className="relative flex-1 overflow-hidden bg-black">

                {/* Linter Warning Toast */}
                {viewMode === 'IHL_SEARCHER' && highestRisk && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[2000] animate-in slide-in-from-top-4 fade-in duration-300">
                        <div className={`flex items-center gap-3 px-4 py-2 rounded-lg shadow-2xl border ${highestRisk.riskLevel === 'HIGH' ? 'bg-red-500/90 border-red-400 text-white' : 'bg-yellow-500/90 border-yellow-400 text-black'}`}>
                            <AlertTriangle className="w-5 h-5 shrink-0 animate-pulse" />
                            <div>
                                <div className="text-xs font-bold uppercase tracking-wide">IHL Warning</div>
                                <div className="text-[10px] font-mono opacity-90">{highestRisk.citation}: {highestRisk.warning}</div>
                            </div>
                        </div>
                    </div>
                )}

                <div className="absolute inset-0 z-0">
                    <MapErrorBoundary>
                        <MapBoard
                            ref={mapBoardRef}
                            state={currentState}
                            toolMode={toolMode} onSetToolMode={setToolMode}
                            selectedFaction={selectedFaction}
                            selectedUnitType={selectedUnitType}
                            unitDefinitions={unitDefinitions}
                            factions={factions}
                            selection={selection} onSelect={setSelection}
                            onUpdateState={handleStateUpdate}
                            symbolSize={symbolSize} arrowThickness={arrowThickness}
                            showLabels={showLabels} showUnitLabels={showUnitLabels} setShowUnitLabels={setShowUnitLabels}
                            showMapLabels={showMapLabels}
                            showStatus={showStatus}
                            showGrid={showGrid}
                            snapToGrid={snapToGrid}
                            gridType={gridType} gridSize={gridSize}
                            gridSnapAnchor={gridSnapAnchor}
                            symbolStandard={symbolStandard}
                            onNavigateSlide={handleNavigateSlide}
                            canPrevPhase={currentSlideIndex > 0}
                            canNextPhase={currentSlideIndex < slides.length - 1}
                            currentPhaseIndex={currentSlideIndex}
                            phaseCount={slides.length}
                            colorMode={colorMode}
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
                            uiTheme={uiTheme}
                            selectedZoneShape={selectedZoneShape} selectedZoneColor={selectedZoneColor} selectedZoneLabel={selectedZoneLabel}
                            selectedPenColor={selectedPenColor}
                            markPersistence={markPersistence}
                            selectedArrowColor={selectedArrowColor}
                            selectedArrowLabel={selectedArrowLabel}

                            leftPanelOpen={panelsReserveMapSpace && leftOpen}
                            rightPanelOpen={panelsReserveMapSpace && rightOpen}
                            bottomPanelOpen={bottomOpen}
                            scaledLeftWidth={clampedLeftWidth}
                            scaledRightWidth={clampedRightWidth}
                            scaledBottomHeight={clampedBottomHeight}
                            showMapControls={!isPresenting || presenterSettings.viewSettings.showMapControls}
                            showLegend={!isPresenting || presenterSettings.viewSettings.showLegend}

                            onCameraMove={handleCameraMove}
                            forcedView={aiCameraView}
                            tempShapes={tempShapes}
                            onUpdateTempShapes={handleUpdateTempShapes}
                            onPointerMove={handlePointerMove}
                            isPresenting={isPresenting}
                            laserPointer={isPresenting && presenterSettings.pointerSettings.enabled ? localPresenterPointer : null}

                            onBoundsChange={handleBoundsChange}

                            lintResults={lintResultsForMap}

                            protectedSites={protectedSites}
                            activeSiteCategories={activeSiteCategories}
                            onToggleSiteCategory={handleToggleSiteCategory}
                            activeArrowType={activeArrowType}
                            activeArrowPathMode={activeArrowPathMode}

                            // Presenter view: show viewer annotations
                            viewerAnnotations={isPresenting ? presenterAnnotations : []}
                            viewerId={effectiveViewerId}
                            viewerName={profile?.display_name || user?.email?.split('@')[0] || 'Viewer'}
                            onAnnotationRemove={isPresenting ? handlePresenterAnnotationRemove : undefined}
                            onAnnotationAnswer={isPresenting ? handlePresenterAnswerSubmit : undefined}
                            onAnnotationAnswerRemove={isPresenting ? handlePresenterAnswerRemove : undefined}
                            isPresenter={isPresenting}

                            // Presenter annotation placement
                            onMapClick={isPresenting && presenterAnnotationMode ? handlePresenterMapClick : undefined}

                            // Participant cursors (show viewer cursors on presenter's screen)
                            participantCursors={isPresenting ? participantCursors : []}
                            cursorSettings={presenterSettings.cursorSettings}
                            participantLocations={isPresenting ? participantLocations : []}
                            locationSettings={presenterSettings.locationSettings}
                            myUserId={effectiveViewerId}
                        />
                    </MapErrorBoundary>
                </div>

                {advisorEnabled && (
                    <AIErrorBoundary>
                        <Suspense
                            fallback={
                                <div className="absolute inset-0 z-[1100] flex items-center justify-center pointer-events-none">
                                    <div className="flex flex-col items-center gap-2 px-4 py-3 rounded-lg bg-black/70 border border-white/10 shadow-2xl">
                                        <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />
                                        <span className="text-xs text-gray-300">Loading advisor panel...</span>
                                    </div>
                                </div>
                            }
                        >
                            <AdvisorPanel
                                currentState={currentState}
                                slides={slides}
                                currentSlideIndex={currentSlideIndex}
                                mapBounds={advisorMapBounds || undefined}
                                rightPanelOpen={panelsReserveMapSpace && rightOpen}
                                hideOpenButton={!panelsReserveMapSpace && (leftOpen || rightOpen || bottomOpen)}
                                leftPanelOpen={panelsReserveMapSpace && leftOpen}
                                bottomPanelOpen={bottomOpen}
                                scaledLeftWidth={clampedLeftWidth}
                                scaledRightWidth={clampedRightWidth}
                                scaledBottomHeight={clampedBottomHeight}
                                uiTheme={uiTheme}
                                onUpdateState={handleStateUpdate}
                                onMirrorStateChange={handleAdvisorMirrorStateChange}
                                defaultOpen={advisorOpenRequestId > 0}
                                openRequestId={advisorOpenRequestId}
                                aiControlSettings={presenterSettings.aiControlSettings}
                                activityLog={presenterSettings.aiActivityLog}
                                mcpEditLog={mcpEditLog}
                                onAIControlSettingsChange={handleUpdateAIControlSettings}
                                onClearActivityLog={handleClearAIActivityLog}
                                onPushPoll={isPresenting && presenterConnected ? handlePushLearnPoll : undefined}
                            />
                        </Suspense>
                    </AIErrorBoundary>
                )}

                {!advisorEnabled && (panelsReserveMapSpace || !(leftOpen || rightOpen || bottomOpen)) && (
                    <button
                        onClick={handleLaunchAdvisor}
                        aria-label="Open IHL Advisor"
                        className={`absolute z-[1200] p-2 rounded-lg flex items-center justify-center transition-colors backdrop-blur-sm border shadow-lg ${uiTheme === 'LIGHT' ? 'bg-white/95 hover:bg-slate-100 text-slate-700 border-slate-200' : 'bg-[#1c1c1e]/90 hover:bg-[#2c2c2e] text-white/80 border-white/10'}`}
                        style={advisorLauncherStyle}
                    >
                        <span className={`font-bold text-xs ${uiTheme === 'LIGHT' ? 'text-slate-600' : 'text-white/80'}`}>AI</span>
                    </button>
                )}

                <SandboxPanels
                    leftOpen={leftOpen}
                    rightOpen={rightOpen}
                    bottomOpen={bottomOpen}
                    clampedLeftWidth={clampedLeftWidth}
                    clampedRightWidth={clampedRightWidth}
                    clampedBottomHeight={clampedBottomHeight}
                    uiTheme={uiTheme}
                    themeColors={themeColors}
                    isMobileViewport={isMobileViewport}
                    onToggleLeft={toggleLeft}
                    onToggleRight={toggleRight}
                    onToggleBottom={toggleBottom}
                    onClosePanels={closePanels}
                    onExpandTimeline={handleExpandTimeline}
                    toolbarProps={toolbarProps}
                    infoPanelProps={infoPanelProps}
                    timelineProps={timelineProps}
                />

                <PresenterOverlay
                    isPresenting={isPresenting}
                    presenterConnected={presenterConnected}
                    isLivePresentation={isLivePresentation}
                    leftOpen={panelsReserveMapSpace && leftOpen}
                    rightOpen={panelsReserveMapSpace && rightOpen}
                    bottomOpen={bottomOpen}
                    clampedLeftWidth={clampedLeftWidth}
                    clampedRightWidth={clampedRightWidth}
                    clampedBottomHeight={clampedBottomHeight}
                    presenterChatMessages={presenterChatMessages}
                    presenterParticipants={presenterParticipants}
                    presenterSettings={presenterSettings}
                    presenterAnnotationMode={presenterAnnotationMode}
                    setPresenterAnnotationMode={setPresenterAnnotationMode}
                    sendChatMessage={sendChatMessage}
                    removeChatMessage={removeChatMessage}
                    clearChat={clearChat}
                    userId={user?.id || 'presenter'}
                    viewerName={user?.email?.split('@')[0] || 'Presenter'}
                    presenterPendingQuestionPos={presenterPendingQuestionPos}
                    presenterQuestionMessage={presenterQuestionMessage}
                    setPresenterQuestionMessage={setPresenterQuestionMessage}
                    onPresenterQuestionSubmit={handlePresenterQuestionSubmit}
                    onPresenterQuestionCancel={handlePresenterQuestionCancel}
                />
            </div>
        </div>
    );
};

export default App;





