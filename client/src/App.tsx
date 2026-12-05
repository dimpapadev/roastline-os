import React from 'react';
import { Coffee, Loader2 } from 'lucide-react';
import { StoreProvider, useStore } from './context/StoreContext';
import { LoginScreen } from './pages/LoginScreen';
import { TopBar } from './components/TopBar';
import { ToastContainer } from './components/ToastContainer';
import { SnowOverlay } from './components/SnowOverlay';
import { ServerWorkspace } from './pages/server/ServerWorkspace';
import { KdsBoard } from './pages/kds/KdsBoard';
import { ManagerWorkspace } from './pages/manager/ManagerWorkspace';

function AppShell() {
  const { loading, currentStaff, activeWorkspace, snowEnabled } = useStore();

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0b0b0e] bg-dot-dark text-zinc-200 flex flex-col items-center justify-center gap-4 px-4">
        <div className="relative">
          <div className="absolute -inset-4 rounded-full bg-[#c58242]/20 blur-xl animate-pulse" />
          <div className="relative w-13 h-13 rounded-2xl bg-gradient-to-br from-[#d99b52] to-[#9b5820] flex items-center justify-center text-zinc-950 shadow-2xl ring-1 ring-white/20">
            <Coffee className="w-6 h-6" />
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium tracking-widest uppercase text-zinc-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d99b52]" />
          <span>Roastline OS</span>
        </div>
      </div>
    );
  }

  if (!currentStaff) {
    return (
      <>
        <LoginScreen />
        <SnowOverlay enabled={snowEnabled} darkSurface />
      </>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <TopBar />
      <main className="flex-1 flex flex-col">
        <div key={activeWorkspace} className="flex-1 animate-view-in">
          {activeWorkspace === 'server' && <ServerWorkspace />}
          {activeWorkspace === 'kds' && <KdsBoard />}
          {activeWorkspace === 'manager' && <ManagerWorkspace />}
        </div>
      </main>
      <ToastContainer />
      <SnowOverlay enabled={snowEnabled} darkSurface={activeWorkspace === 'kds'} />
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
