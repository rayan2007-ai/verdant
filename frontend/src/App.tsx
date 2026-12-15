import { useQuery } from '@tanstack/react-query';
import { Leaf } from 'lucide-react';
import { api } from './lib/api';
import { ThemeSync } from './components/ThemeSync';
import { AuthView } from './components/AuthView';
import { AppShell } from './components/AppShell';

export function App() {
  const { data, isLoading } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.auth.me,
    retry: false,
  });

  if (isLoading) {
    return (
      <>
        <ThemeSync />
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F6] dark:bg-[#0D110F] text-zinc-500 gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center animate-pulse">
            <Leaf className="w-5 h-5" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-widest">Loading Verdant...</span>
        </div>
      </>
    );
  }

  return (
    <>
      <ThemeSync />
      {data?.user ? <AppShell user={data.user} /> : <AuthView />}
    </>
  );
}

export default App;
