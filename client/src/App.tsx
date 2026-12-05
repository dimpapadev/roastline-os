import React, { useEffect, useState } from 'react';
import { Coffee, Loader2, WifiOff } from 'lucide-react';
import { StoreProvider, useStore } from './context/StoreContext';
import { LoginScreen } from './pages/LoginScreen';
import { TopBar } from './components/TopBar';
import { ToastContainer } from './components/ToastContainer';
import { SnowOverlay } from './components/SnowOverlay';
import { ServerWorkspace } from './pages/server/ServerWorkspace';
import { KdsBoard } from './pages/kds/KdsBoard';
import { ManagerWorkspace } from './pages/manager/ManagerWorkspace';
import { GuestTablePage } from './pages/public/GuestTablePage';
import { PickupDisplayPage } from './pages/public/PickupDisplayPage';

function OfflineBanner() {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  return (
    <div className="bg-rose-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 sticky top-0 z-50">
      <WifiOff className="w-4 h-4" />
      <span>Offline Mode — Τοπική προστασία ενεργή. Οι ενέργειες θα συγχρονιστούν μόλις επανέλθει το Wi-Fi.</span>
    </div>
  );
}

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
        <OfflineBanner />
        <LoginScreen />
        <SnowOverlay enabled={snowEnabled} darkSurface />
      </>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <OfflineBanner />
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
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';
  if (path.startsWith('/t/')) {
    const token = decodeURIComponent(path.slice(3).split('/')[0] || '');
    return <GuestTablePage tableToken={token} />;
  }
  if (path === '/display/pickup') {
    return <PickupDisplayPage />;
  }

  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
