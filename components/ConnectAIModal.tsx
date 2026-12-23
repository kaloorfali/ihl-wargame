import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Loader, Plug, X } from 'lucide-react';
import { firstNonEmptyConfigValue, getBrowserPublicRuntimeConfig } from '../lib/publicRuntimeConfig';
import { UiTheme } from '../types';
import { createQrCodeDataUrl } from '../utils/localQrCode';
import { safeClipboard } from '../utils/browserGuards';

const LOCAL_MCP_URL = 'http://localhost:7001/mcp';

/** The address is set at runtime so one build can serve any installation. */
const getMcpUrl = (): string => firstNonEmptyConfigValue(
    getBrowserPublicRuntimeConfig().mcpUrl,
    process.env.NEXT_PUBLIC_MCP_URL,
) ?? LOCAL_MCP_URL;

type ClientId = 'claude' | 'chatgpt';

interface ClientGuide {
    id: ClientId;
    label: string;
    deepLink?: { url: string; label: string };
    steps: string[];
}

const CLIENT_GUIDES: ClientGuide[] = [
    {
        id: 'claude',
        label: 'Claude',
        deepLink: { url: 'https://claude.ai/settings/connectors', label: 'Open Claude connectors' },
        steps: [
            'Open Claude, then Settings, then Connectors, then "Add custom connector".',
            'Paste the server URL above into the connector URL field.',
            'Sign in with your IHL Wargame account when the authorize page opens, then approve access.',
        ],
    },
    {
        id: 'chatgpt',
        label: 'ChatGPT',
        deepLink: { url: 'https://chatgpt.com/#settings/Connectors', label: 'Open ChatGPT connectors' },
        steps: [
            'Open ChatGPT, then Settings, then Connectors, then "Add" (Developer Mode required).',
            'Paste the server URL above and confirm.',
            'Sign in with your IHL Wargame account on the authorize page and approve access.',
        ],
    },
];

type HealthState = 'idle' | 'checking' | 'online' | 'offline';

interface ConnectAIModalProps {
    isOpen: boolean;
    onClose: () => void;
    uiTheme: UiTheme;
}

