import { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCw, Bot } from 'lucide-react';
import { trackError } from '../utils/errorTracking';

interface Props {
    children: ReactNode;
    onRetry?: () => void;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

/**
 * Error boundary for the advisor panel, so a panel failure never takes down the map.
 */
class AIErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        trackError(error, { component: 'advisor', extra: { componentStack: errorInfo.componentStack } });
    }

    handleReset = () => {
        this.setState({ hasError: false, error: null });
        this.props.onRetry?.();
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="absolute bottom-[calc(var(--safe-bottom)+1rem)] left-[calc(var(--safe-left)+1rem)] right-[calc(var(--safe-right)+1rem)] z-[1000] max-w-80 rounded-xl border border-white/10 bg-[#1c1c1e] p-4 shadow-2xl sm:right-auto sm:w-80">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center shrink-0">
                            <Bot className="w-5 h-5 text-red-500" />
                        </div>
                        <div className="flex-1">
                            <h3 className="text-sm font-bold text-gray-200 mb-1">Panel unavailable</h3>
                            <p className="text-xs text-gray-400 mb-3">
                                The advisor panel encountered an error. You can still use all other features.
                            </p>
                            {this.state.error && (
                                <div className="mb-3 p-2 bg-white/5 rounded text-left">
                                    <p className="text-[9px] font-mono text-red-400 break-all line-clamp-2">
                                        {this.state.error.message}
                                    </p>
                                </div>
                            )}
                            <button
                                onClick={this.handleReset}
                                className="w-full px-3 py-1.5 bg-blue-600 hover:bg-blue-500 rounded text-xs font-medium transition-colors flex items-center justify-center gap-2"
                            >
                                <RefreshCw className="w-3 h-3" />
                                Retry
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default AIErrorBoundary;
