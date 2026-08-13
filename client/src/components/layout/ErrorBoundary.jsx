import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    // Automatically reload if a Vite chunk failed to load (usually means a new deployment happened)
    if (
      error.message &&
      (error.message.includes('Failed to fetch dynamically imported module') ||
       error.message.includes('Importing a module script failed'))
    ) {
      window.location.reload();
      return { hasError: true, error };
    }
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    // Log more details to console for debugging
    console.log('[ERROR_DETAILS] Message:', error.message);
    console.log('[ERROR_DETAILS] Stack:', error.stack);
    console.log('[ERROR_DETAILS] ComponentStack:', errorInfo.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mb-6">
            <AlertTriangle className="w-8 h-8 text-destructive" />
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">Something went wrong</h1>
          <p className="text-muted-foreground mb-4 max-w-md">
            The app encountered an unexpected error.
          </p>

          <div className="bg-slate-100 p-4 rounded-xl mb-8 w-full max-w-lg overflow-auto text-left">
            <p className="text-xs font-mono text-slate-800 break-words">
              <strong>Error:</strong> {this.state.error?.message || 'Unknown Error'}
            </p>
            <details className="mt-2">
              <summary className="text-[10px] cursor-pointer text-slate-500 uppercase font-bold">Stack Trace</summary>
              <pre className="text-[9px] mt-2 text-slate-600 font-mono whitespace-pre-wrap">
                {this.state.error?.stack}
              </pre>
            </details>
          </div>

          <button
            onClick={this.handleRetry}
            className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg font-medium shadow hover:bg-primary/90 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Reload App
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
