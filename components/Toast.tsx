/**
 * Toast Component
 *
 * Renders toast notifications at the top-center of the screen.
 * Supports success, info, warning, and error variants with auto-dismiss.
 */

import React from 'react';
import { X, CheckCircle, Info, AlertTriangle, AlertCircle } from 'lucide-react';
import { useToast, ToastType } from '../contexts/ToastContext';

// Toast type configurations
const toastConfig: Record<
    ToastType,
    {
        icon: React.ReactNode;
        bgColor: string;
        borderColor: string;
        textColor: string;
        iconColor: string;
    }
> = {
    success: {
        icon: <CheckCircle className="w-4 h-4" />,
        bgColor: 'bg-green-950/90',
        borderColor: 'border-green-500/30',
        textColor: 'text-green-100',
        iconColor: 'text-green-400',
    },
    info: {
        icon: <Info className="w-4 h-4" />,
        bgColor: 'bg-blue-950/90',
        borderColor: 'border-blue-500/30',
        textColor: 'text-blue-100',
        iconColor: 'text-blue-400',
    },
    warning: {
        icon: <AlertTriangle className="w-4 h-4" />,
        bgColor: 'bg-yellow-950/90',
        borderColor: 'border-yellow-500/30',
        textColor: 'text-yellow-100',
        iconColor: 'text-yellow-400',
    },
    error: {
        icon: <AlertCircle className="w-4 h-4" />,
        bgColor: 'bg-red-950/90',
        borderColor: 'border-red-500/30',
        textColor: 'text-red-100',
        iconColor: 'text-red-400',
    },
};

const ToastContainer: React.FC = () => {
    const { toasts, removeToast } = useToast();

    if (toasts.length === 0) {
        return null;
    }

    return (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[11000] flex flex-col gap-2 pointer-events-none">
            {toasts.map((toast) => {
                const config = toastConfig[toast.type];

                return (
                    <div
                        key={toast.id}
                        className={`
                            flex items-center gap-2 px-4 py-2.5 rounded-lg border backdrop-blur-sm shadow-lg
                            pointer-events-auto animate-in slide-in-from-top-2 fade-in duration-200
                            ${config.bgColor} ${config.borderColor}
                        `}
                    >
                        <span className={config.iconColor}>{config.icon}</span>
                        <span className={`text-sm font-medium ${config.textColor}`}>
                            {toast.message}
                        </span>
                        <button
                            onClick={() => removeToast(toast.id)}
                            aria-label="Close message"
                            className={`ml-2 p-0.5 rounded hover:bg-white/10 transition-colors ${config.textColor}`}
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
};

export default ToastContainer;
