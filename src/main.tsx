import { Component, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

interface ErrorBoundaryProps { children: ReactNode; }
interface ErrorBoundaryState { hasError: boolean; }

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0d1b2a', color: '#ffffff', fontFamily: 'system-ui, sans-serif', padding: '24px' }}><div style={{ maxWidth: '420px', textAlign: 'center' }}><h1 style={{ fontSize: '28px', margin: '0 0 12px' }}>Evently could not open</h1><p style={{ color: '#b8c5d1', lineHeight: 1.6, margin: '0 0 24px' }}>Refresh this page to try again. If the problem continues, check the browser error panel for the connection details.</p><button style={{ border: 0, borderRadius: '10px', background: '#2ab7a9', color: '#0d1b2a', cursor: 'pointer', fontWeight: 700, padding: '12px 18px' }} onClick={() => window.location.reload()}>Refresh Evently</button></div></div>;
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
