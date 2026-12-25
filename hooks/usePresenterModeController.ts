import { MutableRefObject, useCallback, useState } from 'react';

interface ToastInput {
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
}

interface UsePresenterModeControllerOptions {
    isLivePresentation: boolean;
    presenterChannelCode: string | null;
    presenterConnected: boolean;
    createChannel: () => Promise<string>;
    reconnectToChannel: (code: string) => Promise<boolean>;
    loadPersistedChannelCode: () => string | null;
    setPresenterEnabled: (enabled: boolean) => void;
    setIsPresenterModalOpen: (isOpen: boolean) => void;
    setPresentationMode: (mode: 'configuring' | 'live' | null) => void;
    presentationModeRef: MutableRefObject<'configuring' | 'live' | null>;
    broadcastFullPresenterState: () => void;
    addToast: (input: ToastInput) => void;
}

export function usePresenterModeController({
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
}: UsePresenterModeControllerOptions) {
    const [isStartingPresentation, setIsStartingPresentation] = useState(false);

    const handleStartPresentation = useCallback(() => {
        setPresenterEnabled(true);
        setPresentationMode(isLivePresentation ? 'live' : 'configuring');
        setIsPresenterModalOpen(true);
    }, [isLivePresentation, setPresenterEnabled, setPresentationMode, setIsPresenterModalOpen]);

    const handleReconnectToChannel = useCallback(async (code: string) => {
        setIsStartingPresentation(true);
        try {
            const success = await reconnectToChannel(code);
            if (success) {
                addToast({ message: 'Reconnected to previous session', type: 'success' });
            } else {
                addToast({ message: 'Could not reconnect. The session may have ended.', type: 'error' });
            }
        } catch (err) {
            console.error('Failed to reconnect to channel:', err);
            addToast({ message: 'Failed to reconnect. Try generating a new code.', type: 'error' });
        } finally {
            setIsStartingPresentation(false);
        }
    }, [reconnectToChannel, addToast]);

    const handleGenerateChannelCode = useCallback(async () => {
        setIsStartingPresentation(true);
        try {
            await createChannel();
            addToast({ message: 'Channel code generated', type: 'success' });
        } catch (err) {
            console.error('Failed to generate channel code:', err);
            addToast({ message: err instanceof Error ? err.message : 'Failed to generate channel code.', type: 'error' });
        } finally {
            setIsStartingPresentation(false);
        }
    }, [createChannel, addToast]);

    const handleStartPresentationFromModal = useCallback(async () => {
        setPresenterEnabled(true);
        if (!presenterChannelCode) {
            addToast({ message: 'Please generate a channel code first.', type: 'error' });
            return;
        }
        if (!presenterConnected) {
            addToast({ message: 'Still connecting to the channel. Please try again in a moment.', type: 'error' });
            return;
        }

        setPresentationMode('live');
        presentationModeRef.current = 'live';
        broadcastFullPresenterState();
    }, [
        presenterChannelCode,
        presenterConnected,
        setPresenterEnabled,
        addToast,
        setPresentationMode,
        presentationModeRef,
        broadcastFullPresenterState,
    ]);

    return {
        isStartingPresentation,
        handleStartPresentation,
        getPersistedChannelCode: loadPersistedChannelCode,
        handleReconnectToChannel,
        handleGenerateChannelCode,
        handleStartPresentationFromModal,
    };
}
