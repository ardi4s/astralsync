import { Component, type ErrorInfo, type ReactNode } from "react";
import { cn } from "../../../lib/cn";
import { Button } from "../../ui/Button";
import { emptyBody, emptyDescription, emptyTitle } from "../../ui/StateViews/StateViews.styles";
import { StandaloneScreen } from "../StandaloneScreen";

type Props = {
  children: ReactNode;
  /** The boundary clears itself when this changes, e.g. the pathname after the user navigates away. */
  resetKey?: string;
};

type State = { failed: boolean; detail: string };

/**
 * Without a boundary, one render error unmounts the whole React tree and the user sees a
 * blank page until they reload. This shows a screen with a reload button instead, and
 * clears itself when the route changes. React only supports this as a class component.
 * It logs the error name and message to the console; nothing is sent anywhere.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, detail: "" };

  static getDerivedStateFromError(error: unknown): State {
    const named = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    // The error name and message only (no stack, no data), so a screenshot says what failed.
    return { failed: true, detail: named.slice(0, 200) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`AstralSync render error: ${error.name}: ${error.message}`, info.componentStack);
  }

  componentDidUpdate(previous: Props): void {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false, detail: "" });
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <StandaloneScreen>
        <div className={emptyBody()} role="alert">
          <h1 className={emptyTitle()}>This page failed to draw</h1>
          <p className={emptyDescription()}>Your data is safe. Reloading usually fixes it.</p>
          {this.state.detail ? <p className={cn(emptyDescription(), "font-mono text-[12px]/[16px] break-all")}>{this.state.detail}</p> : null}
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      </StandaloneScreen>
    );
  }
}
