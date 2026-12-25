import { MutableRefObject, useCallback, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';

interface ToastInput {
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
}

interface UsePresenterModeControllerOptions {
    userId?: string;
    isLivePresentation: boolean;
    presenterChannelCode: string | null;
    presenterConnected: boolean;
    createChannel: () => Promise<string>;
    reconnectToChannel: (code: string) => Promise<boolean>;
    loadPersistedChannelCode: (userId: string) => string | null;
    setPresenterEnabled: (enabled: boolean) => void;
    setIsPresenterModalOpen: (isOpen: boolean) => void;
    setPresentationMode: (mode: 'configuring' | 'live' | null) => void;
    presentationModeRef: MutableRefObject<'configuring' | 'live' | null>;
    broadcastFullPresenterState: () => void;
    addToast: (input: ToastInput) => void;
}

export function usePresenterModeController({
    userId,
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
        if (!userId) {
            addToast({
                message: isSupabaseConfigured
                    ? 'Sign in to present. Your viewers do not need an account.'
                    : 'Presenter mode is off: this installation has no database. See docs/self-hosting.md.',
                type: 'info',
            });
            return;
        }
        setPresenterEnabled(true);
        setPresentationMode(isLivePresentation ? 'live' : 'configuring');
        setIsPresenterModalOpen(true);
    }, [addToast, isLivePresentation, setPresenterEnabled, setPresentationMode, setIsPresenterModalOpen, userId]);

    const getPersistedChannelCode = useCallback((): string | null => {
        if (!userId) return null;
        return loadPersistedChannelCode(userId);
    }, [userId, loadPersistedChannelCode]);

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
        if (!userId) {
            addToast({ message: 'Please log in to generate a channel code.', type: 'error' });
            return;
        }

        setIsStartingPresentation(true);
        try {
            await createChannel();
            addToast({ message: 'Channel code generated', type: 'success' });
        } catch (err) {
            console.error('Failed to generate channel code:', err);
            addToast({ message: 'Failed to generate channel code. Please make sure you are logged in.', type: 'error' });
        } finally {
            setIsStartingPresentation(false);
        }
    }, [createChannel, userId, addToast]);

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
        getPersistedChannelCode,
        handleReconnectToChannel,
        handleGenerateChannelCode,
        handleStartPresentationFromModal,
    };
}
