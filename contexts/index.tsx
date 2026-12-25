'use client';

// Context Providers
export { useScenarioContext } from './ScenarioContext';
export { useToolContext } from './ToolContext';
export { useDisplaySettingsContext } from './DisplaySettingsContext';
export { useUIContext } from './UIContext';
export { useToast } from './ToastContext';

// Combined Provider for convenience
import React, { ReactNode } from 'react';
import { ScenarioProvider } from './ScenarioContext';
import { ToolProvider } from './ToolContext';
import { DisplaySettingsProvider } from './DisplaySettingsContext';
import { UIProvider } from './UIContext';
import { ToastProvider } from './ToastContext';
import ServiceWorkerProvider from '../components/ServiceWorkerProvider';

interface AppProvidersProps {
    children: ReactNode;
}

/** Everything the sandbox and the audience view need. */
export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => {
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
