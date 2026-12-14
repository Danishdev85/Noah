import { StrictMode, Component } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// If anything in the app throws after sign-in, React unmounts to a blank
// page with no error. This boundary shows the error instead of blank.
class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(e) { return { error: e }; }
  componentDidCatch(e) { try { console.error('Noah render error:', e); } catch {} }
  render() {
    if (this.state.error) {
      return (
        <div style={{color:'#fff',padding:'40px 20px',fontFamily:'sans-serif',maxWidth:520,margin:'0 auto'}}>
          <h1>Noah could not open this screen</h1>
          <p>{String(this.state.error.message || this.state.error)}</p>
          <p>Try signing out and back in, or reload the page.</p>
          <button onClick={() => location.reload()} style={{padding:'12px 20px',borderRadius:999}}>Reload Noah</button>
        </div>
      );
    }
    return this.props.children;
  }
}
function showFatal(msg) {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = '<div style="color:#fff;padding:40px 20px;font-family:sans-serif;text-align:center;max-width:520px;margin:0 auto"><h1>Noah failed to load</h1><p>' + String(msg || 'Unknown error') + '</p><p>Please reload the page. If it keeps happening, clear this site\'s data in your browser settings and try again.</p></div>';
  }
}
window.addEventListener('error', (e) => {
  const root = document.getElementById('root');
  if (root && !root.children.length) showFatal(e.message || 'Unknown error');
});
window.addEventListener('unhandledrejection', (e) => {
  const root = document.getElementById('root');
  if (root && !root.children.length) showFatal((e.reason && (e.reason.message || e.reason)) || 'Unknown error');
});

// Service worker: the old worker (noah-v1) cached the app shell and, on a
// failed asset fetch, served index.html in place of a JS file — poisoning
// the cache so every later load executed HTML as JavaScript and went blank.
// It is disabled: unregister any worker and delete all of its caches.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
  if (window.caches) { caches.keys().then(ks => ks.forEach(k => caches.delete(k))).catch(() => {}); }
}
try {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
} catch (e) {
  showFatal(e.message || e);
}
