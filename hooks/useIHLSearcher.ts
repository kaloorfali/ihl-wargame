import { useState, useEffect, useRef } from 'react';
import { MapArrow, MapBuildingClassification, MapUnit, IHLSearchResult, DataProviderId } from '../types';
import { runIHLSearch } from '../services/data';

const EMPTY_BUILDING_CLASSIFICATIONS: MapBuildingClassification[] = [];

interface UseIHLSearcherOptions {
    arrows: MapArrow[];
    units: MapUnit[];
    buildingClassifications?: MapBuildingClassification[];
    dataProvider: DataProviderId;
    debounceMs?: number;
    /** Enable/disable search (skip when false) */
    enabled?: boolean;
    /** Called when a fallback to a different provider occurs */
    onProviderFallback?: (requestedProvider: string, actualProvider: string) => void;
}

export const useIHLSearcher = ({
    arrows,
    units,
    buildingClassifications = EMPTY_BUILDING_CLASSIFICATIONS,
    dataProvider,
    debounceMs = 2000,
    enabled = true,
    onProviderFallback,
}: UseIHLSearcherOptions) => {
    const [searchResults, setSearchResults] = useState<IHLSearchResult[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const requestIdRef = useRef(0);
    // Track last notified fallback to avoid duplicate notifications
    const lastFallbackNotified = useRef<string | null>(null);

    // Stable callback reference
    const onProviderFallbackRef = useRef(onProviderFallback);
    onProviderFallbackRef.current = onProviderFallback;

    useEffect(() => {
        // If disabled, clear pending work and reset state
        if (!enabled) {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
            abortControllerRef.current?.abort();
            setIsSearching(false);
            setSearchResults([]);
            return () => {};
        }

        // Clear existing timeout before scheduling a new search
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }
        abortControllerRef.current?.abort();

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const currentRequestId = ++requestIdRef.current;
        const isStaleRequest = () =>
            currentRequestId !== requestIdRef.current ||
            abortControllerRef.current?.signal.aborted;

        // Debounce search
        searchTimeoutRef.current = setTimeout(async () => {
            setIsSearching(true);

            try {
                if (isStaleRequest()) return;

                // Resolve Arrow Positions (Handle attached units)
                const resolvedArrows = arrows.map(a => {
                    if (a.targetUnitId) {
                        const targetUnit = units.find(u => u.id === a.targetUnitId);
                        if (targetUnit) {
                            return { ...a, to: targetUnit.position };
                        }
                    }
                    if (a.targetBuildingId) {
                        const targetBuilding = buildingClassifications.find(building => building.id === a.targetBuildingId);
                        if (targetBuilding) {
                            return { ...a, to: targetBuilding.centroid };
                        }
                    }
                    return a;
                });

                const response = await runIHLSearch(resolvedArrows, dataProvider, {
                    signal: controller.signal,
                }, units);
                if (isStaleRequest()) return;

                setSearchResults(response.results);

                // Notify about provider fallback (only once per provider change)
                if (response.didFallback && onProviderFallbackRef.current) {
                    const fallbackKey = `${dataProvider}->${response.actualProviderId}`;
                    if (lastFallbackNotified.current !== fallbackKey) {
                        lastFallbackNotified.current = fallbackKey;
                        onProviderFallbackRef.current(dataProvider, response.actualProviderId);
                    }
                } else if (!response.didFallback) {
                    // Reset when no fallback
                    lastFallbackNotified.current = null;
                }
            } catch (error) {
                if (isStaleRequest()) return;
                console.error('IHL Search failed:', error);
                setSearchResults([]);
            } finally {
                if (!isStaleRequest()) {
                    setIsSearching(false);
                }
            }
        }, debounceMs);

        return () => {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
            controller.abort();
        };
    }, [arrows, units, buildingClassifications, dataProvider, debounceMs, enabled]);

    return {
        searchResults,
        isSearching,
    };
};
