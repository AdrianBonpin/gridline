import { Component, type ReactNode } from "react";

/**
 * What a visitor sees when a deferred panel's chunk does not arrive.
 *
 * The panels other than the first stop are no longer in the island's chunk: they
 * are fetched when the visitor first reaches their stop, so that fetch can fail —
 * a flaky connection, a stale HTML document pointing at a chunk a deploy has
 * already replaced, an extension blocking the request. React's `lazy` turns that
 * into a thrown error during render, and an error thrown in a panel without a
 * boundary tears down the whole Guided Tour island: the hero the visitor is
 * standing in, not just the panel.
 *
 * So the failure is contained to the panel. It says which panel could not be
 * loaded and offers a retry, and the rest of the island — the stop picker, the
 * caption, the replica's rail, the other stops — keeps working.
 *
 * It is a class because that is still the only way to catch a render error in
 * React 19; the rest of the replica is function components.
 */
export interface PanelBoundaryProps {
  children: ReactNode;
  /** The stop's label, so the message names the panel that is missing. */
  label: string;
  /** Called by the retry control: the slot swaps in a fresh lazy component. */
  onRetry(): void;
}

interface PanelBoundaryState {
  failed: boolean;
}

export class PanelBoundary extends Component<PanelBoundaryProps, PanelBoundaryState> {
  state: PanelBoundaryState = { failed: false };

  static getDerivedStateFromError(): PanelBoundaryState {
    return { failed: true };
  }

  retry = () => {
    this.setState({ failed: false });
    this.props.onRetry();
  };

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div
        role="status"
        data-panel-failed="true"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-3"
      >
        <p className="text-center text-[10px] text-[var(--text-muted)]">
          The {this.props.label} panel could not be loaded.
        </p>
        <button
          type="button"
          onClick={this.retry}
          className="rounded border border-[var(--border)] px-2 py-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          Try again
        </button>
      </div>
    );
  }
}
