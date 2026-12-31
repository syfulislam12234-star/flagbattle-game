import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  stack: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    stack: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || String(error),
      stack: error?.stack || '',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({
      hasError: true,
      message: error?.message || String(error),
      stack: info.componentStack
        ? `${error?.stack || ''}\n${info.componentStack}`
        : error?.stack || '',
    });
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="w-screen h-dvh flex items-center justify-center bg-[#060913] text-slate-100 p-6 overflow-auto">
        <div className="max-w-xl w-full bg-slate-950/90 border border-rose-500/40 rounded-2xl p-6 shadow-2xl">
          <h1 className="text-xl font-bold text-rose-400 mb-2">
            Application Error
          </h1>
          <p className="text-sm text-slate-200 font-mono break-words mb-4">
            {this.state.message || 'An unexpected runtime error occurred.'}
          </p>
          {this.state.stack && (
            <pre className="text-[11px] leading-relaxed text-slate-400 bg-slate-900/90 border border-white/10 rounded-lg p-3 max-h-64 overflow-auto whitespace-pre-wrap break-words mb-4">
              {this.state.stack}
            </pre>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold cursor-pointer"
          >
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
