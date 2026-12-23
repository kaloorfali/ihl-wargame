/**
 * Data Provider Registry
 * Central registration and lookup for data providers
 */

import { DataProvider, DataProviderInfo, DataCapability } from './types';

/**
 * Registry for managing data providers
 */
class DataProviderRegistry {
    private providers = new Map<string, DataProvider>();
    private defaultProviders = new Map<DataCapability, string>();

    /**
     * Register a provider
     */
    register(provider: DataProvider): void {
        this.providers.set(provider.info.id, provider);
    }

    /**
     * Unregister a provider
     */
    unregister(providerId: string): void {
        this.providers.delete(providerId);
        // Remove from defaults if it was a default
        for (const [capability, id] of this.defaultProviders.entries()) {
            if (id === providerId) {
                this.defaultProviders.delete(capability);
            }
        }
    }

    /**
     * Get provider by ID
     */
    get(id: string): DataProvider | undefined {
        return this.providers.get(id);
    }

    /**
     * Get all providers with a specific capability
     */
    getProvidersWithCapability(capability: DataCapability): DataProvider[] {
        return Array.from(this.providers.values()).filter(
            p => p.info.capabilities.includes(capability)
        );
    }

    /**
     * Get the default provider for a capability
     */
    getDefault(capability: DataCapability): DataProvider | undefined {
        const defaultId = this.defaultProviders.get(capability);
        if (defaultId) {
            const provider = this.providers.get(defaultId);
            if (provider && provider.info.capabilities.includes(capability)) {
                return provider;
            }
        }
        // Fallback to first provider with this capability
        const providers = this.getProvidersWithCapability(capability);
        return providers[0];
    }

    /**
     * Set default provider for a capability
     */
    setDefault(capability: DataCapability, providerId: string): void {
        const provider = this.providers.get(providerId);
        if (provider && provider.info.capabilities.includes(capability)) {
            this.defaultProviders.set(capability, providerId);
        }
    }

    /**
     * Get provider with fallback chain
     * First tries the preferred provider, then falls back to any provider with the capability
     */
    getWithFallback(
        capability: DataCapability,
        preferredId?: string
    ): DataProvider | undefined {
        // Try preferred provider first
        if (preferredId) {
            const preferred = this.providers.get(preferredId);
            if (preferred && preferred.info.capabilities.includes(capability)) {
                return preferred;
            }
        }

        // Fall back to default for this capability
        return this.getDefault(capability);
    }

    /**
     * List all registered providers
     */
    listAll(): DataProviderInfo[] {
        return Array.from(this.providers.values()).map(p => p.info);
    }

    /**
     * Check if a provider exists
     */
    has(id: string): boolean {
        return this.providers.has(id);
    }

    /**
     * Clear all providers (useful for testing)
     */
    clear(): void {
        this.providers.clear();
        this.defaultProviders.clear();
    }
}

/** Singleton registry instance */
export const dataProviderRegistry = new DataProviderRegistry();