const ConnectAIModal: React.FC<ConnectAIModalProps> = ({ isOpen, onClose, uiTheme }) => {
    const [activeClient, setActiveClient] = useState<ClientId>('claude');
    const [copied, setCopied] = useState(false);
    const [health, setHealth] = useState<HealthState>('idle');
    const copyTimeoutRef = useRef<number | null>(null);

    const isLight = uiTheme === 'LIGHT';
    const mcpUrl = useMemo(() => getMcpUrl(), []);
    const qrDataUrl = useMemo(() => createQrCodeDataUrl(mcpUrl), [mcpUrl]);
    const activeGuide = useMemo(
        () => CLIENT_GUIDES.find((guide) => guide.id === activeClient) ?? CLIENT_GUIDES[0],
        [activeClient],
    );

    const checkHealth = useCallback(async () => {
        setHealth('checking');
        try {
            const response = await fetch(new URL('/health', mcpUrl), { method: 'GET', cache: 'no-store' });
            setHealth(response.ok ? 'online' : 'offline');
        } catch {
            setHealth('offline');
        }
    }, [mcpUrl]);

    useEffect(() => {
        if (isOpen) {
            void checkHealth();
        } else {
            setHealth('idle');
            setCopied(false);
        }
    }, [isOpen, checkHealth]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        if (isOpen) {
            document.addEventListener('keydown', onKey);
            return () => document.removeEventListener('keydown', onKey);
        }
    }, [isOpen, onClose]);

    useEffect(() => () => {
        if (copyTimeoutRef.current) window.clearTimeout(copyTimeoutRef.current);
    }, []);

    const handleCopy = useCallback(async () => {
        const didCopy = await safeClipboard.writeText(mcpUrl);
        if (!didCopy) {
            setCopied(false);
            return;
        }
        setCopied(true);
        if (copyTimeoutRef.current) window.clearTimeout(copyTimeoutRef.current);
        copyTimeoutRef.current = window.setTimeout(() => setCopied(false), 1800);
    }, [mcpUrl]);

    if (!isOpen) return null;

    const surface = isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#1c1c1e] border-white/10 text-white';
    const subtle = isLight ? 'text-slate-500' : 'text-gray-400';
    const muted = isLight ? 'text-slate-700' : 'text-gray-200';
    const headerBg = isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-[#2a2a2e]';
    const cardBg = isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/30 border-white/10';
    const codeBg = isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-black/40 border-white/10 text-gray-100';
    const tabActive = 'bg-blue-600 text-white';
    const tabInactive = isLight ? 'text-slate-600 hover:bg-slate-200' : 'text-gray-300 hover:bg-white/5';

    const healthLabel: Record<HealthState, string> = {
        idle: 'Not checked',
        checking: 'Checking...',
        online: 'Server is online',
        offline: 'Server unreachable',
    };
    const healthDot: Record<HealthState, string> = {
        idle: 'bg-gray-400',
        checking: 'bg-amber-400 animate-pulse',
        online: 'bg-emerald-500',
        offline: 'bg-red-500',
    };

    return (
        <div
            // pointer-events-auto: the advisor panel that hosts this modal has a
            // pointer-events-none root, which would otherwise swallow every click.
            className="pointer-events-auto fixed inset-0 z-[11000] flex items-stretch justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-ai-title"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border shadow-2xl sm:h-auto sm:max-h-[90vh] ${surface}`}>
                <div className={`flex items-center justify-between px-5 py-3 border-b ${headerBg}`}>
                    <div className="flex items-center gap-2">
                        <Plug className="w-4 h-4 text-blue-500" aria-hidden="true" />
                        <h2 id="connect-ai-title" className="text-sm font-bold uppercase tracking-wider">
                            Connect AI Assistant
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className={`p-1.5 rounded-md transition-colors ${isLight ? 'hover:bg-slate-200 text-slate-500' : 'hover:bg-white/10 text-gray-400'}`}
                    >
                        <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 custom-scrollbar sm:px-5">
                    <p className={`text-sm leading-relaxed ${muted}`}>
                        Let Claude or ChatGPT edit your IHL cloud saves directly — deploy units,
                        draw arrows, classify buildings, and generate full multi-phase scenarios.
                        You stay signed in with your existing IHL Wargame account.
                    </p>

                    <div className={`rounded-lg border p-4 ${cardBg}`}>
                        <div className="flex items-center justify-between mb-2">
                            <span className={`text-[10px] font-bold uppercase tracking-widest ${subtle}`}>Step 1 - Server URL</span>
                            <div className="flex items-center gap-1.5 text-[11px]">
                                <span className={`inline-block w-2 h-2 rounded-full ${healthDot[health]}`} aria-hidden="true" />
                                <span className={subtle}>{healthLabel[health]}</span>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-stretch">
                            <code className={`flex-1 px-3 py-2 rounded-md border font-mono text-xs sm:text-sm break-all ${codeBg}`}>
                                {mcpUrl}
                            </code>
                            <button
                                type="button"
                                onClick={handleCopy}
                                className={`px-3 py-2 rounded-md text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 transition-colors ${
                                    copied ? 'bg-emerald-600 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'
                                }`}
                                aria-label="Copy server URL"
                            >
                                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                                {copied ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                    </div>

                    <div className={`rounded-lg border ${cardBg}`}>
                        <div className="px-4 pt-3">
                            <span className={`text-[10px] font-bold uppercase tracking-widest ${subtle}`}>Step 2 - Paste it into your AI</span>
                        </div>
                        <div className={`flex flex-wrap gap-1 p-2 border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                            {CLIENT_GUIDES.map((guide) => (
                                <button
                                    key={guide.id}
                                    type="button"
                                    onClick={() => setActiveClient(guide.id)}
                                    className={`px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wide transition-colors ${
                                        activeClient === guide.id ? tabActive : tabInactive
                                    }`}
                                    aria-pressed={activeClient === guide.id}
                                >
                                    {guide.label}
                                </button>
                            ))}
                        </div>
                        <div className="px-4 py-3 space-y-2">
                            <ol className={`space-y-2 text-sm ${muted}`}>
                                {activeGuide.steps.map((step, index) => (
                                    <li key={index} className="flex gap-2">
                                        <span className={`shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${isLight ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-gray-200'}`}>
                                            {index + 1}
                                        </span>
                                        <span className="flex-1">{step}</span>
                                    </li>
                                ))}
                            </ol>
                            {activeGuide.deepLink ? (
                                <a
                                    href={activeGuide.deepLink.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide ${isLight ? 'text-blue-600 hover:text-blue-500' : 'text-blue-400 hover:text-blue-300'}`}
                                >
                                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                    {activeGuide.deepLink.label}
                                </a>
                            ) : null}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className={`sm:col-span-2 rounded-lg border p-4 ${cardBg}`}>
                            <span className={`text-[10px] font-bold uppercase tracking-widest ${subtle}`}>Step 3 - What you can do</span>
                            <ul className={`mt-2 list-disc space-y-1 pl-4 text-sm ${muted}`}>
                                <li>Browse, open, and rename your cloud saves</li>
                                <li>Deploy units, draw arrows, define zones, classify buildings</li>
                                <li>Update ROE, notes, and battlefield environment</li>
                                <li>Generate full multi-phase scenarios from a prompt</li>
                            </ul>
                        </div>
                        <div className={`rounded-lg border p-3 flex flex-col items-center justify-center gap-2 ${cardBg}`}>
                            <span className={`text-[10px] font-bold uppercase tracking-widest ${subtle}`}>Mobile</span>
                            {qrDataUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={qrDataUrl}
                                    alt="QR code containing the MCP server URL"
                                    className="h-24 w-24 rounded-md bg-white p-1"
                                />
                            ) : (
                                <div className={`text-[11px] text-center ${subtle}`}>QR unavailable</div>
                            )}
                            <span className={`text-[10px] text-center ${subtle}`}>Scan to copy URL</span>
                        </div>
                    </div>
                </div>

                <div className={`flex flex-col-reverse gap-2 border-t px-4 py-3 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between sm:px-5 ${headerBg}`}>
                    <button
                        type="button"
                        onClick={() => void checkHealth()}
                        disabled={health === 'checking'}
                        className={`flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors min-[420px]:w-auto ${
                            isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-700 disabled:opacity-60' : 'bg-white/10 hover:bg-white/20 text-gray-200 disabled:opacity-60'
                        }`}
                    >
                        {health === 'checking' ? (
                            <Loader className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                            <Plug className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        Test connection
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full rounded-md bg-blue-600 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-blue-500 min-[420px]:w-auto"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConnectAIModal;
