import React, { useState, useEffect } from 'react';
import { X, User, Users, Crown, Check, Copy, Share2, QrCode } from 'lucide-react';
import { safeClipboard, safeLocation } from '../utils/browserGuards';
import { createQrCodeDataUrl } from '../utils/localQrCode';

interface Participant {
    odUserId: string;
    displayName: string;
    isHost: boolean;
    teamId?: string;
    teamColor?: string;
}

interface ViewerProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    viewerName: string;
    onNameChange: (newName: string) => void;
    participants: Participant[];
    channelCode: string;
}

const ViewerProfileModal: React.FC<ViewerProfileModalProps> = ({
    isOpen,
    onClose,
    viewerName,
    onNameChange,
    participants,
    channelCode,
}) => {
    const [editedName, setEditedName] = useState(viewerName);
    const [hasChanges, setHasChanges] = useState(false);
    const [copied, setCopied] = useState(false);
    const [showLargeQR, setShowLargeQR] = useState(false);

    const shareUrl = safeLocation.origin
        ? `${safeLocation.origin}/view?channel=${channelCode}`
        : '';
    const qrDataUrl = shareUrl ? createQrCodeDataUrl(shareUrl) : null;

    const handleCopyUrl = () => {
        void safeClipboard.writeText(shareUrl).then((didCopy) => {
            if (!didCopy) return;
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    // Sync editedName when viewerName changes externally
    useEffect(() => {
        setEditedName(viewerName);
        setHasChanges(false);
    }, [viewerName]);

    const handleNameInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value;
        setEditedName(newValue);
        setHasChanges(newValue !== viewerName);
    };

    const handleSave = () => {
        if (editedName.trim() && editedName !== viewerName) {
            onNameChange(editedName.trim());
            setHasChanges(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && hasChanges) {
            handleSave();
        }
    };

    if (!isOpen) return null;

    // Sort participants: host first, then current user, then others alphabetically
    const sortedParticipants = [...participants].sort((a, b) => {
        if (a.isHost && !b.isHost) return -1;
        if (!a.isHost && b.isHost) return 1;
        const aIsMe = a.displayName === viewerName;
        const bIsMe = b.displayName === viewerName;
        if (aIsMe && !bIsMe) return -1;
        if (!aIsMe && bIsMe) return 1;
        return a.displayName.localeCompare(b.displayName);
    });

    return (
        <div className="fixed inset-0 z-[2000] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6">
            <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1a1c] shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh]">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                    <div className="flex items-center gap-2">
                        <User className="w-5 h-5 text-gray-400" />
                        <h2 className="text-base font-semibold text-white">Your Profile</h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Name Section */}
                <div className="p-4 border-b border-white/10">
                    <label className="block text-xs font-medium text-gray-400 mb-2">
                        Display Name
                    </label>
                    <div className="flex flex-col gap-2 min-[420px]:flex-row">
                        <input
                            type="text"
                            value={editedName}
                            onChange={handleNameInputChange}
                            onKeyDown={handleKeyDown}
                            maxLength={20}
                            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-gray-500 transition-colors focus:border-white/20 focus:outline-none"
                            placeholder="Enter your name..."
                        />
                        <button
                            onClick={handleSave}
                            disabled={!hasChanges || !editedName.trim()}
                            className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors min-[420px]:w-auto ${
                                hasChanges && editedName.trim()
                                    ? 'bg-blue-600 hover:bg-blue-500 text-white'
                                    : 'bg-white/5 text-gray-500 cursor-not-allowed'
                            }`}
                        >
                            <Check className="w-4 h-4" />
                            Save
                        </button>
                    </div>
                </div>

                {/* Share Section */}
                <div className="p-4 border-b border-white/10">
                    <div className="flex items-center gap-2 mb-3">
                        <Share2 className="w-4 h-4 text-gray-400" />
                        <span className="text-xs font-medium text-gray-400">
                            Invite Others
                        </span>
                    </div>

                    {showLargeQR ? (
                        /* Large QR Code View */
                        <div className="flex flex-col items-center gap-3">
                            <div
                                className="bg-white rounded-xl p-4 cursor-pointer hover:opacity-90 transition-opacity"
                                onClick={() => setShowLargeQR(false)}
                                title="Click to minimize"
                            >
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
                            <p className="text-[10px] text-gray-500">Click to minimize</p>
                        </div>
                    ) : (
                        /* Compact View */
                        <div className="flex flex-col gap-3 min-[360px]:flex-row">
                            {/* QR Code */}
                            <div
                                className="bg-white rounded-lg p-2 flex-shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                                onClick={() => setShowLargeQR(true)}
                                title="Click to enlarge"
                            >
                                {qrDataUrl ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                        src={qrDataUrl}
                                        alt="QR Code"
                                        className="w-20 h-20"
                                    />
                                ) : (
                                    <div className="w-20 h-20 bg-gray-100 rounded flex items-center justify-center">
                                        <QrCode className="w-8 h-8 text-gray-400" />
                                    </div>
                                )}
                            </div>

                            {/* Link and Copy */}
                            <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
                                <input
                                    type="text"
                                    value={shareUrl}
                                    readOnly
                                    className="w-full px-2 py-1.5 text-[10px] bg-white/5 border border-white/10 rounded text-gray-400 font-mono truncate"
                                />
                                <button
                                    onClick={handleCopyUrl}
                                    className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-medium rounded-lg transition-colors"
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    {copied ? 'Copied!' : 'Copy Link'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Participants Section */}
                <div className="p-4">
                    <div className="flex items-center gap-2 mb-3">
                        <Users className="w-4 h-4 text-gray-400" />
                        <span className="text-xs font-medium text-gray-400">
                            Connected Users ({participants.length})
                        </span>
                    </div>

                    <div className="space-y-1 max-h-48 overflow-y-auto">
                        {sortedParticipants.length === 0 ? (
                            <p className="text-xs text-gray-500 text-center py-4">
                                No other users connected
                            </p>
                        ) : (
                            sortedParticipants.map((participant) => {
                                const isMe = participant.displayName === viewerName;
                                const teamColor = participant.teamColor || '#6b7280';

                                return (
                                    <div
                                        key={participant.odUserId}
                                        className={`flex items-center gap-2 px-3 py-2 rounded-lg ${
                                            isMe ? 'bg-white/10' : 'bg-white/5'
                                        }`}
                                    >
                                        {/* Team color dot */}
                                        <div
                                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                            style={{ backgroundColor: teamColor }}
                                        />

                                        {/* Name */}
                                        <span className="flex-1 text-sm text-gray-200 truncate">
                                            {participant.displayName}
                                        </span>

                                        {/* Badges */}
                                        {participant.isHost && (
                                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/20 text-amber-400">
                                                <Crown className="w-3 h-3" />
                                                PRESENTER
                                            </span>
                                        )}
                                        {isMe && !participant.isHost && (
                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/20 text-blue-400">
                                                YOU
                                            </span>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ViewerProfileModal;
