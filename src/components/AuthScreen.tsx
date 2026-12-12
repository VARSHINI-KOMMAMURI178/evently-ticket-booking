import { FormEvent, useState } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, LockKeyhole, Ticket } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthScreenProps {
  onMessage: (message: string, tone?: 'success' | 'error') => void;
}

export default function AuthScreen({ onMessage }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    const response = mode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    setPending(false);

    if (response.error) {
      onMessage(response.error.message, 'error');
      return;
    }
    if (mode === 'register' && !response.data.session) {
      onMessage('Account created. Check your email to confirm your account, then sign in.', 'success');
      setMode('login');
      return;
    }
    onMessage(mode === 'login' ? 'Welcome back.' : 'Your account is ready.', 'success');
  }

  return (
    <div className="min-h-screen bg-[#0d1b2a] text-white">
      <div className="hero-grid min-h-screen">
        <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-7 lg:px-10">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-400 text-[#0d1b2a]"><Ticket size={22} strokeWidth={2.5} /></div><span className="font-display text-xl font-bold tracking-tight">evently</span></div>
          <span className="hidden text-sm text-slate-300 sm:block">Make plans worth remembering.</span>
        </header>
        <main className="mx-auto grid max-w-7xl items-center gap-16 px-6 pb-16 pt-8 lg:grid-cols-[1.05fr_.95fr] lg:px-10 lg:pb-28">
          <section className="max-w-xl">
            <p className="mb-6 flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-teal-300"><span className="h-2 w-2 rounded-full bg-orange-400" /> Your next great night out</p>
            <h1 className="font-display text-5xl font-bold leading-[1.04] tracking-tight sm:text-7xl">Find the room where your story starts.</h1>
            <p className="mt-7 max-w-lg text-lg leading-8 text-slate-300">Discover concerts, conferences, theatre, and more. A simpler way to turn a free evening into something unforgettable.</p>
            <div className="mt-10 grid max-w-md grid-cols-3 gap-5 border-t border-white/10 pt-6 text-sm text-slate-300"><div><CalendarDays className="mb-3 text-teal-300" size={20} /><span>Curated events</span></div><div><CheckCircle2 className="mb-3 text-teal-300" size={20} /><span>Instant booking</span></div><div><LockKeyhole className="mb-3 text-teal-300" size={20} /><span>Secure account</span></div></div>
          </section>
          <section className="mx-auto w-full max-w-md rounded-3xl bg-white p-7 text-slate-800 shadow-2xl shadow-black/20 sm:p-9">
            <div className="mb-8"><p className="text-sm font-bold text-teal-700">{mode === 'login' ? 'Welcome back' : 'Join evently'}</p><h2 className="mt-2 font-display text-3xl font-bold tracking-tight">{mode === 'login' ? 'Sign in to continue' : 'Create your account'}</h2><p className="mt-2 text-sm leading-6 text-slate-500">{mode === 'login' ? 'Your next experience is just a few clicks away.' : 'Save bookings and keep every plan in one place.'}</p></div>
            <form onSubmit={submit} className="space-y-5">
              {mode === 'register' && <div><label className="field-label" htmlFor="full-name">Full name</label><input className="field" id="full-name" required value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Alex Morgan" /></div>}
              <div><label className="field-label" htmlFor="email">Email address</label><input className="field" id="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></div>
              <div><label className="field-label" htmlFor="password">Password</label><input className="field" id="password" type="password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /></div>
              <button className="btn-primary w-full py-3.5" disabled={pending}>{pending ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'} {!pending && <ArrowRight size={17} />}</button>
            </form>
            <button className="mt-6 w-full text-center text-sm font-medium text-slate-500 transition hover:text-teal-700" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}</button>
          </section>
        </main>
      </div>
    </div>
  );
}
