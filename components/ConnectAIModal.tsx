import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Plug, X } from 'lucide-react';
import { UiTheme } from '../types';

interface ConnectAIModalProps {
    isOpen: boolean;
    onClose: () => void;
    uiTheme: UiTheme;
}

/** How to let an AI assistant work with scenarios. The server runs on the user's own computer, with files. */
const ConnectAIModal: React.FC<ConnectAIModalProps> = ({ isOpen, onClose, uiTheme }) => {
    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const isLight = uiTheme === 'LIGHT';
    const headerBg = isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-[#2a2a2e]';
    const codeClass = `mt-1 block break-all rounded-md border px-3 py-2 font-mono text-xs ${isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-black/40 border-white/10 text-gray-100'}`;

    // Outside the panel that opens it, which lies below the menu bar.
    return createPortal(
        <div
            className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:px-4 sm:py-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-ai-title"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className={`flex max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border shadow-2xl sm:max-h-[90vh] ${isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#1c1c1e] border-white/10 text-white'}`}>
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

                <div className={`flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm leading-relaxed custom-scrollbar sm:px-5 ${isLight ? 'text-slate-700' : 'text-gray-200'}`}>
                    <p>
                        Your AI assistant can build, change and check scenarios for you. It uses an MCP server that
                        runs on your own computer and keeps each scenario as a file in a folder. No account or key
                        is needed.
                    </p>
                    <ol className="list-decimal space-y-3 pl-5">
                        <li>
                            Download IHL Wargame, and build the server in its folder:
                            <code className={codeClass}>npm install && npm run mcp:build</code>
                        </li>
                        <li>
                            Add it to your assistant, for example Claude Code:
                            <code className={codeClass}>
                                claude mcp add ihl-wargame -- node /full/path/to/apps/mcp-server/dist/local.js
                            </code>
                        </li>
                        <li>Ask for a scenario, and open the file here with Menu, Import Scenario.</li>
                    </ol>
                    <p>
                        To let the assistant go on with a scenario from here, export it to the same folder. The README
                        in <span className="font-mono text-xs">apps/mcp-server</span> covers other assistants.
                    </p>
                </div>

                <div className={`flex justify-end border-t px-4 py-3 sm:px-5 ${headerBg}`}>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full rounded-md bg-blue-600 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-blue-500 min-[420px]:w-auto"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ConnectAIModal;
