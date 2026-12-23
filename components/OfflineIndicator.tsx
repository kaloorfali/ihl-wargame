import React from 'react';
import { WifiOff, RefreshCw, Clock } from 'lucide-react';

interface OfflineIndicatorProps {
    isOffline: boolean;
    lastSyncTime?: number;
    onRetry: () => void;
    isRetrying?: boolean;
}

const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
    isOffline,
    lastSyncTime,
    onRetry,
    isRetrying = false,
}) => {
    if (!isOffline) return null;

    const formatTimeSince = (timestamp: number): string => {
        const seconds = Math.floor((Date.now() - timestamp) / 1000);
        if (seconds < 60) return `${seconds}s ago`;
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        return `${hours}h ago`;
    };

    return (
        <div className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-[2000] pointer-events-auto">
            <div className="bg-[#1a1a1c]/95 border border-yellow-500/50 rounded-2xl p-6 shadow-2xl backdrop-blur-sm max-w-sm">
                {/* Icon */}
                <div className="flex justify-center mb-4">
                    <div className="relative">
                        <div className="w-16 h-16 rounded-full bg-yellow-500/20 flex items-center justify-center">
                            <WifiOff className="w-8 h-8 text-yellow-500" />
                        </div>
                        {/* Pulsing ring */}
                        <div className="absolute inset-0 rounded-full border-2 border-yellow-500/50 animate-ping" />
                    </div>
                </div>

                {/* Text */}
                <h3 className="text-lg font-bold text-white text-center mb-1">
                    Connection Lost
                </h3>
                <p className="text-sm text-gray-400 text-center mb-4">
                    Showing last received state
                </p>

                {/* Last sync info */}
                {lastSyncTime && (
                    <div className="flex items-center justify-center gap-2 text-xs text-gray-500 mb-4">
                        <Clock className="w-3 h-3" />
                        <span>Last synced: {formatTimeSince(lastSyncTime)}</span>
                    </div>
                )}

                {/* Reconnecting indicator or retry button */}
                {isRetrying ? (
                    <div className="flex items-center justify-center gap-2 text-sm text-yellow-400">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Reconnecting...</span>
                    </div>
                ) : (
                    <button
                        onClick={onRetry}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-yellow-500 hover:bg-yellow-400 text-black font-medium rounded-lg transition-colors"
                    >
                        <RefreshCw className="w-4 h-4" />
                        Retry Now
                    </button>
                )}

                {/* Helper text */}
                <p className="text-[10px] text-gray-500 text-center mt-3">
                    You can still pan and zoom the map
                </p>
            </div>
        </div>
    );
};

export default OfflineIndicator;
