import React from 'react';
import { Coffee, Loader2 } from 'lucide-react';
import { StoreProvider, useStore } from './context/StoreContext';
import { LoginScreen } from './pages/LoginScreen';
import { TopBar } from './components/TopBar';
import { ToastContainer } from './components/ToastContainer';
import { ServerWorkspace } from './pages/server/ServerWorkspace';
import { KdsBoard } from './pages/kds/KdsBoard';
import { ManagerWorkspace } from './pages/manager/ManagerWorkspace';

function AppShell() {
  const { loading, currentStaff, activeWorkspace } = useStore();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#15110e] text-stone-200 flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-500 flex items-center justify-center text-stone-950 shadow-lg">
          <Coffee className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-400">
          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
          <span>Roastline OS...</span>
        </div>
      </div>
    );
  }

  if (!currentStaff) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar />
      <main className="flex-1">
        {activeWorkspace === 'server' && <ServerWorkspace />}
        {activeWorkspace === 'kds' && <KdsBoard />}
        {activeWorkspace === 'manager' && <ManagerWorkspace />}
      </main>
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
