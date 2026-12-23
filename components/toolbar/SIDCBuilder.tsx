/**
 * SIDC Builder Component
 *
 * Standards-first builder for MIL-STD-2525 / NATO APP-6 symbols.
 * Uses raw SIDC editing plus structural SIDC fields instead of an app-owned preset catalog.
 */

import React, { useState, useEffect, useMemo, useCallback, useRef, useId } from 'react';
import {
    buildSIDC,
    parseSIDC,
    isValidSidc,
    AFFILIATION,
    BATTLE_DIMENSION,
    STATUS,
    AffiliationCode,
    BattleDimensionCode,
    StatusCode,
} from '../../services/milsymbol';
import type { MilSymbolStyleOptions, SymbolStandard } from '../../types';
import { getDefaultSidc, hasCompleteSidc, isLegacySidc, normalizeSidc } from '../../utils/symbology';
import SIDCPreviewCard from './SIDCPreviewCard';

interface SIDCBuilderProps {
    initialSidc?: string;
    onSidcChange: (sidc: string) => void;
    previewSize?: number;
    standard?: SymbolStandard;
    previewOptions?: MilSymbolStyleOptions;
    onValidityChange?: (isValid: boolean) => void;
    showPreviewCard?: boolean;
    showManualSidc?: boolean;
    showAdvancedFields?: boolean;
}

const DEFAULT_SIDC = getDefaultSidc();

const AFFILIATION_OPTIONS = [
    { value: AFFILIATION.FRIEND, label: 'Friend' },
    { value: AFFILIATION.HOSTILE, label: 'Hostile' },
    { value: AFFILIATION.NEUTRAL, label: 'Neutral' },
    { value: AFFILIATION.UNKNOWN, label: 'Unknown' },
    { value: AFFILIATION.PENDING, label: 'Pending' },
    { value: AFFILIATION.ASSUMED_FRIEND, label: 'Assumed Friend' },
    { value: AFFILIATION.SUSPECT, label: 'Suspect' },
];

const BATTLE_DIMENSION_OPTIONS = [
    { value: BATTLE_DIMENSION.GROUND, label: 'Ground' },
    { value: BATTLE_DIMENSION.AIR, label: 'Air' },
    { value: BATTLE_DIMENSION.SEA_SURFACE, label: 'Sea Surface' },
    { value: BATTLE_DIMENSION.SEA_SUBSURFACE, label: 'Sea Subsurface' },
    { value: BATTLE_DIMENSION.SPACE, label: 'Space' },
    { value: BATTLE_DIMENSION.SOF, label: 'Special Operations' },
    { value: BATTLE_DIMENSION.OTHER, label: 'Other' },
];

const STATUS_OPTIONS = [
    { value: STATUS.PRESENT, label: 'Present' },
    { value: STATUS.ANTICIPATED, label: 'Anticipated' },
    { value: STATUS.PRESENT_FULLY_CAPABLE, label: 'Fully Capable' },
    { value: STATUS.PRESENT_DAMAGED, label: 'Damaged' },
    { value: STATUS.PRESENT_DESTROYED, label: 'Destroyed' },
];

const DEFAULT_FUNCTION_ID = '------';

const normalizeManualInput = (value: string): string => {
    const compact = value.toUpperCase().replace(/\s+/g, '');
    const numericCandidate = compact.replace(/[-_]/g, '');
    return /^\d+$/.test(numericCandidate) && !/[A-Z]/.test(compact)
        ? numericCandidate
        : compact.replace(/[^A-Z0-9-]/g, '');
};
const hasCompleteManualSidc = (value: string): boolean => hasCompleteSidc(normalizeManualInput(value));
const normalizeSegment = (value: string, maxLength: number): string =>
    value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, maxLength);

const isAffiliationCode = (value: string): value is AffiliationCode =>
    AFFILIATION_OPTIONS.some(option => option.value === value);

const isBattleDimensionCode = (value: string): value is BattleDimensionCode =>
    BATTLE_DIMENSION_OPTIONS.some(option => option.value === value);

const isStatusCode = (value: string): value is StatusCode =>
    STATUS_OPTIONS.some(option => option.value === value);

