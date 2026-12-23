import React, { useMemo, useState } from 'react';
import { generateSymbolDataUrl, isValidSidc } from '../../services/milsymbol';
import type { SymbolOptions } from '../../services/milsymbol';
import { useCountryFlagsLoaded } from '../../services/milsymbol/countryFlags';
import type { SymbolStandard } from '../../types';

type PreviewLayout = 'adaptive' | 'vertical';

interface SIDCPreviewCardProps {
    sidc: string;
    standard?: SymbolStandard;
    previewOptions?: SymbolOptions;
    previewSize?: number;
    layout?: PreviewLayout;
    className?: string;
    showInvalidHint?: boolean;
}

const resolveStandard = (standard: SymbolStandard | undefined): '2525' | 'APP6' => (
    standard === 'APP-6' ? 'APP6' : '2525'
);

const SIDCPreviewCard: React.FC<SIDCPreviewCardProps> = ({
    sidc,
    standard = 'MIL-STD-2525',
    previewOptions,
    previewSize = 96,
    layout = 'vertical',
    className = '',
    showInvalidHint = false,
}) => {
    const [previewBackground, setPreviewBackground] = useState<'dark' | 'light'>('dark');
    const milsymbolStandard = useMemo(() => resolveStandard(standard), [standard]);

    const isValid = useMemo(() => (
        isValidSidc(sidc, {
            ...previewOptions,
            standard: milsymbolStandard,
        })
    ), [milsymbolStandard, previewOptions, sidc]);

    const countryFlagsLoaded = useCountryFlagsLoaded();
    const previewDataUrl = useMemo(() => {
        if (!isValid) {
            return '';
        }

        try {
            return generateSymbolDataUrl(sidc, {
                size: previewSize,
                standard: milsymbolStandard,
                ...previewOptions,
            });
        } catch {
            return '';
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the image depends on the flag artwork
    }, [countryFlagsLoaded, isValid, milsymbolStandard, previewOptions, previewSize, sidc]);

    const isAdaptive = layout === 'adaptive';
    const previewSurfaceClass = previewBackground === 'light'
        ? 'border-gray-300 bg-white'
        : 'border-white/10 bg-[#050506]';
    const previewSurfaceStyle = {
        width: previewSize + 24,
        height: previewSize + 24,
    };

    return (
        <div
            data-testid="sidc-preview-card"
            className={`rounded-xl border border-white/[0.08] bg-[#18181c] ${className}`.trim()}
        >
            <div className={isAdaptive ? 'flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left lg:flex-col lg:text-center' : 'flex flex-col items-center gap-3 text-center'}>
                <div
                    className={`flex shrink-0 items-center justify-center rounded-lg border transition-colors ${previewSurfaceClass}`}
                    style={previewSurfaceStyle}
                >
                    {previewDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={previewDataUrl}
                            alt="Symbol Preview"
                            style={{ width: previewSize, height: previewSize }}
                            className="object-contain drop-shadow-lg"
                        />
                    ) : (
                        <div
                            className={`flex flex-col items-center justify-center gap-1 text-center ${isAdaptive ? 'md:min-h-[7rem]' : ''}`}
                            style={{ width: previewSize, height: previewSize }}
                        >
                            <span className="text-xs font-medium text-gray-500">Invalid SIDC</span>
                            {showInvalidHint ? (
                                <span className="text-[10px] text-red-400/80">Check affiliation, dimension, or function.</span>
                            ) : null}
                        </div>
                    )}
                </div>

                <div className={`min-w-0 ${isAdaptive ? 'w-full sm:flex-1 lg:flex-none' : 'w-full'}`}>
                    <div className={`flex gap-2 ${isAdaptive ? 'flex-col items-center sm:flex-row sm:items-start sm:justify-between lg:flex-col lg:items-center' : 'flex-col items-center'}`}>
                        <div className={`min-w-0 ${isAdaptive ? 'w-full sm:flex-1 lg:flex-none' : 'w-full'}`}>
                            <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">Resolved SIDC</span>
                            <span className={`mt-1 block break-all font-mono text-xs tracking-[0.18em] ${isValid ? 'text-sky-300' : 'text-red-400'}`}>
                                {sidc}
                            </span>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 sm:justify-end lg:justify-center">
                            <span
                                className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] ${
                                    isValid
                                        ? 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                                        : 'border-red-500/30 bg-red-500/10 text-red-200'
                                }`}
                            >
                                {isValid ? 'Valid' : 'Needs Review'}
                            </span>
                            <div className="flex rounded-full border border-white/10 bg-black/25 p-0.5" aria-label="Preview background">
                                {(['dark', 'light'] as const).map((mode) => (
                                    <button
                                        key={mode}
                                        type="button"
                                        onClick={() => setPreviewBackground(mode)}
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] transition-colors ${
                                            previewBackground === mode
                                                ? 'bg-sky-500/20 text-sky-100'
                                                : 'text-gray-500 hover:text-gray-200'
                                        }`}
                                    >
                                        {mode}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {showInvalidHint && !isValid ? (
                        <p className={`mt-2 text-[11px] text-red-200/80 ${isAdaptive ? 'text-center sm:text-left lg:text-center' : 'text-center'}`}>
                            The current SIDC does not resolve in the bundled milsymbol tables.
                        </p>
                    ) : null}
                </div>
            </div>
        </div>
    );
};

export default SIDCPreviewCard;
