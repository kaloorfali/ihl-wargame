/**
 * ServiceWorkerProvider Component
 *
 * Registers the service worker on mount (production only).
 * Also initializes error tracking for production telemetry.
 * This is a client component that should be placed in the app layout.
 */

'use client';

import { useEffect, useState } from 'react';
import { registerServiceWorker, notifyAuthStateChange } from '../utils/serviceWorker';
import { initErrorTracking, setUser as setTrackingUser } from '../utils/errorTracking';
import { useAuth } from '../contexts/AuthContext';

interface ServiceWorkerProviderProps {
    children: React.ReactNode;
}

export const ServiceWorkerProvider: React.FC<ServiceWorkerProviderProps> = ({ children }) => {
    const { user } = useAuth();
    const [updateAvailable, setUpdateAvailable] = useState(false);

    useEffect(() => {
        // Initialize error tracking
        initErrorTracking();

        // Register service worker
        registerServiceWorker({
            onSuccess: () => {
                console.log('App ready for offline use');
            },
            onUpdate: () => {
                setUpdateAvailable(true);
            },
        });
    }, []);

    // Notify service worker and error tracking of auth changes
    useEffect(() => {
        notifyAuthStateChange(!!user);
        setTrackingUser(user);
    }, [user]);

    // The children keep their place in the tree when the banner appears.
    // Moving them would restart the app and lose unsaved work.
    return (
        <>
            {updateAvailable ? (
                <div
                    className="fixed bottom-[calc(var(--safe-bottom)+1rem)] left-[calc(var(--safe-left)+1rem)] right-[calc(var(--safe-right)+1rem)] z-[10001] flex items-center justify-between gap-3 rounded-lg bg-blue-600 px-4 py-3 text-white shadow-lg sm:left-auto sm:max-w-sm"
                    role="alert"
                >
                    <span className="text-sm">A new version is available</span>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-3 py-1 bg-white text-blue-600 rounded text-sm font-medium hover:bg-blue-50 transition-colors"
                    >
                        Refresh
                    </button>
                </div>
            ) : null}
            {children}
        </>
    );
};

export default ServiceWorkerProvider;
