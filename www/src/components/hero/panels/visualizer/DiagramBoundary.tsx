import { Component, type ReactNode } from "react";

/**
 * What a visitor sees when the diagram's chunk does not arrive.
 *
 * The panel's library is fetched over the network when the stop is first shown,
 * so the fetch can fail: a flaky connection, a stale HTML document pointing at a
 * chunk a deploy has already replaced, an extension blocking the request. React's
 * `lazy` turns that into a thrown error during render, and without a boundary an
 * error thrown in a panel tears down the whole Guided Tour island — the hero the
 * visitor is standing in, not just the diagram.
 *
 * So the failure is contained: the panel keeps a sentence that says what
 * happened, and a retry that mounts a fresh `lazy` component (React caches a
 * rejected `lazy`, so retrying the same one would fail instantly).
 *
 * Its two states are the application's own: `text-text-muted` on the canvas, and
 * the app's secondary-button chrome (`px-3 py-1 text-xs rounded-md bg-surface
 * border border-border text-text-muted hover:text-text`) — the same button the
 * app's visualizer shows beside "Failed to load schema".
 *
 * It is a class because that is still the only way to catch a render error in
 * React 19; the rest of the replica is function components.
 */
export interface DiagramBoundaryProps {
  children: ReactNode;
  /** Called by the retry control: the panel swaps in a fresh lazy component. */
  onRetry(): void;
}

interface DiagramBoundaryState {
  failed: boolean;
}

export class DiagramBoundary extends Component<DiagramBoundaryProps, DiagramBoundaryState> {
  state: DiagramBoundaryState = { failed: false };

  static getDerivedStateFromError(): DiagramBoundaryState {
    return { failed: true };
  }

  private retry = () => {
    this.setState({ failed: false });
    this.props.onRetry();
  };

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div
        className="flex min-h-56 flex-1 flex-col items-center justify-center gap-3 bg-canvas"
        role="status"
      >
        <p className="text-sm text-text-muted">The schema diagram could not be loaded.</p>
        <button
          type="button"
          onClick={this.retry}
          className="px-3 py-1 text-xs rounded-md bg-surface border border-border text-text-muted hover:text-text hover:bg-surface-raised"
        >
          Try again
        </button>
      </div>
    );
  }
}
