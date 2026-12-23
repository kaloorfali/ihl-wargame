import React from 'react';
import type { PointerStyle } from '../../types';

interface PointerVisualProps {
    style: PointerStyle;
    color: string;
    size: number;
}

export const PointerVisual: React.FC<PointerVisualProps> = ({ style, color, size }) => {
    switch (style) {
        case 'dot':
            return (
                <div
                    className="rounded-full animate-pulse"
                    style={{
                        width: size,
                        height: size,
                        backgroundColor: color,
                        boxShadow: `0 0 ${size}px ${color}, 0 0 ${size * 2}px ${color}`,
                    }}
                />
            );

        case 'crosshair':
            return (
                <svg
                    width={size * 2}
                    height={size * 2}
                    viewBox="0 0 32 32"
                    className="animate-pulse"
                >
                    {/* Outer circle */}
                    <circle
                        cx="16"
                        cy="16"
                        r="12"
                        fill="none"
                        stroke={color}
                        strokeWidth="2"
                        opacity="0.8"
                    />
                    {/* Inner circle */}
                    <circle
                        cx="16"
                        cy="16"
                        r="4"
                        fill="none"
                        stroke={color}
                        strokeWidth="2"
                    />
                    {/* Crosshair lines */}
                    <line x1="16" y1="0" x2="16" y2="8" stroke={color} strokeWidth="2" />
                    <line x1="16" y1="24" x2="16" y2="32" stroke={color} strokeWidth="2" />
                    <line x1="0" y1="16" x2="8" y2="16" stroke={color} strokeWidth="2" />
                    <line x1="24" y1="16" x2="32" y2="16" stroke={color} strokeWidth="2" />
                    {/* Drop shadow */}
                    <defs>
                        <filter id="glow">
                            <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                            <feMerge>
                                <feMergeNode in="coloredBlur" />
                                <feMergeNode in="SourceGraphic" />
                            </feMerge>
                        </filter>
                    </defs>
                </svg>
            );

        case 'spotlight':
            return (
                <div className="relative">
                    {/* Outer glow */}
                    <div
                        className="absolute rounded-full animate-pulse"
                        style={{
                            width: size * 4,
                            height: size * 4,
                            left: -size * 1.5,
                            top: -size * 1.5,
                            background: `radial-gradient(circle, ${color}40 0%, ${color}20 40%, transparent 70%)`,
                        }}
                    />
                    {/* Inner dot */}
                    <div
                        className="rounded-full"
                        style={{
                            width: size,
                            height: size,
                            backgroundColor: color,
                            boxShadow: `0 0 ${size / 2}px ${color}`,
                        }}
                    />
                </div>
            );

        case 'cursor': {
            // Use black text/stroke for light colors (white, yellow)
            const isLightColor = color === '#ffffff' || color === 'white' || color === '#eab308';
            const contrastColor = isLightColor ? '#000000' : '#ffffff';
            return (
                <div className="relative">
                    {/* Arrow cursor SVG */}
                    <svg
                        width="20"
                        height="24"
                        viewBox="0 0 20 24"
                        fill="none"
                        style={{ filter: 'drop-shadow(1px 1px 2px rgba(0,0,0,0.5))' }}
                    >
                        <path
                            d="M1 1L1 19L6.5 14L11 22L14 20.5L9.5 12.5L17 12.5L1 1Z"
                            fill={color}
                            stroke={contrastColor}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                        />
                    </svg>
                    {/* Small "PRESENTER" label */}
                    <div
                        className="absolute left-5 top-3 whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-semibold shadow-md"
                        style={{ backgroundColor: color, color: contrastColor }}
                    >
                        PRESENTER
                    </div>
                </div>
            );
        }

        default:
            return null;
    }
};
