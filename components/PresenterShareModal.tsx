import React, { useState, useCallback, useEffect, useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
    X,
    Copy,
    Check,
    Users,
    QrCode,
    StopCircle,
    ExternalLink,
    Lock,
    Eye,
    EyeOff,
    MousePointer2,
    MessageSquare,
    BarChart3,
    ChevronDown,
    ChevronUp,
    RefreshCw,
    MonitorPlay,
    Plus,
    Loader,
    MapPin,
} from 'lucide-react';
import type {
    PresenterSettings,
    PresenterViewSettings,
    PointerSettings,
    AnnotationSettings,
    LivePresenceVisibility,
    LocationSettings,
    ParticipantLocation,
    Poll,
    PollVote,
    CursorSettings,
    ViewerPermissions,
    AudienceAIAdvisorMode,
} from '../types';
import TeamManager from './TeamManager';
import PollCreator from './PollCreator';
import PollManager from './PollManager';
import PollResultsModal from './PollResultsModal';
import ViewerList from './presenter/ViewerList';
import { safeClipboard, safeConfirm, safeLocation, safeWindow } from '../utils/browserGuards';
import { createQrCodeDataUrl } from '../utils/localQrCode';

interface Participant {
    odUserId: string;
    displayName: string;
    isHost: boolean;
    teamId?: string;
}

interface PresenterShareModalProps {
    isOpen: boolean;
    onClose: () => void;
    channelCode: string | null;
    participants: Participant[];
    onEndPresentation: () => void | Promise<void>;
    onRefreshChannel?: () => Promise<void>;
    presenterSettings: PresenterSettings;
    onUpdateSettings: (settings: PresenterSettings) => void;
    onSetPassword: (password: string | null) => Promise<boolean>;
    onGeneratePassword?: () => string;
    onCreatePoll: (poll: Poll) => void;
    hasPassword?: boolean;
    generatedPassword?: string;
    onAssignTeam?: (viewerId: string, teamId: string) => void;
    onClearAllAnnotations?: () => void;
    annotationCount?: number;
    mode: 'configuring' | 'live';
    onStartPresentation: () => void;
    isStarting?: boolean;
    onGenerateCode?: () => Promise<void>;
    isReconnecting?: boolean;
    persistedChannelCode?: string | null;
    onReconnect?: (code: string) => Promise<void>;
    pollVotes?: Record<string, PollVote[]>;
    onAddPoll?: (poll: Poll) => void;
    onUpdatePoll?: (poll: Poll) => void;
    onDeletePoll?: (pollId: string) => void;
    onActivatePoll?: (pollId: string | null) => void;
    participantLocations?: ParticipantLocation[];
}

type SettingsTab = 'share' | 'view' | 'pointer' | 'annotations' | 'teams' | 'polls';

type TabDefinition = {
    id: SettingsTab;
    label: string;
    icon: LucideIcon;
};

type ToggleDefinition<T extends string> = {
    key: T;
    label: string;
    description?: string;
};

type ViewToggleKey = Exclude<keyof PresenterViewSettings, 'audienceAIAdvisorMode'>;

type ChoiceOption<T extends string | number> = {
    value: T;
    label: string;
};

const TAB_DEFINITIONS: TabDefinition[] = [
    { id: 'share', label: 'Share', icon: QrCode },
    { id: 'view', label: 'View', icon: Eye },
    { id: 'pointer', label: 'Pointer', icon: MousePointer2 },
    { id: 'annotations', label: 'Marks', icon: MessageSquare },
    { id: 'teams', label: 'Teams', icon: Users },
    { id: 'polls', label: 'Polls', icon: BarChart3 },
];

const VIEW_TOGGLES: ToggleDefinition<ViewToggleKey>[] = [
    { key: 'showToolbar', label: 'Toolbar', description: 'Left sidebar tools' },
    { key: 'showTimeline', label: 'Timeline', description: 'Bottom phase controls' },
    { key: 'showInfoPanel', label: 'Info panel', description: 'Right sidebar details' },
    { key: 'showTopBar', label: 'Top navigation', description: 'File, map and display menus' },
    { key: 'showMapControls', label: 'Map controls', description: 'Zoom, scale, and reset-north controls' },
    { key: 'showMapLayerControls', label: 'Map layer buttons', description: 'Terrain, buildings, globe, and sky buttons' },
    { key: 'showLegend', label: 'Map legend', description: 'Faction and grid legend' },
    { key: 'showAudienceTools', label: 'Audience tools', description: 'Marks, chat, and polls' },
    { key: 'syncViewerCamera', label: 'Sync viewer camera', description: 'Keep viewers on your map position' },
];

type AudienceAdvisorVisibility = 'HIDDEN' | AudienceAIAdvisorMode;

const AUDIENCE_ADVISOR_OPTIONS: ChoiceOption<AudienceAdvisorVisibility>[] = [
    { value: 'HIDDEN', label: 'Hidden' },
    { value: 'MIRROR', label: 'Read-Only Mirror' },
    { value: 'INTERACTIVE', label: 'Audience Interactive' },
];

const VIEWER_PERMISSION_TOGGLES: ToggleDefinition<keyof ViewerPermissions>[] = [
    { key: 'canPlaceUnits', label: 'Place units' },
    { key: 'canDrawArrows', label: 'Draw arrows' },
    { key: 'canAddZones', label: 'Add zones' },
    { key: 'canMeasure', label: 'Measure distance' },
    { key: 'canChangeView', label: 'Change map layers' },
];

const LIVE_PRESENCE_VISIBILITY_OPTIONS: ChoiceOption<LivePresenceVisibility>[] = [
    { value: 'presenter_only', label: 'Presenter only' },
    { value: 'team', label: 'Team only' },
    { value: 'team_and_presenter', label: 'Team + presenter' },
    { value: 'everyone', label: 'Everyone' },
    { value: 'everyone_except_presenter', label: 'Everyone except presenter' },
];

