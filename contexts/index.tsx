'use client';

// Context Providers
export { AuthProvider, useAuth } from './AuthContext';
export { useScenarioContext } from './ScenarioContext';
export { useToolContext } from './ToolContext';
export { useDisplaySettingsContext } from './DisplaySettingsContext';
export { useUIContext } from './UIContext';
export { useToast } from './ToastContext';

// Combined Provider for convenience
import React, { ReactNode } from 'react';
import { AuthProvider } from './AuthContext';
import { ScenarioProvider } from './ScenarioContext';
import { ToolProvider } from './ToolContext';
import { DisplaySettingsProvider } from './DisplaySettingsContext';
import { UIProvider } from './UIContext';
import { ToastProvider } from './ToastContext';
import ServiceWorkerProvider from '../components/ServiceWorkerProvider';

interface AppProvidersProps {
    children: ReactNode;
}

/**
 * Non-auth providers used by the sandbox and audience views.
 * Keep this separate so auth-only routes do not mount the full app shell.
 */
export const SandboxProviders: React.FC<AppProvidersProps> = ({ children }) => {
    return (
        <ToastProvider>
            <ServiceWorkerProvider>
                <ScenarioProvider>
                    <ToolProvider>
                        <DisplaySettingsProvider>
                            <UIProvider>
                                {children}
                            </UIProvider>
                        </DisplaySettingsProvider>
                    </ToolProvider>
                </ScenarioProvider>
            </ServiceWorkerProvider>
        </ToastProvider>
    );
};

/**
 * Combined provider that wraps auth plus the rest of the app providers.
 */
export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => {
    return (
        <AuthProvider>
            <SandboxProviders>{children}</SandboxProviders>
        </AuthProvider>
    );
};
