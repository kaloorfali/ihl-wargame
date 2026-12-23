import React from 'react';
import { MapPin } from 'lucide-react';
import type { LocationRequestState, LocationSharingStatus } from '../types';

interface AudienceLocationPromptProps {
    request: LocationRequestState | null;
    status: LocationSharingStatus;
    requestActive: boolean;
    onDecline: () => void;
    onShare: () => void;
    onStop: () => void;
}

const AudienceLocationPrompt: React.FC<AudienceLocationPromptProps> = ({
    request,
    status,
    requestActive,
    onDecline,
    onShare,
    onStop,
}) => (
    <>
        {request?.active && status !== 'sharing' && (
            <div className="fixed inset-0 z-[2600] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
                <div
                    className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] p-5 text-white shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh]"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="location-share-title"
                >
                    <div className="mb-4 flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/20">
                            <MapPin className="h-5 w-5 text-blue-300" />
                        </div>
                        <div>
                            <h2 id="location-share-title" className="text-base font-semibold">Share Live Location</h2>
                            <p className="text-sm text-gray-400">The presenter is asking viewers to share their device location for this live session.</p>
                        </div>
                    </div>
                    <div className="flex flex-col-reverse gap-2 min-[420px]:flex-row">
                        <button
                            type="button"
                            onClick={onDecline}
                            className="flex-1 rounded-lg bg-white/5 px-4 py-2 text-sm font-medium text-gray-300 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                        >
                            Not now
                        </button>
                        <button
                            type="button"
                            onClick={onShare}
                            className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                        >
                            Share
                        </button>
                    </div>
                </div>
            </div>
        )}

        {status === 'sharing' && requestActive && (
            <div className="fixed bottom-[calc(var(--safe-bottom)+1rem)] left-1/2 z-[1500] flex max-w-[calc(100vw-var(--safe-left)-var(--safe-right)-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-[#1a1a1c]/90 px-3 py-2 text-xs text-white shadow-xl backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-green-400" />
                <span>Sharing location</span>
                <button
                    type="button"
                    onClick={onStop}
                    className="rounded-full bg-white/10 px-2 py-1 text-[11px] text-gray-200 hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                >
                    Stop
                </button>
            </div>
        )}
    </>
);

export default AudienceLocationPrompt;
