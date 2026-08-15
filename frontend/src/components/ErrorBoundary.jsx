import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          maxWidth: '850px',
          margin: '40px auto',
          padding: '24px',
          background: '#FFF5F5',
          border: '1px solid #FEB2B2',
          borderRadius: '12px',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              background: '#FED7D7',
              color: '#C53030',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              fontWeight: 'bold'
            }}>
              ⚠
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', color: '#9B2C2C', fontWeight: 600 }}>
                Application Render Error Caught
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#742A2A' }}>
                A component threw an unhandled exception during render.
              </p>
            </div>
          </div>

          <div style={{
            background: '#2D3748',
            color: '#FED7D7',
            padding: '16px',
            borderRadius: '8px',
            fontSize: '13px',
            fontFamily: 'monospace',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            marginBottom: '16px',
            lineHeight: 1.5
          }}>
            <strong>Error:</strong> {this.state.error?.toString()}
          </div>

          {this.state.error?.stack && (
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#4A5568', marginBottom: '6px' }}>
                Error Call Stack:
              </div>
              <pre style={{
                background: '#EDF2F7',
                color: '#2D3748',
                padding: '12px',
                borderRadius: '8px',
                fontSize: '12px',
                overflowX: 'auto',
                lineHeight: 1.4,
                maxHeight: '250px'
              }}>
                {this.state.error.stack}
              </pre>
            </div>
          )}

          {this.state.errorInfo?.componentStack && (
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#4A5568', marginBottom: '6px' }}>
                Component Stack Trace:
              </div>
              <pre style={{
                background: '#EDF2F7',
                color: '#2D3748',
                padding: '12px',
                borderRadius: '8px',
                fontSize: '12px',
                overflowX: 'auto',
                lineHeight: 1.4,
                maxHeight: '250px'
              }}>
                {this.state.errorInfo.componentStack}
              </pre>
            </div>
          )}

          <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
            <button
              onClick={() => window.location.reload()}
              style={{
                padding: '8px 16px',
                background: '#C53030',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 500
              }}
            >
              Reload Page
            </button>
            <button
              onClick={() => { this.setState({ hasError: false, error: null, errorInfo: null }); }}
              style={{
                padding: '8px 16px',
                background: '#E2E8F0',
                color: '#2D3748',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 500
              }}
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
