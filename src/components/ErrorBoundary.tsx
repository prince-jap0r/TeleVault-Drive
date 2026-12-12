import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div className="max-w-md w-full rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] p-6 space-y-4">
            <div className="flex items-center gap-3 text-[var(--status-error)]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold">একটি ত্রুটি হয়েছে · Something went wrong</h2>
            </div>
            <p className="text-sm text-[var(--text-secondary)] break-words">
              {this.state.message.startsWith('{')
                ? 'Permission or data validation error while accessing farm records.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-medium"
            >
              <RotateCcw className="w-4 h-4" />
              পুনরায় লোড করুন · Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
