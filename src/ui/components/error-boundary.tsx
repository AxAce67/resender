import { Component, type ReactNode } from "react";
import { t } from "../../lib/i18n";

/** Without this, an error while drawing leaves an empty page */
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <main
        role="alert"
        className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center p-6 text-center"
      >
        <h1 className="text-lg font-bold">{t.errors.crashed}</h1>
        <p className="mt-2 text-sm leading-6 text-muted">{t.errors.crashedHint}</p>
        <button onClick={() => window.location.reload()} className="btn btn-primary mt-6">
          {t.errors.reload}
        </button>
      </main>
    );
  }
}
