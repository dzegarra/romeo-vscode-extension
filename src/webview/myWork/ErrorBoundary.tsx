import { Component, type ReactNode } from "react";
import { SidebarView, ViewState } from "../components/index.ts";
import { post } from "./vscodeApi.ts";

// A drawing error must never leave an empty sidebar (constitution II): show the error view state,
// and let Retry draw again.

interface State {
  message?: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = {};

  static getDerivedStateFromError(e: unknown): State {
    return { message: e instanceof Error ? e.message : String(e) };
  }

  override render(): ReactNode {
    if (this.state.message === undefined) return this.props.children;
    return (
      <SidebarView>
        <ViewState
          kind="error"
          title="The sidebar could not be drawn"
          text={this.state.message}
          actions={[{ label: "Retry", variant: "secondary" }]}
          onAction={() => {
            this.setState({});
            post({ type: "ready" });
          }}
        />
      </SidebarView>
    );
  }
}
