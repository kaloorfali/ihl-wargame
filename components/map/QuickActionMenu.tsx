
import React from 'react';
import { ArrowUpRight, Crosshair } from 'lucide-react';

interface QuickActionMenuProps {
    x: number;
    y: number;
    onClose: () => void;
    onMove: () => void;
    onAttack: () => void;
}

const QuickActionMenu: React.FC<QuickActionMenuProps> = ({ x, y, onClose, onMove, onAttack }) => {
    const menuStyle: React.CSSProperties = {
        top: `clamp(calc(var(--safe-top) + 0.5rem), ${y}px, calc(100dvh - var(--safe-bottom) - 7rem))`,
        left: `clamp(calc(var(--safe-left) + 0.5rem), ${x}px, calc(100vw - var(--safe-right) - 10rem))`,
    };

    return (
        <div 
            className="absolute z-[2000] flex max-w-[calc(100vw-var(--safe-left)-var(--safe-right)-1rem)] origin-top-left flex-col gap-1 rounded-lg border border-white/10 bg-[#1c1c1e]/90 p-1 shadow-2xl backdrop-blur-md animate-in zoom-in-95 duration-100"
            style={menuStyle}
            onMouseLeave={onClose}
            onPointerDown={(event) => event.stopPropagation()}
        >
            <button 
                onClick={(e) => { e.stopPropagation(); onMove(); }}
                className="flex min-h-10 min-w-[120px] items-center gap-2 rounded px-3 py-2 text-left text-xs font-bold text-gray-200 transition-colors hover:bg-blue-600 hover:text-white"
            >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Move Here</span>
            </button>
            <button 
                onClick={(e) => { e.stopPropagation(); onAttack(); }}
                className="flex min-h-10 min-w-[120px] items-center gap-2 rounded px-3 py-2 text-left text-xs font-bold text-gray-200 transition-colors hover:bg-red-600 hover:text-white"
            >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Target / Attack</span>
            </button>
        </div>
    );
};

export default QuickActionMenu;
