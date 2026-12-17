import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ViewportFallback2D } from './ViewportFallback2D';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ViewportErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D Viewport error caught by boundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return <ViewportFallback2D />;
    }
    return this.props.children;
  }
}
