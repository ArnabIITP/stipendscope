import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F7F4] text-stone-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-3">
            <h1 className="text-lg font-bold text-rose-700">Something went wrong</h1>
            <p className="text-xs text-stone-700 font-mono bg-stone-50 p-3 rounded-lg border border-stone-200">
              {this.state.errorMessage}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-stone-900 hover:bg-stone-800 text-white"
            >
              Reload StipendScope
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
