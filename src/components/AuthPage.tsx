import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Radio, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function AuthPage({ onComplete }: { onComplete: () => void }) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [requestedRole, setRequestedRole] = useState<'citizen' | 'volunteer'>('citizen');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const signInWithGoogle = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      if (!supabase) throw new Error('Add the Supabase URL and Publishable key to .env.local to enable accounts.');
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/dashboard` },
      });
      if (oauthError) throw oauthError;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start Google sign-in. Try again.');
      setBusy(false);
    }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      if (!supabase) throw new Error('Add the Supabase URL and anon key to .env.local to enable accounts.');
      if (mode === 'sign-up') {
        const { data, error: signUpError } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name.trim(), requested_role: requestedRole } } });
        if (signUpError) throw signUpError;
        if (data.session) onComplete();
        else setMessage('Account created. Check your email to confirm your account, then sign in.');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        onComplete();
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not complete sign-in. Try again.'); }
    finally { setBusy(false); }
  };
  return <main className="auth-screen"><header className="auth-brand"><Link to="/welcome"><span><Radio size={20}/></span><b>ResQNet</b></Link><small>COMMUNITY RESPONSE</small></header><section className="auth-card"><div className="auth-icon"><ShieldCheck size={22}/></div><p className="eyebrow">SECURE WORKSPACE ACCESS</p><h1>{mode === 'sign-in' ? 'Sign in to ResQNet' : 'Create your account'}</h1><p className="auth-copy">Use an email account to access reports and response tools for your community.</p><button type="button" className="google-auth-btn" disabled={busy} onClick={signInWithGoogle}><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.4 0 24 0 14.7 0 6.7 5.3 2.8 13l7.9 6.1C12.6 13.5 17.8 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.6 2.9-2.3 5.4-4.8 7l7.5 5.8c4.4-4.1 7-10.1 7-17.3Z"/><path fill="#FBBC05" d="M10.7 28.9a14.5 14.5 0 0 1 0-9.8L2.8 13a24 24 0 0 0 0 22l7.9-6.1Z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-6.2l-7.5-5.8c-2.1 1.4-4.8 2.2-8.4 2.2-6.2 0-11.4-4.1-13.3-9.7l-7.9 6.1C6.7 42.7 14.7 48 24 48Z"/></svg><span>Continue with Google</span></button><div className="auth-divider"><span>or continue with email</span></div><form onSubmit={submit}>{mode === 'sign-up' && <><label>Your name<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label><label>Account request<select value={requestedRole} onChange={e=>setRequestedRole(e.target.value as 'citizen'|'volunteer')}><option value="citizen">Citizen</option><option value="volunteer">Volunteer access (review required)</option></select></label></>}<label>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input required type="password" minLength={8} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} value={password} onChange={e=>setPassword(e.target.value)}/><small>Use at least 8 characters.</small></label>{error&&<p className="auth-error" role="alert">{error}</p>}{message&&<p className="auth-message" role="status">{message}</p>}<button className="primary-btn auth-submit" disabled={busy}>{busy?'Please wait…':mode==='sign-in'?'Sign in':'Create account'}</button></form><button className="auth-switch" onClick={()=>{setMode(mode==='sign-in'?'sign-up':'sign-in');setError('');setMessage('')}}>{mode==='sign-in'?"Don't have an account? Create one":"Already registered? Sign in"}</button><p className="auth-security">Administrator access is assigned by a trusted project administrator. Signup cannot grant elevated permissions.</p></section><footer className="auth-footer">For immediate danger, contact local emergency services.</footer></main>;
}