const SIDCBuilder: React.FC<SIDCBuilderProps> = ({
    initialSidc = DEFAULT_SIDC,
    onSidcChange,
    previewSize = 60,
    standard = 'MIL-STD-2525',
    previewOptions,
    onValidityChange,
    showPreviewCard = true,
    showManualSidc = true,
    showAdvancedFields = true,
}) => {
    const manualSidcInputId = useId();
    const affiliationSelectId = useId();
    const battleDimensionSelectId = useId();
    const statusSelectId = useId();
    const functionIdInputId = useId();
    const sizeModifierInputId = useId();
    const countryCodeInputId = useId();
    const orderOfBattleInputId = useId();
    const normalizedInitialSidc = useMemo(
        () => normalizeSidc(initialSidc) || DEFAULT_SIDC,
        [initialSidc],
    );

    const [affiliation, setAffiliation] = useState<AffiliationCode>(AFFILIATION.FRIEND);
    const [battleDimension, setBattleDimension] = useState<BattleDimensionCode>(BATTLE_DIMENSION.GROUND);
    const [status, setStatus] = useState<StatusCode>(STATUS.PRESENT);
    const [functionId, setFunctionId] = useState<string>(DEFAULT_FUNCTION_ID);
    const [sizeModifier, setSizeModifier] = useState<string>('');
    const [countryCode, setCountryCode] = useState<string>('');
    const [orderOfBattle, setOrderOfBattle] = useState<string>('');
    const [manualSidcInput, setManualSidcInput] = useState<string>(normalizedInitialSidc);
    const [manualResolvedSidc, setManualResolvedSidc] = useState<string | undefined>(normalizedInitialSidc);
    const [isEditingManualSidc, setIsEditingManualSidc] = useState(false);
    const lastAppliedInitialSidcRef = useRef<string | undefined>(undefined);

    const applySidcToControls = useCallback((nextSidc: string) => {
        if (!isLegacySidc(nextSidc)) {
            return;
        }

        const parsed = parseSIDC(nextSidc);

        setAffiliation(isAffiliationCode(parsed.affiliation) ? parsed.affiliation : AFFILIATION.FRIEND);
        setBattleDimension(isBattleDimensionCode(parsed.battleDimension) ? parsed.battleDimension : BATTLE_DIMENSION.GROUND);
        setStatus(isStatusCode(parsed.status) ? parsed.status : STATUS.PRESENT);
        setFunctionId(normalizeSegment(parsed.functionId || DEFAULT_FUNCTION_ID, 6) || DEFAULT_FUNCTION_ID);
        setSizeModifier(normalizeSegment(parsed.sizeModifier || '', 2));
        setCountryCode(normalizeSegment(parsed.countryCode || '', 2));
        setOrderOfBattle(normalizeSegment(parsed.orderOfBattle || '', 1));
    }, []);

    const builtSidc = useMemo(() => (
        normalizeSidc(buildSIDC(
            affiliation,
            battleDimension,
            status,
            normalizeSegment(functionId, 6),
            {
                sizeModifier: normalizeSegment(sizeModifier, 2),
                countryCode: normalizeSegment(countryCode, 2),
                orderOfBattle: normalizeSegment(orderOfBattle, 1),
            },
        )) || DEFAULT_SIDC
    ), [affiliation, battleDimension, countryCode, functionId, orderOfBattle, sizeModifier, status]);

    const sidc = manualResolvedSidc || builtSidc;

    useEffect(() => {
        if (lastAppliedInitialSidcRef.current === normalizedInitialSidc) {
            return;
        }

        lastAppliedInitialSidcRef.current = normalizedInitialSidc;
        setManualResolvedSidc(normalizedInitialSidc);
        setManualSidcInput(normalizedInitialSidc);
        applySidcToControls(normalizedInitialSidc);
    }, [applySidcToControls, normalizedInitialSidc]);

    useEffect(() => {
        onSidcChange(sidc);
    }, [sidc, onSidcChange]);

    useEffect(() => {
        if (!isEditingManualSidc) {
            setManualSidcInput(sidc);
        }
    }, [isEditingManualSidc, sidc]);

    const isResolvedSidcValid = useMemo(() => (
        isValidSidc(sidc, {
            ...previewOptions,
            standard: standard === 'APP-6' ? 'APP6' : '2525',
        })
    ), [previewOptions, sidc, standard]);

    useEffect(() => {
        onValidityChange?.(isResolvedSidcValid);
    }, [isResolvedSidcValid, onValidityChange]);

    const applyManualSidc = useCallback(() => {
        const normalized = normalizeSidc(normalizeManualInput(manualSidcInput));
        if (!normalized) {
            setManualSidcInput(sidc);
            return;
        }

        setManualResolvedSidc(normalized);
        setManualSidcInput(normalized);
        applySidcToControls(normalized);
    }, [applySidcToControls, manualSidcInput, sidc]);

    const handleStructuredFieldChange = useCallback((setter: (value: string) => void, nextValue: string) => {
        setManualResolvedSidc(undefined);
        setter(nextValue);
    }, []);

    return (
        <div className="space-y-3">
            {showPreviewCard ? (
                <SIDCPreviewCard
                    sidc={sidc}
                    standard={standard}
                    previewOptions={previewOptions}
                    previewSize={previewSize}
                    layout="vertical"
                    showInvalidHint={!isResolvedSidcValid}
                    className="p-4"
                />
            ) : null}

            {showManualSidc ? (
                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-[11px] text-sky-200/90">
                    Enter a SIDC directly when you need exact milsymbol control.
                </div>
            ) : null}

            {showManualSidc ? (
                <div className="rounded-lg border border-white/[0.08] bg-black/20 p-2.5">
                    <label htmlFor={manualSidcInputId} className="mb-1.5 block text-[9px] font-semibold uppercase tracking-wider text-gray-500">Manual SIDC</label>
                    <input
                        id={manualSidcInputId}
                        type="text"
                        value={manualSidcInput}
                        onFocus={() => setIsEditingManualSidc(true)}
                        onChange={(event) => {
                            const nextInput = normalizeManualInput(event.target.value);
                            setManualSidcInput(nextInput);

                            if (!hasCompleteManualSidc(nextInput)) {
                                return;
                            }

                            const normalized = normalizeSidc(nextInput);
                            if (!normalized) {
                                return;
                            }

                            setManualResolvedSidc(normalized);
                            applySidcToControls(normalized);
                        }}
                        onBlur={() => {
                            setIsEditingManualSidc(false);
                            applyManualSidc();
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                                event.preventDefault();
                                applyManualSidc();
                            }
                        }}
                        className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono text-xs tracking-wider text-sky-300 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                        spellCheck={false}
                    />
                </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
                <div>
                    <label htmlFor={affiliationSelectId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Affiliation</label>
                    <select
                        id={affiliationSelectId}
                        value={affiliation}
                        onChange={(event) => {
                            setManualResolvedSidc(undefined);
                            setAffiliation(event.target.value as AffiliationCode);
                        }}
                        className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-gray-300 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                    >
                        {AFFILIATION_OPTIONS.map(option => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor={battleDimensionSelectId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Battle Dimension</label>
                    <select
                        id={battleDimensionSelectId}
                        value={battleDimension}
                        onChange={(event) => {
                            setManualResolvedSidc(undefined);
                            setBattleDimension(event.target.value as BattleDimensionCode);
                        }}
                        className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-gray-300 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                    >
                        {BATTLE_DIMENSION_OPTIONS.map(option => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor={statusSelectId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Status</label>
                    <select
                        id={statusSelectId}
                        value={status}
                        onChange={(event) => {
                            setManualResolvedSidc(undefined);
                            setStatus(event.target.value as StatusCode);
                        }}
                        className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-gray-300 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                    >
                        {STATUS_OPTIONS.map(option => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {showAdvancedFields ? (
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-white/[0.08] bg-black/20 p-3">
                        <label htmlFor={functionIdInputId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Function ID</label>
                        <input
                            id={functionIdInputId}
                            type="text"
                            value={functionId}
                            maxLength={6}
                            onChange={(event) => handleStructuredFieldChange(setFunctionId, normalizeSegment(event.target.value, 6))}
                            placeholder="UCI---"
                            className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono text-xs tracking-wider text-white transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                            spellCheck={false}
                        />
                        <p className="mt-2 text-[11px] text-gray-500">Six-character function segment from the standard SIDC.</p>
                    </div>

                    <div className="rounded-lg border border-white/[0.08] bg-black/20 p-3">
                        <label htmlFor={sizeModifierInputId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Modifier</label>
                        <input
                            id={sizeModifierInputId}
                            type="text"
                            value={sizeModifier}
                            maxLength={2}
                            onChange={(event) => handleStructuredFieldChange(setSizeModifier, normalizeSegment(event.target.value, 2))}
                            placeholder="--"
                            className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono text-xs tracking-wider text-white transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                            spellCheck={false}
                        />
                        <p className="mt-2 text-[11px] text-gray-500">Optional size or mobility modifier segment.</p>
                    </div>

                    <div className="rounded-lg border border-white/[0.08] bg-black/20 p-3">
                        <label htmlFor={countryCodeInputId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Country Code</label>
                        <input
                            id={countryCodeInputId}
                            type="text"
                            value={countryCode}
                            maxLength={2}
                            onChange={(event) => handleStructuredFieldChange(setCountryCode, normalizeSegment(event.target.value, 2))}
                            placeholder="--"
                            className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono text-xs tracking-wider text-white transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                            spellCheck={false}
                        />
                        <p className="mt-2 text-[11px] text-gray-500">Optional two-character country segment.</p>
                    </div>

                    <div className="rounded-lg border border-white/[0.08] bg-black/20 p-3">
                        <label htmlFor={orderOfBattleInputId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Order of Battle</label>
                        <input
                            id={orderOfBattleInputId}
                            type="text"
                            value={orderOfBattle}
                            maxLength={1}
                            onChange={(event) => handleStructuredFieldChange(setOrderOfBattle, normalizeSegment(event.target.value, 1))}
                            placeholder="-"
                            className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono text-xs tracking-wider text-white transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                            spellCheck={false}
                        />
                        <p className="mt-2 text-[11px] text-gray-500">Optional single-character order of battle segment.</p>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default SIDCBuilder;
