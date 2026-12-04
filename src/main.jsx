import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import App from './App.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { LabDataProvider } from './context/LabDataContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import './index.css';

function OAuthBridge({ children }) {
  const { authConfig } = useAuth();
  const clientId =
    authConfig.googleClientId ||
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    'cspc-access-placeholder.apps.googleusercontent.com';

  return <GoogleOAuthProvider clientId={clientId}>{children}</GoogleOAuthProvider>;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <OAuthBridge>
              <LabDataProvider>
                <App />
              </LabDataProvider>
            </OAuthBridge>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
