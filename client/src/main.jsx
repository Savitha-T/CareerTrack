import React, { Component } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import App from './App.jsx';
import './style.css';

class AppErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="route-status">
          <section className="route-status-card" role="alert">
            <span className="brand-mark" aria-hidden="true">C</span>
            <h1>CareerTrack could not load this page</h1>
            <p>Please reload the app. If the problem continues, contact support.</p>
            <button
              className="ui-button ui-button-primary ui-button-medium"
              type="button"
              onClick={() => window.location.reload()}
            >
              Reload CareerTrack
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

const rootElement = document.getElementById('app');

if (!rootElement) {
  throw new Error('CareerTrack root element was not found.');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AppErrorBoundary>
          <App />
        </AppErrorBoundary>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