const POINTER_STYLE_OPTIONS: ChoiceOption<PointerSettings['style']>[] = [
    { value: 'cursor', label: 'Cursor' },
    { value: 'dot', label: 'Dot' },
    { value: 'crosshair', label: 'Crosshair' },
    { value: 'spotlight', label: 'Spotlight' },
];

const PRESENCE_RENDER_LIMIT_OPTIONS: ChoiceOption<number>[] = [
    { value: 25, label: '25' },
    { value: 50, label: '50' },
    { value: 75, label: '75' },
    { value: 150, label: '150' },
];

const ANSWER_PERMISSION_OPTIONS: ChoiceOption<AnnotationSettings['answerPermission']>[] = [
    { value: 'presenter_only', label: 'Presenter' },
    { value: 'presenter_and_team', label: 'Team' },
    { value: 'anyone', label: 'Anyone' },
];

const ANNOTATION_VISIBILITY_OPTIONS: ChoiceOption<AnnotationSettings['defaultVisibility']>[] = [
    { value: 'presenter', label: 'Presenter Only' },
    { value: 'team', label: 'Team' },
    { value: 'all', label: 'Everyone' },
];

const POINTER_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ffffff', '#000000'] as const;
const noopPollHandler = () => {};

function StatusPill({
    children,
    tone = 'default',
}: {
    children: React.ReactNode;
    tone?: 'default' | 'live' | 'warning' | 'success';
}) {
    const toneClass = tone === 'live'
        ? 'bg-green-500/10 text-green-300 border-green-500/20'
        : tone === 'warning'
            ? 'bg-yellow-500/10 text-yellow-300 border-yellow-500/20'
            : tone === 'success'
                ? 'bg-blue-500/10 text-blue-300 border-blue-500/20'
                : 'bg-white/5 text-gray-300 border-white/10';

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${toneClass}`}>
            {children}
        </span>
    );
}

function SettingSection({
    title,
    description,
    children,
}: {
    title?: string;
    description?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            {title ? (
                <div className="mb-3">
                    <h3 className="text-sm font-semibold text-white">{title}</h3>
                    {description ? <p className="mt-1 text-xs text-gray-500">{description}</p> : null}
                </div>
            ) : null}
            <div className="space-y-3">{children}</div>
        </section>
    );
}

function ToggleRow({
    checked,
    description,
    disabled = false,
    icon: Icon,
    label,
    onToggle,
}: {
    checked: boolean;
    description?: string;
    disabled?: boolean;
    icon?: LucideIcon;
    label: string;
    onToggle: () => void;
}) {
    return (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-black/10 px-3 py-2.5">
            <div className="min-w-0">
                <div className="flex items-center gap-2">
                    {Icon ? <Icon className="w-4 h-4 text-gray-400 flex-shrink-0" /> : null}
                    <span className="text-sm text-gray-200">{label}</span>
                </div>
                {description ? <p className="mt-1 text-xs text-gray-500">{description}</p> : null}
            </div>
            <button
                type="button"
                onClick={onToggle}
                disabled={disabled}
                aria-pressed={checked}
                aria-label={label}
                className={`relative mt-0.5 h-6 w-12 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 ${
                    checked ? 'bg-blue-600' : 'bg-white/20'
                } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
                <div
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                        checked ? 'translate-x-7' : 'translate-x-1'
                    }`}
                />
            </button>
        </div>
    );
}

function SegmentedControl<T extends string | number>({
    label,
    options,
    value,
    onChange,
}: {
    label: string;
    options: ChoiceOption<T>[];
    value: T;
    onChange: (value: T) => void;
}) {
    return (
        <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                {label}
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
                {options.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        onClick={() => onChange(option.value)}
                        className={`rounded-xl px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 ${
                            value === option.value
                                ? 'bg-blue-600 text-white'
                                : 'bg-white/5 text-gray-400 hover:bg-white/10'
                        }`}
                        aria-pressed={value === option.value}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

const PresenterShareModal: React.FC<PresenterShareModalProps> = ({
    isOpen,
    onClose,
    channelCode,
    participants,
    onEndPresentation,
    onRefreshChannel,
    presenterSettings,
    onUpdateSettings,
    onSetPassword,
    onGeneratePassword,
    onCreatePoll,
    hasPassword = false,
    generatedPassword,
    onAssignTeam,
    onClearAllAnnotations,
    annotationCount = 0,
    mode,
    onStartPresentation,
    isStarting = false,
    onGenerateCode,
    isReconnecting = false,
    persistedChannelCode,
    onReconnect,
    pollVotes = {},
    onAddPoll,
    onUpdatePoll,
    onDeletePoll,
    onActivatePoll,
    participantLocations = [],
}) => {
    const modalTitleId = useId();
    const modalDescriptionId = useId();
    const [copied, setCopied] = useState(false);
    const [passwordCopied, setPasswordCopied] = useState(false);
    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<SettingsTab>('share');
    const [showPollCreator, setShowPollCreator] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [endingPresentation, setEndingPresentation] = useState(false);
    const [showPollResults, setShowPollResults] = useState(false);
    const [passwordInput, setPasswordInput] = useState('');
    const [passwordEnabled, setPasswordEnabled] = useState(hasPassword);
    const [savingPassword, setSavingPassword] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [passwordSaved, setPasswordSaved] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [isEditingPassword, setIsEditingPassword] = useState(false);
    const [showViewerList, setShowViewerList] = useState(false);

    const shareUrl = channelCode && safeLocation.origin ? `${safeLocation.origin}/view?channel=${channelCode}` : '';
    const viewerCount = participants.filter((participant) => !participant.isHost).length;
    const locationStatusByViewer = new Map(participantLocations.map((location) => [location.odUserId, location]));
    const locationSharingCount = participantLocations.filter((location) => location.status === 'sharing' && location.visible).length;
    const locationDeniedCount = participantLocations.filter((location) => location.status === 'denied').length;
    const locationErrorCount = participantLocations.filter((location) => location.status === 'error' || location.status === 'unavailable').length;
    const locationPendingCount = Math.max(
        0,
        viewerCount - participants
            .filter((participant) => !participant.isHost)
            .filter((participant) => locationStatusByViewer.has(participant.odUserId))
            .length
    );

    useEffect(() => {
        if (isOpen && channelCode) {
            setQrDataUrl(createQrCodeDataUrl(shareUrl));
        } else {
            setQrDataUrl(null);
        }
    }, [isOpen, channelCode, shareUrl]);

    useEffect(() => {
        if (generatedPassword) {
            setPasswordInput(generatedPassword);
        }
    }, [generatedPassword]);

    useEffect(() => {
        if (!isEditingPassword && !savingPassword) {
            setPasswordEnabled(hasPassword);
            if (!hasPassword) {
                setPasswordInput('');
            }
        }
    }, [hasPassword, isEditingPassword, savingPassword]);

    useEffect(() => {
        if (!isOpen || showPollCreator || showPollResults) return undefined;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose, showPollCreator, showPollResults]);

    const handleCopyUrl = useCallback(() => {
        if (!shareUrl) return;

        void safeClipboard.writeText(shareUrl).then((didCopy) => {
            if (!didCopy) return;
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        });
    }, [shareUrl]);

    const handleCopyPassword = useCallback(() => {
        const trimmedPassword = passwordInput.trim();
        if (!trimmedPassword) return;

        void safeClipboard.writeText(trimmedPassword).then((didCopy) => {
            if (!didCopy) return;
            setPasswordCopied(true);
            window.setTimeout(() => setPasswordCopied(false), 2000);
        });
    }, [passwordInput]);

    const handleOpenInNewTab = useCallback(() => {
        if (!shareUrl) return;
        safeWindow.open(shareUrl);
    }, [shareUrl]);

    const handleEndPresentation = useCallback(async () => {
        if (safeConfirm('Are you sure you want to permanently end this presentation?\n\nThe channel will be closed and no one will be able to rejoin.')) {
            setEndingPresentation(true);
            try {
                await onEndPresentation();
                onClose();
            } catch (error) {
                console.error('Failed to end presentation:', error);
            } finally {
                setEndingPresentation(false);
            }
        }
    }, [onEndPresentation, onClose]);

    const handleRefreshChannel = useCallback(async () => {
        if (!onRefreshChannel) return;
        if (!safeConfirm('Generate a new channel code? Current viewers will be disconnected.')) return;

        setRefreshing(true);
        try {
            await onRefreshChannel();
        } finally {
            setRefreshing(false);
        }
    }, [onRefreshChannel]);

    const handleSavePassword = async () => {
        setPasswordError(null);
        setSavingPassword(true);
        let success: boolean;

        if (passwordEnabled) {
            const trimmedPassword = passwordInput.trim();
            if (!trimmedPassword) {
                setSavingPassword(false);
                return;
            }

            if (trimmedPassword.length < 4) {
                setPasswordError('Password must be at least 4 characters');
                setSavingPassword(false);
                return;
            }

            success = await onSetPassword(trimmedPassword);
            if (!success) {
                setPasswordError('Failed to save password. Please try again.');
            }
        } else {
            success = await onSetPassword(null);
        }

        setSavingPassword(false);
        if (success) {
            setPasswordSaved(true);
            window.setTimeout(() => setPasswordSaved(false), 2000);
        }
    };

    const updateViewSettings = useCallback((key: ViewToggleKey, value: boolean) => {
        onUpdateSettings({
            ...presenterSettings,
            viewSettings: {
                ...presenterSettings.viewSettings,
                [key]: value,
            },
        });
    }, [onUpdateSettings, presenterSettings]);

    const updateAudienceAdvisorVisibility = useCallback((value: AudienceAdvisorVisibility) => {
        onUpdateSettings({
            ...presenterSettings,
            viewSettings: {
                ...presenterSettings.viewSettings,
                showIHLAdvisor: value !== 'HIDDEN',
                audienceAIAdvisorMode: value === 'HIDDEN' ? presenterSettings.viewSettings.audienceAIAdvisorMode : value,
            },
        });
    }, [onUpdateSettings, presenterSettings]);

    const updatePointerSettings = useCallback((updates: Partial<PointerSettings>) => {
        onUpdateSettings({
            ...presenterSettings,
            pointerSettings: {
                ...presenterSettings.pointerSettings,
                ...updates,
            },
        });
    }, [onUpdateSettings, presenterSettings]);

    const updateAnnotationSettings = useCallback((updates: Partial<AnnotationSettings>) => {
        onUpdateSettings({
            ...presenterSettings,
            annotationSettings: {
                ...presenterSettings.annotationSettings,
                ...updates,
            },
        });
    }, [onUpdateSettings, presenterSettings]);

    const updateCursorSettings = useCallback((updates: Partial<CursorSettings>) => {
        onUpdateSettings({
            ...presenterSettings,
            cursorSettings: {
                ...presenterSettings.cursorSettings,
                ...updates,
            },
        });
    }, [onUpdateSettings, presenterSettings]);

    const updateLocationSettings = useCallback((updates: Partial<LocationSettings>) => {
        onUpdateSettings({
            ...presenterSettings,
            locationSettings: {
                ...presenterSettings.locationSettings,
                ...updates,
            },
        });
    }, [onUpdateSettings, presenterSettings]);

    const toggleLocationDisplay = useCallback(() => {
        const nextEnabled = !presenterSettings.locationSettings.enabled;
        const nextRequestId = presenterSettings.locationSettings.requestId ?? `location-${Date.now()}`;
        updateLocationSettings({
            enabled: nextEnabled,
            requestActive: nextEnabled,
            requestId: nextEnabled ? nextRequestId : null,
        });
    }, [presenterSettings.locationSettings, updateLocationSettings]);

    const toggleLocationRequest = useCallback(() => {
        updateLocationSettings({
            enabled: true,
            requestActive: true,
            requestId: `location-${Date.now()}`,
        });
    }, [updateLocationSettings]);

    // One switch for viewers' marks. Two settings decide about them, and AI
    // assistants can change either.
    const viewersCanMark = presenterSettings.annotationSettings.enabled
        && presenterSettings.viewerPermissions.canAddAnnotations;
    const toggleViewerMarks = useCallback(() => {
        onUpdateSettings({
            ...presenterSettings,
            annotationSettings: { ...presenterSettings.annotationSettings, enabled: true },
            viewerPermissions: { ...presenterSettings.viewerPermissions, canAddAnnotations: !viewersCanMark },
        });
    }, [onUpdateSettings, presenterSettings, viewersCanMark]);

    const updateViewerPermissions = useCallback((updates: Partial<ViewerPermissions>) => {
        onUpdateSettings({
            ...presenterSettings,
            viewerPermissions: {
                ...presenterSettings.viewerPermissions,
                ...updates,
            },
        });
    }, [onUpdateSettings, presenterSettings]);

    if (!isOpen) return null;

    const passwordStatusTone = passwordEnabled || hasPassword ? 'success' : 'default';
    const sessionStatusTone = mode === 'live' ? 'live' : channelCode ? 'success' : 'warning';
    const sessionStatusLabel = mode === 'live'
        ? 'Live now'
        : channelCode
            ? 'Ready to start'
            : 'Generate a channel code';

    return (
        <>
            <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6">
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={modalTitleId}
                    aria-describedby={modalDescriptionId}
                    className="flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#1a1a1c] shadow-2xl sm:h-[min(92dvh,48rem)] sm:rounded-2xl"
                >
                    <div className="shrink-0 border-b border-white/10 p-3 sm:p-4">
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                                <h2 id={modalTitleId} className="text-lg font-bold text-white sm:text-xl">
                                    {mode === 'live' ? 'Presenting' : 'Presentation Settings'}
                                </h2>
                                <p id={modalDescriptionId} className="mt-1 text-sm text-gray-400">
                                    Configure the live session, viewer access, teams, polls, and audience tools.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                className="text-gray-400 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                aria-label="Close presenter settings"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                            <StatusPill tone={sessionStatusTone}>{sessionStatusLabel}</StatusPill>
                            <StatusPill tone={viewerCount > 0 ? 'success' : 'default'}>
                                <Users className="w-3.5 h-3.5" />
                                <span>{viewerCount} viewer{viewerCount === 1 ? '' : 's'}</span>
                            </StatusPill>
                            <StatusPill tone={passwordStatusTone}>
                                <Lock className="w-3.5 h-3.5" />
                                <span>{passwordEnabled || hasPassword ? 'Password On' : 'Password Off'}</span>
                            </StatusPill>
                            {channelCode ? (
                                <StatusPill>
                                    <span className="font-mono">{channelCode.toUpperCase()}</span>
                                </StatusPill>
                            ) : null}
                        </div>

                        {mode === 'live' ? (
                            <div className="mt-3">
                                <button
                                    type="button"
                                    onClick={() => setShowViewerList((previous) => !previous)}
                                    className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 rounded-lg"
                                    aria-expanded={showViewerList}
                                    aria-controls="presenter-live-viewers"
                                >
                                    <span>{viewerCount} viewer{viewerCount !== 1 ? 's' : ''} connected</span>
                                    {viewerCount > 0 ? (
                                        showViewerList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />
                                    ) : null}
                                </button>
                                {showViewerList && viewerCount > 0 ? (
                                    <div id="presenter-live-viewers" className="mt-3 pt-3 border-t border-white/10">
                                        <ViewerList
                                            participants={participants}
                                            teams={presenterSettings.teamSettings.teams}
                                            teamsEnabled={presenterSettings.teamSettings.enabled}
                                            onAssignTeam={onAssignTeam}
                                        />
                                    </div>
                                ) : null}
                            </div>
                        ) : viewerCount > 0 ? (
                            <p className="mt-3 text-sm text-yellow-400">
                                {viewerCount} viewer{viewerCount !== 1 ? 's are' : ' is'} waiting for you to start.
                            </p>
                        ) : (
                            <p className="mt-3 text-sm text-gray-500">
                                Share the session link or QR code to invite viewers.
                            </p>
                        )}
                    </div>

                    <div
                        className="scrollbar-none flex min-h-12 shrink-0 items-stretch overflow-x-auto border-b border-white/10 px-2"
                        role="tablist"
                        aria-label="Presenter settings tabs"
                    >
                        {TAB_DEFINITIONS.map((tab) => {
                            const Icon = tab.icon;
                            const isSelected = activeTab === tab.id;

                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isSelected}
                                    aria-controls={`presenter-tabpanel-${tab.id}`}
                                    id={`presenter-tab-${tab.id}`}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex h-12 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-xs font-medium transition-colors ${
                                        isSelected
                                            ? 'text-blue-400 border-blue-400'
                                            : 'text-gray-400 border-transparent hover:text-white'
                                    }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                        {activeTab === 'share' ? (
                            <div
                                id="presenter-tabpanel-share"
                                role="tabpanel"
                                aria-labelledby="presenter-tab-share"
                                className="space-y-4"
                            >
                                {channelCode ? (
                                    <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)]">
                                        <SettingSection title="Scan or share" description="Viewers can join with the QR code or the link below.">
                                            <div className="bg-white rounded-xl p-3 flex items-center justify-center">
                                                {qrDataUrl ? (
                                                    /* eslint-disable-next-line @next/next/no-img-element */
                                                    <img src={qrDataUrl} alt="QR code for audience view" className="h-36 w-36 sm:h-40 sm:w-40" />
                                                ) : (
                                                    <div className="h-36 w-36 rounded-lg bg-gray-100 flex items-center justify-center sm:h-40 sm:w-40">
                                                        <QrCode className="w-16 h-16 text-gray-400" />
                                                    </div>
                                                )}
                                            </div>
                                        </SettingSection>

                                        <div className="space-y-4">
                                            <SettingSection title="Session link" description="The sharing actions are unchanged, but the session details are grouped into one block.">
                                                <div className="rounded-xl border border-white/5 bg-black/10 px-4 py-3">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                                        Channel Code
                                                    </span>
                                                    <div className="mt-1 flex items-center justify-between gap-2">
                                                        <div className="text-lg sm:text-xl md:text-2xl font-mono font-bold text-white tracking-wide sm:tracking-widest break-all">
                                                            {channelCode.toUpperCase()}
                                                        </div>
                                                        {onRefreshChannel ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleRefreshChannel()}
                                                                disabled={refreshing}
                                                                className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 disabled:opacity-50 disabled:cursor-not-allowed"
                                                                title="Generate new channel code"
                                                                aria-label="Generate new channel code"
                                                            >
                                                                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                                                            </button>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                                                        Share Link
                                                    </label>
                                                    <div className="flex flex-col gap-2 sm:flex-row">
                                                        <input
                                                            type="text"
                                                            value={shareUrl}
                                                            readOnly
                                                            className="flex-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono"
                                                            aria-label="Audience share link"
                                                        />
                                                        <div className="flex gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={handleCopyUrl}
                                                                className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg flex items-center gap-1.5 text-sm font-medium transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                                            >
                                                                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                                                {copied ? 'Copied!' : 'Copy'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={handleOpenInNewTab}
                                                                className="px-3 py-2 bg-white/5 hover:bg-white/10 text-gray-200 rounded-lg flex items-center gap-1.5 text-sm font-medium transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                                            >
                                                                <ExternalLink className="w-4 h-4" />
                                                                Preview
                                                            </button>
                                                        </div>
                                                    </div>
                                                    {mode === 'configuring' ? (
                                                        <p className="text-xs text-gray-500 mt-2">
                                                            Viewers will wait until you click Start Presentation.
                                                        </p>
                                                    ) : null}
                                                </div>
                                            </SettingSection>

                                            <SettingSection title="Access control" description="The password workflow is unchanged. This just makes its state easier to scan.">
                                                <ToggleRow
                                                    checked={passwordEnabled}
                                                    disabled={savingPassword}
                                                    icon={Lock}
                                                    label="Password Protection"
                                                    description="Require viewers to enter a password before joining."
                                                    onToggle={() => {
                                                        if (savingPassword) return;
                                                        setPasswordEnabled((previous) => !previous);
                                                        setPasswordSaved(false);
                                                        setPasswordError(null);
                                                    }}
                                                />

                                                {passwordEnabled ? (
                                                    <div className="space-y-3">
                                                        <div className="relative">
                                                            <input
                                                                type={showPassword ? 'text' : 'password'}
                                                                value={passwordInput}
                                                                onFocus={() => setIsEditingPassword(true)}
                                                                onBlur={() => setIsEditingPassword(false)}
                                                                onChange={(event) => {
                                                                    setPasswordInput(event.target.value);
                                                                    setPasswordSaved(false);
                                                                    setPasswordCopied(false);
                                                                    if (passwordError) setPasswordError(null);
                                                                }}
                                                                placeholder="Enter password"
                                                                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 pr-11 text-sm text-white focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/20"
                                                                aria-label="Presentation password"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => setShowPassword((previous) => !previous)}
                                                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 rounded"
                                                                title={showPassword ? 'Hide password' : 'Show password'}
                                                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                                            >
                                                                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                            </button>
                                                        </div>

                                                        <div className="flex flex-wrap gap-2">
                                                            {onGeneratePassword ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const newPassword = onGeneratePassword();
                                                                        setPasswordInput(newPassword);
                                                                        setPasswordSaved(false);
                                                                        setPasswordCopied(false);
                                                                        setPasswordError(null);
                                                                    }}
                                                                    className="px-3 py-2 bg-gray-600 hover:bg-gray-500 text-white rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                                                    title="Generate secure password"
                                                                >
                                                                    <RefreshCw className="w-4 h-4" />
                                                                </button>
                                                            ) : null}
                                                            <button
                                                                type="button"
                                                                onClick={handleCopyPassword}
                                                                disabled={!passwordInput.trim()}
                                                                className="px-3 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                                            >
                                                                {passwordCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                                                {passwordCopied ? 'Copied!' : 'Copy Password'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleSavePassword()}
                                                                disabled={savingPassword}
                                                                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-300/70 ${
                                                                    passwordSaved
                                                                        ? 'bg-green-600 text-white'
                                                                        : 'bg-green-600 hover:bg-green-500 disabled:bg-green-600/50 text-white'
                                                                }`}
                                                            >
                                                                {savingPassword ? (
                                                                    <>
                                                                        <Loader className="w-4 h-4 animate-spin" />
                                                                        Saving...
                                                                    </>
                                                                ) : passwordSaved ? (
                                                                    <>
                                                                        <Check className="w-4 h-4" />
                                                                        Saved
                                                                    </>
                                                                ) : (
                                                                    'Save Password'
                                                                )}
                                                            </button>
                                                        </div>

                                                        {passwordSaved ? <p className="text-xs text-green-400">Password saved successfully.</p> : null}
                                                        {passwordError ? <p className="text-xs text-red-400">{passwordError}</p> : null}
                                                    </div>
                                                ) : (
                                                    <p className="text-xs text-gray-500">
                                                        Anyone with the link or code can join the audience view.
                                                    </p>
                                                )}
                                            </SettingSection>
                                        </div>
                                    </div>
                                ) : (
                                    <SettingSection title="Create or recover a session" description="These are the same channel actions, grouped into a single setup card.">
                                        <div className="text-center py-4">
                                            <div className="bg-white/5 rounded-xl p-6 mb-4">
                                                <QrCode className="w-16 h-16 text-gray-500 mx-auto" />
                                            </div>

                                            {isReconnecting ? (
                                                <div className="space-y-2">
                                                    <Loader className="w-5 h-5 text-blue-500 animate-spin mx-auto" />
                                                    <p className="text-gray-400 text-sm">Reconnecting to previous session...</p>
                                                </div>
                                            ) : (onGenerateCode || (persistedChannelCode && onReconnect)) ? (
                                                <div className="space-y-4">
                                                    <p className="text-gray-400 text-sm">
                                                        {persistedChannelCode
                                                            ? 'You have a previous session. Reconnect or generate a new code.'
                                                            : 'Generate a channel code to share with your audience.'}
                                                    </p>

                                                    {persistedChannelCode ? (
                                                        <div className="rounded-xl border border-white/5 bg-black/10 px-4 py-3 text-left">
                                                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                                                Previous Channel
                                                            </p>
                                                            <p className="mt-1 font-mono text-base text-white break-all">
                                                                {persistedChannelCode.toUpperCase()}
                                                            </p>
                                                        </div>
                                                    ) : null}

                                                    {persistedChannelCode && onReconnect ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => void onReconnect(persistedChannelCode)}
                                                            disabled={isStarting}
                                                            className="w-full px-6 py-3 bg-green-600 hover:bg-green-500 disabled:bg-green-600/50 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2 justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-green-300/70"
                                                        >
                                                            {isStarting ? <Loader className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                                            {isStarting ? 'Reconnecting...' : 'Reconnect to Previous Session'}
                                                        </button>
                                                    ) : null}

                                                    {onGenerateCode ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => void onGenerateCode()}
                                                            disabled={isStarting}
                                                            className={`w-full px-6 py-3 ${
                                                                persistedChannelCode ? 'bg-gray-600 hover:bg-gray-500' : 'bg-blue-600 hover:bg-blue-500'
                                                            } disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2 justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70`}
                                                        >
                                                            {isStarting ? <Loader className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                                                            {isStarting ? 'Generating...' : (persistedChannelCode ? 'Generate New Code' : 'Generate Code')}
                                                        </button>
                                                    ) : null}
                                                </div>
                                            ) : (
                                                <div className="space-y-2">
                                                    <p className="text-gray-400 text-sm">No channel code available.</p>
                                                    <p className="text-gray-500 text-xs">Please close and try again.</p>
                                                </div>
                                            )}
                                        </div>
                                    </SettingSection>
                                )}
                            </div>
                        ) : null}

                        {activeTab === 'view' ? (
                            <div
                                id="presenter-tabpanel-view"
                                role="tabpanel"
                                aria-labelledby="presenter-tab-view"
                                className="space-y-4"
                            >
                                <SettingSection title="Viewer interface" description="Control what the audience can see during the session.">
                                    <SegmentedControl
                                        label="Audience advisor"
                                        options={AUDIENCE_ADVISOR_OPTIONS}
                                        value={presenterSettings.viewSettings.showIHLAdvisor
                                            ? presenterSettings.viewSettings.audienceAIAdvisorMode
                                            : 'HIDDEN'}
                                        onChange={updateAudienceAdvisorVisibility}
                                    />

                                    {VIEW_TOGGLES.map((toggle) => (
                                        <ToggleRow
                                            key={toggle.key}
                                            checked={presenterSettings.viewSettings[toggle.key]}
                                            label={toggle.label}
                                            description={toggle.description}
                                            onToggle={() => updateViewSettings(toggle.key, !presenterSettings.viewSettings[toggle.key])}
                                        />
                                    ))}
                                </SettingSection>

                                <SettingSection title="Viewer permissions" description="Allow viewers to add content to the map.">
                                    {VIEWER_PERMISSION_TOGGLES.map((toggle) => (
                                        <ToggleRow
                                            key={toggle.key}
                                            checked={presenterSettings.viewerPermissions[toggle.key]}
                                            label={toggle.label}
                                            onToggle={() => updateViewerPermissions({ [toggle.key]: !presenterSettings.viewerPermissions[toggle.key] })}
                                        />
                                    ))}
                                </SettingSection>
                            </div>
                        ) : null}

                        {activeTab === 'pointer' ? (
                            <div
                                id="presenter-tabpanel-pointer"
                                role="tabpanel"
                                aria-labelledby="presenter-tab-pointer"
                                className="space-y-4"
                            >
                                <SettingSection title="Live presence" description="Control participant cursors and opt-in device locations.">
                                    <ToggleRow
                                        checked={presenterSettings.cursorSettings.showCursors}
                                        icon={Users}
                                        label="Show participant cursors"
                                        onToggle={() => updateCursorSettings({ showCursors: !presenterSettings.cursorSettings.showCursors })}
                                    />

                                    {presenterSettings.cursorSettings.showCursors ? (
                                        <>
                                            <SegmentedControl
                                                label="Cursor visibility"
                                                options={LIVE_PRESENCE_VISIBILITY_OPTIONS}
                                                value={presenterSettings.cursorSettings.cursorVisibility}
                                                onChange={(value) => updateCursorSettings({ cursorVisibility: value })}
                                            />
                                            <ToggleRow
                                                checked={presenterSettings.cursorSettings.showCursorNames}
                                                label="Show cursor names"
                                                onToggle={() => updateCursorSettings({ showCursorNames: !presenterSettings.cursorSettings.showCursorNames })}
                                            />
                                            <SegmentedControl
                                                label="Cursor display limit"
                                                options={PRESENCE_RENDER_LIMIT_OPTIONS}
                                                value={presenterSettings.cursorSettings.maxVisibleCursors}
                                                onChange={(value) => updateCursorSettings({ maxVisibleCursors: value })}
                                            />
                                        </>
                                    ) : null}

                                    <div className="h-px bg-white/10" />

                                    <ToggleRow
                                        checked={presenterSettings.locationSettings.enabled}
                                        icon={MapPin}
                                        label="Show audience locations on map"
                                        description="Render shared viewer locations. Turn this off to remove the location layer during large sessions."
                                        onToggle={toggleLocationDisplay}
                                    />

                                    <div className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-black/10 px-3 py-2.5">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <MapPin className="w-4 h-4 flex-shrink-0 text-gray-400" />
                                                <span className="text-sm text-gray-200">Request audience locations</span>
                                            </div>
                                            <p className="mt-1 text-xs text-gray-500">Sends the location prompt to viewers who are not sharing yet.</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={toggleLocationRequest}
                                            aria-label="Request audience locations"
                                            className="mt-0.5 shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                        >
                                            {presenterSettings.locationSettings.requestActive ? 'Request again' : 'Request'}
                                        </button>
                                    </div>

                                    {presenterSettings.locationSettings.enabled ? (
                                        <>
                                            <SegmentedControl
                                                label="Location visibility"
                                                options={LIVE_PRESENCE_VISIBILITY_OPTIONS}
                                                value={presenterSettings.locationSettings.locationVisibility}
                                                onChange={(value) => updateLocationSettings({ locationVisibility: value })}
                                            />
                                            <ToggleRow
                                                checked={presenterSettings.locationSettings.showLocationNames}
                                                label="Show location names"
                                                onToggle={() => updateLocationSettings({ showLocationNames: !presenterSettings.locationSettings.showLocationNames })}
                                            />
                                            <ToggleRow
                                                checked={presenterSettings.locationSettings.showAccuracyRadius}
                                                label="Show accuracy radius"
                                                onToggle={() => updateLocationSettings({ showAccuracyRadius: !presenterSettings.locationSettings.showAccuracyRadius })}
                                            />
                                            <SegmentedControl
                                                label="Location display limit"
                                                options={PRESENCE_RENDER_LIMIT_OPTIONS}
                                                value={presenterSettings.locationSettings.maxVisibleLocations}
                                                onChange={(value) => updateLocationSettings({ maxVisibleLocations: value })}
                                            />
                                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                                <StatusPill tone="success">{locationSharingCount} sharing</StatusPill>
                                                <StatusPill tone="warning">{locationDeniedCount} denied</StatusPill>
                                                <StatusPill tone="warning">{locationErrorCount} unavailable</StatusPill>
                                                <StatusPill>{locationPendingCount} not responding</StatusPill>
                                            </div>
                                            {locationSharingCount > presenterSettings.locationSettings.maxVisibleLocations ? (
                                                <p className="text-xs text-gray-500">
                                                    Showing the most recent {presenterSettings.locationSettings.maxVisibleLocations} shared locations to keep the map responsive.
                                                </p>
                                            ) : null}
                                        </>
                                    ) : null}
                                </SettingSection>

                                <SettingSection title="Mouse pointer" description="The same presenter pointer controls with clearer grouping.">
                                    <ToggleRow
                                        checked={presenterSettings.pointerSettings.enabled}
                                        icon={MousePointer2}
                                        label="Enable Mouse Pointer"
                                        onToggle={() => updatePointerSettings({ enabled: !presenterSettings.pointerSettings.enabled })}
                                    />

                                    {presenterSettings.pointerSettings.enabled ? (
                                        <>
                                            <SegmentedControl
                                                label="Style"
                                                options={POINTER_STYLE_OPTIONS}
                                                value={presenterSettings.pointerSettings.style}
                                                onChange={(value) => updatePointerSettings({ style: value })}
                                            />

                                            <div>
                                                <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                                                    Color
                                                </label>
                                                <div className="flex flex-wrap gap-2">
                                                    {POINTER_COLORS.map((color) => (
                                                        <button
                                                            key={color}
                                                            type="button"
                                                            onClick={() => updatePointerSettings({ color })}
                                                            className={`w-8 h-8 rounded-full border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 ${
                                                                presenterSettings.pointerSettings.color === color
                                                                    ? 'border-white scale-110'
                                                                    : color === '#000000'
                                                                        ? 'border-gray-500 hover:border-white/50'
                                                                        : 'border-transparent hover:border-white/50'
                                                            }`}
                                                            style={{ backgroundColor: color }}
                                                            aria-label={`Set pointer color to ${color}`}
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                        </>
                                    ) : null}
                                </SettingSection>
                            </div>
                        ) : null}

                        {activeTab === 'annotations' ? (
                            <div
                                id="presenter-tabpanel-annotations"
                                role="tabpanel"
                                aria-labelledby="presenter-tab-annotations"
                                className="space-y-4"
                            >
                                <SettingSection title="Viewer marks and questions" description="Let viewers mark places on the map and ask about them.">
                                    <ToggleRow
                                        checked={viewersCanMark}
                                        icon={MessageSquare}
                                        label="Enable Viewer Annotations"
                                        onToggle={toggleViewerMarks}
                                    />

                                    {viewersCanMark ? (
                                        <>
                                            <ToggleRow
                                                checked={presenterSettings.annotationSettings.requireName}
                                                label="Require name before marking"
                                                onToggle={() => updateAnnotationSettings({ requireName: !presenterSettings.annotationSettings.requireName })}
                                            />
                                            <ToggleRow
                                                checked={presenterSettings.annotationSettings.showNotifications}
                                                label="Show notifications"
                                                onToggle={() => updateAnnotationSettings({ showNotifications: !presenterSettings.annotationSettings.showNotifications })}
                                            />
                                            <SegmentedControl
                                                label="Who can answer questions?"
                                                options={ANSWER_PERMISSION_OPTIONS}
                                                value={presenterSettings.annotationSettings.answerPermission}
                                                onChange={(value) => updateAnnotationSettings({ answerPermission: value })}
                                            />
                                            <SegmentedControl
                                                label="Visibility"
                                                options={ANNOTATION_VISIBILITY_OPTIONS}
                                                value={presenterSettings.annotationSettings.defaultVisibility}
                                                onChange={(value) => updateAnnotationSettings({ defaultVisibility: value })}
                                            />
                                            <div>
                                                <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2 block">
                                                    Max per viewer
                                                </label>
                                                <input
                                                    type="number"
                                                    value={presenterSettings.annotationSettings.maxPerViewer}
                                                    onChange={(event) => updateAnnotationSettings({ maxPerViewer: Math.max(1, parseInt(event.target.value, 10) || 3) })}
                                                    min={1}
                                                    max={10}
                                                    className="w-24 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/20"
                                                />
                                            </div>
                                        </>
                                    ) : null}
                                </SettingSection>

                                {annotationCount > 0 && onClearAllAnnotations ? (
                                    <SettingSection title="Annotation cleanup" description="Clear all marks without changing any annotation features.">
                                        <button
                                            type="button"
                                            onClick={onClearAllAnnotations}
                                            className="w-full py-2.5 px-4 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300/70"
                                        >
                                            Clear All Marks ({annotationCount})
                                        </button>
                                    </SettingSection>
                                ) : null}
                            </div>
                        ) : null}

                        {activeTab === 'teams' ? (
                            <div
                                id="presenter-tabpanel-teams"
                                role="tabpanel"
                                aria-labelledby="presenter-tab-teams"
                                className="space-y-4"
                            >
                                <SettingSection title="Audience teams" description="Team setup and assignment behavior are unchanged.">
                                    <TeamManager
                                        settings={presenterSettings.teamSettings}
                                        onUpdateSettings={(teamSettings) => onUpdateSettings({
                                            ...presenterSettings,
                                            teamSettings,
                                        })}
                                        participants={participants}
                                        onAssignTeam={onAssignTeam}
                                    />
                                </SettingSection>
                            </div>
                        ) : null}

                        {activeTab === 'polls' ? (
                            <div
                                id="presenter-tabpanel-polls"
                                role="tabpanel"
                                aria-labelledby="presenter-tab-polls"
                                className="space-y-4"
                            >
                                <SettingSection title="Polls and quizzes" description="Poll creation and management are unchanged, with the same results flow.">
                                    <PollManager
                                        polls={presenterSettings.polls}
                                        activePollId={presenterSettings.activePollId}
                                        pollVotes={pollVotes}
                                        teamsEnabled={presenterSettings.teamSettings.enabled}
                                        onAddPoll={onAddPoll || onCreatePoll}
                                        onUpdatePoll={onUpdatePoll || noopPollHandler}
                                        onDeletePoll={onDeletePoll || noopPollHandler}
                                        onActivatePoll={onActivatePoll || noopPollHandler}
                                        onViewResults={() => setShowPollResults(true)}
                                    />
                                </SettingSection>
                            </div>
                        ) : null}
                    </div>

                    <div className="flex shrink-0 flex-col-reverse items-stretch gap-3 border-t border-white/10 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                        {mode === 'live' ? (
                            <>
                                <button
                                    type="button"
                                    onClick={handleOpenInNewTab}
                                    className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-sm text-gray-400 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 sm:justify-start"
                                >
                                    <ExternalLink className="w-4 h-4" />
                                    Preview
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleEndPresentation()}
                                    disabled={endingPresentation}
                                    className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-red-500/20 px-4 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/30 hover:text-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300/70 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {endingPresentation ? <Loader className="w-4 h-4 animate-spin" /> : <StopCircle className="w-4 h-4" />}
                                    {endingPresentation ? 'Ending...' : 'End Presentation'}
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="min-h-10 rounded-lg text-sm text-gray-400 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                                >
                                    Cancel
                                </button>
                                {channelCode ? (
                                    <button
                                        type="button"
                                        onClick={() => void handleEndPresentation()}
                                        disabled={endingPresentation}
                                        className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-red-500/20 px-4 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/30 hover:text-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300/70 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {endingPresentation ? <Loader className="w-4 h-4 animate-spin" /> : <StopCircle className="w-4 h-4" />}
                                        {endingPresentation ? 'Ending...' : 'End Session'}
                                    </button>
                                ) : null}
                                <button
                                    type="button"
                                    onClick={onStartPresentation}
                                    disabled={isStarting || !channelCode || isReconnecting || endingPresentation}
                                    className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 disabled:cursor-not-allowed disabled:bg-blue-600/50"
                                    title={!channelCode ? 'Generate a channel code first' : undefined}
                                >
                                    {isStarting ? (
                                        <>
                                            <Loader className="w-4 h-4 animate-spin" />
                                            Starting...
                                        </>
                                    ) : (
                                        <>
                                            <MonitorPlay className="w-4 h-4" />
                                            Start Presentation
                                        </>
                                    )}
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <PollCreator
                isOpen={showPollCreator}
                onClose={() => setShowPollCreator(false)}
                onCreatePoll={onCreatePoll}
                teamsEnabled={presenterSettings.teamSettings.enabled}
            />

            <PollResultsModal
                isOpen={showPollResults}
                onClose={() => setShowPollResults(false)}
                polls={presenterSettings.polls}
                pollVotes={pollVotes}
                teams={presenterSettings.teamSettings.teams}
            />
        </>
    );
};

export default PresenterShareModal;
