import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('SKYFACE SAGA ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#050C1B] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#0C1936] border border-[#38BDF8]/35 p-6 text-center shadow-2xl">
            <h1 className="font-display text-2xl font-extrabold text-[#F5B700]">
              SKYFACE SAGA
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Something interrupted the arcade screen.
            </p>
            <p className="mt-2 text-xs font-mono-score text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg p-2.5 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-bold text-sm transition-colors cursor-pointer"
            >
              Reload Arcade
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
