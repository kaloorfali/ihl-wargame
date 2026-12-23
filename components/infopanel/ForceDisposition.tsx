/**
 * ForceDisposition Component
 *
 * Displays a compact inline breakdown of unit counts by faction.
 * Example: "3 BLUEFOR | 5 OPFOR | 2 CIVILIAN"
 */

import React, { useMemo } from 'react';
import { Users } from 'lucide-react';
import type { MapUnit, FactionDefinition, ColorMode, MapTheme, UiTheme } from '../../types';
import { getFactionColor } from '../../utils/mapUtils';

interface ForceDispositionProps {
    units: MapUnit[];
    factions: FactionDefinition[];
    colorMode: ColorMode;
    mapTheme: MapTheme;
    uiTheme: UiTheme;
}

const ForceDisposition: React.FC<ForceDispositionProps> = ({
    units,
    factions,
    colorMode,
    mapTheme,
    uiTheme,
}) => {
    // Calculate counts per faction
    const factionCounts = useMemo(() => {
        const counts = new Map<string, number>();
        factions.forEach(f => counts.set(f.id, 0));

        units.forEach(unit => {
            const current = counts.get(unit.faction) ?? 0;
            counts.set(unit.faction, current + 1);
        });

        return counts;
    }, [units, factions]);

    // Theme-aware text colors
    const textMain = uiTheme === 'LIGHT' ? 'text-slate-800' : 'text-white';
    const textMuted = uiTheme === 'LIGHT' ? 'text-slate-400' : 'text-gray-500';
    const bgCard = uiTheme === 'LIGHT' ? 'bg-white/80' : 'bg-[#232326]';
    const borderColor = uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/10';

    // Total unit count
    const totalUnits = units.length;

    return (
        <div className={`rounded-xl p-4 border ${bgCard} ${borderColor}`}>
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
                <h3 className={`text-xs font-bold uppercase tracking-wider ${textMuted}`}>
                    Force Disposition
                </h3>
                <span className={`text-xs font-mono ${textMuted}`}>
                    {totalUnits} total
                </span>
            </div>

            {/* Compact inline display */}
            <div className="flex flex-wrap items-center gap-2">
                {factions.map((faction, index) => {
                    const count = factionCounts.get(faction.id) ?? 0;
                    const color = getFactionColor(faction.id, factions, colorMode, mapTheme);
                    const isZero = count === 0;

                    return (
                        <React.Fragment key={faction.id}>
                            {/* Separator */}
                            {index > 0 && (
                                <span className={`text-sm ${textMuted}`}>|</span>
                            )}

                            {/* Faction count badge */}
                            <div
                                className={`flex items-center gap-1.5 transition-opacity ${isZero ? 'opacity-50' : ''}`}
                            >
                                <span
                                    className="inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-bold text-white shadow-sm"
                                    style={{ backgroundColor: color }}
                                >
                                    {count}
                                </span>
                                <span
                                    className={`text-xs font-semibold ${isZero ? textMuted : textMain}`}
                                    style={isZero ? undefined : { color }}
                                >
                                    {faction.label}
                                </span>
                            </div>
                        </React.Fragment>
                    );
                })}
            </div>

            {/* Empty state */}
            {totalUnits === 0 && (
                <div className={`flex items-center gap-2 mt-2 ${textMuted}`}>
                    <Users className="w-4 h-4" />
                    <p className="text-xs">No units placed on the map</p>
                </div>
            )}
        </div>
    );
};

export default ForceDisposition;
