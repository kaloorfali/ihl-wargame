import { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCw, MapPin } from 'lucide-react';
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
 * Specialized error boundary for the map component.
 * Provides a map-specific error UI with retry functionality.
 */
class MapErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        trackError(error, { component: 'map', extra: { componentStack: errorInfo.componentStack } });
    }

    handleReset = () => {
        this.setState({ hasError: false, error: null });
        this.props.onRetry?.();
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1c1c1e] text-gray-200 p-8">
                    <div className="max-w-sm text-center">
                        <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-orange-500/20 flex items-center justify-center">
                            <MapPin className="w-7 h-7 text-orange-500" />
                        </div>
                        <h2 className="text-lg font-bold mb-2">Map Failed to Load</h2>
                        <p className="text-sm text-gray-400 mb-4">
                            The map component encountered an error. This may be due to network issues or invalid data.
                        </p>
                        {this.state.error && (
                            <div className="mb-4 p-3 bg-white/5 rounded-lg text-left">
                                <p className="text-[10px] font-mono text-red-400 break-all">
                                    {this.state.error.message}
                                </p>
                            </div>
                        )}
                        <button
                            onClick={this.handleReset}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 mx-auto"
                        >
                            <RefreshCw className="w-4 h-4" />
                            Retry Loading Map
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default MapErrorBoundary;
