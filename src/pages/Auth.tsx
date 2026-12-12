import { useState } from 'react';
import { LogoMark } from '../ui/Logo';
import { Button, Field, Segmented } from '../ui/kit';
import { Icon } from '../lib/icons';
import { nav } from '../store/nav';
import { auth } from '../store/auth';
import { seedSample } from '../store/settings';
import { toast } from '../store/toast';
import { signIn, signUp, passwordScore, type AuthUser } from '../engine/auth';

type Mode = 'signin' | 'signup';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');

function finish(user: AuthUser, isNew: boolean, done: () => void) {
  auth.setUser(user);
  if (isNew) seedSample();
  toast.push({ title: isNew ? 'Welcome to BerreX' : 'Welcome back', body: user.name, tone: 'ok', icon: 'check' });
  done();
}

function PasswordInput({ value, onChange, placeholder, autoComplete, onEnter }: { value: string; onChange: (v: string) => void; placeholder?: string; autoComplete: string; onEnter?: () => void }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input className="input" type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} placeholder={placeholder ?? 'Your password'} onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') onEnter?.(); }} />
      <button type="button" className="pw-eye" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeOff' : 'eye'} size={18} sw={2.2} /></button>
    </div>
  );
}

function Strength({ pw }: { pw: string }) {
  const { score, checks } = passwordScore(pw);
  const word = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'][pw ? score : 0];
  return (
    <div className="pw-strength" aria-live="polite">
      <div className="pw-bars">{[1, 2, 3, 4].map(k => <i key={k} className={k <= score ? `on s${score}` : ''} />)}</div>
      <small>{pw ? word : 'Use 8+ characters with a number'}</small>
      {pw.length > 0 && <ul>
        <li className={checks[0] ? 'ok' : ''}><Icon name="check" size={12} sw={3.4} />8+ characters</li>
        <li className={checks[1] ? 'ok' : ''}><Icon name="check" size={12} sw={3.4} />Upper and lower case</li>
        <li className={checks[2] ? 'ok' : ''}><Icon name="check" size={12} sw={3.4} />A number</li>
      </ul>}
    </div>
  );
}

/** Sign in / create account form, used for first launch and when a guest taps something locked. */
export function AuthView({ initial = 'signin', onDone, onBack, onGuest, locked }: { initial?: Mode; onDone: () => void; onBack?: () => void; onGuest?: () => void; locked?: boolean }) {
  const [mode, setMode] = useState<Mode>(initial);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState<'form' | null>(null);
  const [err, setErr] = useState('');
  const signup = mode === 'signup';
  const strong = passwordScore(pw).ok;
  const valid = EMAIL.test(email.trim()) && (signup ? name.trim().length >= 2 && strong && agree : pw.length >= 1);

  const switchMode = (m: Mode) => { setMode(m); setErr(''); };
  const submit = async () => {
    if (!valid || busy) return;
    setErr(''); setBusy('form');
    try {
      if (signup) {
        finish(await signUp({ name: name.trim(), email: email.trim(), password: pw }), true, onDone);
      } else finish(await signIn({ email: email.trim(), password: pw }), false, onDone);
    } catch (e) { setErr(msg(e)); }
    finally { setBusy(null); }
  };
  return (
    <div className="auth auth2">
      <header className="auth-head">
        {onBack ? <button className="circle-btn" onClick={onBack} aria-label="Back"><Icon name="chevL" size={20} sw={2.6} /></button> : <span className="ph-spacer" />}
        <b>{signup ? 'Create account' : 'Sign in'}</b><span className="ph-spacer" />
      </header>
      <div className="auth-body">
        <div className="auth-hero">
          <span className="auth-logo"><LogoMark size={64} /></span>
          <h1>{signup ? 'Join BerreX' : 'Welcome back'}</h1>
          <p>{locked ? 'Sign in to unlock markets, demo trading, AI Analyse and alerts.' : signup ? 'Create a free account to trade in the Demo Arena, get AI analysis and set price alerts.' : 'Sign in to pick up where you left off.'}</p>
        </div>
        <Segmented<Mode> options={[{ id: 'signin', label: 'Sign in' }, { id: 'signup', label: 'Create account' }]} value={mode} onChange={switchMode} />
        <form className="auth-form" onSubmit={e => { e.preventDefault(); void submit(); }} noValidate>
          {signup && <Field label="Your name"><input className="input" autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Alex Morgan" /></Field>}
          <Field label="Email"><input className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@email.com" /></Field>
          <Field label="Password"><PasswordInput value={pw} onChange={setPw} autoComplete={signup ? 'new-password' : 'current-password'} onEnter={() => void submit()} /></Field>
          {signup && <Strength pw={pw} />}
          {signup && <label className="check"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /><i><Icon name="check" size={14} sw={3.2} /></i><span>I agree to the Terms and understand BerreX is for learning and is <b>not financial advice</b>.</span></label>}
          {err && <p className="form-err" role="alert"><Icon name="info" size={16} sw={2.4} />{err}</p>}
          <Button full size="lg" type="submit" disabled={!valid || !!busy}>{busy === 'form' ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</Button>
        </form>
        {onGuest && <button className="guest-btn" onClick={onGuest}>Continue as guest<small>Browse Home and charts only</small></button>}
        <p className="auth-foot">{signup ? 'Already have an account?' : 'New to BerreX?'} <button className="link-btn" onClick={() => switchMode(signup ? 'signin' : 'signup')}>{signup ? 'Sign in' : 'Create account'}</button></p>
      </div>
    </div>
  );
}

/** Page version: pushed from the sign-in prompt, closes itself when done. */
export function AuthPage({ params }: { params?: { mode?: Mode } }) {
  return <AuthView initial={params?.mode ?? 'signin'} locked onBack={() => nav.pop()} onDone={() => nav.popToRoot()} />;
}

/* ───────── "Sign in to continue" prompt for guests ───────── */
export function AuthGateDialog({ params, close }: { params: { feature?: string }; close: () => void }) {
  const go = (mode: Mode) => { nav.closeAllSheets(); window.setTimeout(() => nav.push('auth', { mode }), 320); };
  return (
    <div className="dialog-body center auth-gate">
      <span className="gate-hero" aria-hidden="true"><LogoMark size={84} /><span className="gate-lock"><Icon name="lock" size={20} sw={2.6} /></span></span>
      <h2>Sign in to continue</h2>
      <p>You are browsing as a guest. Guests can view the Home screen and charts. Create a free account to use {params.feature ?? 'this feature'}.</p>
      <div className="gate-perks">
        <span><Icon name="check" size={14} sw={3} /> Demo Arena with $10,000 virtual funds</span>
        <span><Icon name="check" size={14} sw={3} /> AI Analyse, alerts and watchlist</span>
        <span><Icon name="check" size={14} sw={3} /> Wallet, markets and learning</span>
      </div>
      <Button full size="lg" icon="user" onClick={() => go('signin')}>Sign in</Button>
      <Button full size="lg" kind="soft" onClick={() => go('signup')}>Create free account</Button>
      <button className="al-later" onClick={close}>Maybe later</button>
    </div>
  );
}
