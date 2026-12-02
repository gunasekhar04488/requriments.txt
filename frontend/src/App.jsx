import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Home from './pages/Home';
import Upload from './pages/Upload';
import Results from './pages/Results';
import History from './pages/History';
import About from './pages/About';
import Login from './pages/Login';
import Account from './pages/Account';

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [currentAnalysis, setCurrentAnalysis] = useState(null);
  const [isDemoModel, setIsDemoModel] = useState(false);
  const [systemStatus, setSystemStatus] = useState('Checking');
  const [authenticated, setAuthenticated] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [resetToken, setResetToken] = useState(() => {
    const url = new URL(window.location.href);
    const token = url.searchParams.get('reset_token') || '';
    if (token) {
      url.searchParams.delete('reset_token');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
    return token;
  });

  // Poll or check backend health on mount
  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
        setSetupRequired(Boolean(data.setup_required));
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setSystemStatus(data.status === 'healthy' ? 'Ready' : 'Offline');
        if (data.mode && data.mode.includes('DEMO')) {
          setIsDemoModel(true);
        }
      })
      .catch((err) => { setSystemStatus('Offline'); console.log('Backend initial health check:', err); });
  }, []);

  const handleLogout = async () => {
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch { /* clear the local view regardless */ }
    setAuthenticated(false);
    setCurrentAnalysis(null);
    setActiveTab('home');
  };

  if (checkingSession) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Checking session…</div>;
  }
  if (resetToken) return <Login resetToken={resetToken} onResetComplete={() => { setResetToken(''); setAuthenticated(false); }} setupRequired={setupRequired} onLogin={() => setAuthenticated(true)} />;
  if (!authenticated) return <Login setupRequired={setupRequired} onLogin={() => setAuthenticated(true)} />;

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-800">
      {/* Dark Navy Sidebar */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} onLogout={handleLogout} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header isDemoModel={isDemoModel} systemStatus={systemStatus} />

        <main className="flex-1 p-6 md:p-8 overflow-y-auto">
          {activeTab === 'home' && (
            <Home onNavigateUpload={() => setActiveTab('upload')} />
          )}

          {activeTab === 'upload' && (
            <Upload
              onAnalysisComplete={(data) => {
                setCurrentAnalysis(data);
                if (data.classification?.is_demo_model) {
                  setIsDemoModel(true);
                }
              }}
              onNavigateResults={() => setActiveTab('results')}
            />
          )}

          {activeTab === 'results' && (
            <Results
              analysis={currentAnalysis}
              onNewAnalysis={() => setActiveTab('upload')}
            />
          )}

          {activeTab === 'history' && (
            <History
              onSelectAnalysis={(data) => setCurrentAnalysis(data)}
              onNavigateResults={() => setActiveTab('results')}
            />
          )}

          {activeTab === 'about' && <About />}
          {activeTab === 'account' && <Account />}
        </main>
      </div>
    </div>
  );
}

