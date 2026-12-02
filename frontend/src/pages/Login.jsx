import React, { useState } from 'react';
import { Activity, ArrowRight, AlertCircle, CheckCircle2, Eye, EyeOff, Fingerprint, LockKeyhole, Mail, ScanEye, ShieldCheck, UserRound, Loader2 } from 'lucide-react';

const highlights = [
  { icon: ScanEye, title: 'Image-first review', text: 'Quality checks before model output.' },
  { icon: Activity, title: 'Explainable workflow', text: 'Class scores and attention maps in context.' },
  { icon: ShieldCheck, title: 'Human review stays central', text: 'AI suggestions are never a diagnosis.' },
];

async function readApiResponse(response) {
  const body = await response.text();
  let data = {};
  try {
    data = body ? JSON.parse(body) : {};
  } catch {
    throw new Error(`The EMETS backend returned an invalid response (HTTP ${response.status}). Start or restart the backend, then try again.`);
  }
  if (!response.ok) throw new Error(data.detail || `The EMETS request failed (HTTP ${response.status}).`);
  return data;
}

export default function Login({ onLogin, setupRequired = false, resetToken = '', onResetComplete }) {
  const [mode, setMode] = useState(resetToken ? 'reset' : 'login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [needsMailSetup, setNeedsMailSetup] = useState(false);
  const [mailAccount, setMailAccount] = useState('');
  const [mailPassword, setMailPassword] = useState('');
  const [mailHost, setMailHost] = useState('smtp.gmail.com');
  const [mailPort, setMailPort] = useState('587');
  const [mailSSL, setMailSSL] = useState(false);
  const isSignup = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isReset = mode === 'reset';

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setSuccess('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if ((isSignup || isReset) && password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if ((isSignup || isReset) && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const endpoints = {
      login: '/api/auth/login',
      signup: '/api/auth/signup',
      forgot: '/api/auth/forgot-password',
      reset: '/api/auth/reset-password',
    };
    const payload = isSignup
      ? { username, password, recovery_email: email }
      : isForgot
        ? { email }
        : isReset
          ? { token: resetToken, password }
          : { username, password };

    try {
      const response = await fetch(endpoints[mode], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await readApiResponse(response);

      if (mode === 'login' || isSignup) {
        onLogin();
      } else if (isForgot) {
        setSuccess(data.message || 'If that address is linked to an account, a reset link has been sent.');
      } else {
        setSuccess('Password updated. Sign in with your new password.');
        changeMode('login');
        setSuccess('Password updated. Sign in with your new password.');
        onResetComplete?.();
      }
    } catch (err) {
      const message = err.message || 'Unable to connect to the account service.';
      if (isForgot && /SMTP|recovery email is not configured/i.test(message)) {
        setNeedsMailSetup(true);
        setMailAccount(email);
        setError('Set up email delivery on this computer to send the password reset email.');
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleMailSetup = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const setupResponse = await fetch('/api/auth/email-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: mailHost.trim(),
          port: Number(mailPort),
          username: mailAccount.trim(),
          sender: mailAccount.trim(),
          password: mailPassword,
          use_ssl: mailSSL,
          starttls: !mailSSL,
        }),
      });
      await readApiResponse(setupResponse);
      setMailPassword('');

      const resetResponse = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const resetData = await readApiResponse(resetResponse);
      setNeedsMailSetup(false);
      setSuccess(resetData.message || 'If the address matches an account, a one-time reset link has been sent.');
    } catch (err) {
      setError(err.message || 'Unable to connect to Gmail. Check the App Password and try again.');
    } finally {
      setLoading(false);
    }
  };

  const title = isSignup ? 'Create your EMETS account' : isForgot ? 'Recover your account' : isReset ? 'Choose a new password' : 'Sign in to EMETS';
  const subtitle = isSignup
    ? 'Add a recovery email so you can reset your password later.'
    : isForgot
      ? 'Enter the recovery email saved to your account.'
      : isReset
        ? 'Use at least 8 characters for your new password.'
        : 'Use your username and password to continue.';

  return (
    <main className="min-h-screen bg-[#f4f7fb] lg:grid lg:grid-cols-[1.05fr_.95fr]">
      <section className="relative isolate min-h-[320px] overflow-hidden bg-[#0b1733] px-6 py-8 text-white sm:px-10 lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:px-14 lg:py-12 xl:px-20">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_78%_18%,rgba(34,211,238,0.2),transparent_38%),radial-gradient(ellipse_at_15%_90%,rgba(99,102,241,0.3),transparent_45%)]" />
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-300 text-[#0b1733] shadow-lg shadow-cyan-950/30"><Eye className="h-6 w-6" /></div>
          <div><p className="text-lg font-bold tracking-tight">EMETS</p><p className="text-[10px] font-medium uppercase tracking-[0.15em] text-slate-400">Research screening workspace</p></div>
        </div>
        <div className="relative z-10 mt-10 max-w-xl lg:mt-0 lg:py-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-100/20 bg-white/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-cyan-100"><Fingerprint className="h-3.5 w-3.5" /> Secure workspace access</div>
          <h1 className="mt-6 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl xl:text-5xl">A thoughtful workflow for fundus image review.</h1>
          <p className="mt-4 max-w-lg text-sm leading-6 text-slate-300 sm:text-base sm:leading-7">Organize image quality, model suggestions, and visual explanations in one research-focused workspace.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {highlights.map(({ icon: Icon, title: itemTitle, text }) => <div key={itemTitle} className="rounded-xl border border-white/10 bg-white/[0.06] p-3.5 backdrop-blur-sm"><Icon className="h-4 w-4 text-cyan-200" /><p className="mt-2 text-xs font-semibold text-white">{itemTitle}</p><p className="mt-1 text-[10px] leading-4 text-slate-400">{text}</p></div>)}
          </div>
        </div>
        <div className="relative z-10 mt-8 flex items-center gap-2 text-[10px] leading-4 text-slate-400 lg:mt-0"><ShieldCheck className="h-4 w-4 shrink-0 text-cyan-200" /><span>Investigational software. Every model result needs independent clinical review.</span></div>
      </section>

      <section className="flex min-h-[520px] items-center justify-center px-5 py-10 sm:px-10 lg:min-h-screen lg:px-12">
        <div className="w-full max-w-[440px]">
          <div className="mb-7">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-700">{isSignup ? 'Create an account' : isForgot ? 'Password help' : isReset ? 'Account recovery' : setupRequired ? 'First-time access' : 'Welcome back'}</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_18px_60px_-28px_rgba(15,23,42,.28)] sm:p-7">
            {(mode === 'login' || isSignup) && <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{isSignup ? 'Create username' : 'Username'}</span><span className="flex items-center gap-3 rounded-xl border border-slate-300 px-3.5 py-3 transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><UserRound className="h-4 w-4 text-slate-400" /><input autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" placeholder="Your username" /></span></label>}

            {(isSignup || isForgot) && <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{isSignup ? 'Recovery email' : 'Recovery email'}</span><span className="flex items-center gap-3 rounded-xl border border-slate-300 px-3.5 py-3 transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><Mail className="h-4 w-4 text-slate-400" /><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" placeholder="you@example.com" /></span></label>}

            {(mode === 'login' || isSignup || isReset) && <>
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{isSignup ? 'Create password' : isReset ? 'New password' : 'Password'}</span><span className="flex items-center gap-3 rounded-xl border border-slate-300 px-3.5 py-3 transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><LockKeyhole className="h-4 w-4 text-slate-400" /><input type={showPassword ? 'text' : 'password'} autoComplete={isSignup || isReset ? 'new-password' : 'current-password'} required minLength={isSignup || isReset ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" placeholder={isSignup || isReset ? 'At least 8 characters' : 'Your password'} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>
              {(isSignup || isReset) && <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">Confirm password</span><span className="flex items-center gap-3 rounded-xl border border-slate-300 px-3.5 py-3 transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><LockKeyhole className="h-4 w-4 text-slate-400" /><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" placeholder="Re-enter your password" /></span></label>}
            </>}

            {error && <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
            {success && <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-5 text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}

            <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Working…</> : <>{isSignup ? 'Create account' : isForgot ? 'Send reset link' : isReset ? 'Update password' : 'Sign in'} <ArrowRight className="h-4 w-4" /></>}
            </button>
            <p className="text-[10px] leading-4 text-slate-500">{isSignup ? 'The recovery email is used only for password recovery. Passwords are stored as salted hashes.' : isForgot ? 'If the address matches an account, we will send a one-time reset link.' : isReset ? 'Reset links expire after 60 minutes and can be used once.' : 'Your password stays hidden unless you choose Show password.'}</p>
          </form>

          {isForgot && needsMailSetup && <form onSubmit={handleMailSetup} className="mt-4 space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm sm:p-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Set up password recovery email</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">This local workspace has no mail sender yet. Enter your mail account and SMTP password. For Gmail or Google Workspace, use <strong>smtp.gmail.com</strong> and a Google App Password. If your university account does not allow that, use its SMTP settings from IT support.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-semibold text-slate-700">SMTP server</span><input required value={mailHost} onChange={(event) => setMailHost(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder="smtp.gmail.com" /></label>
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">Port</span><input required type="number" min="1" max="65535" value={mailPort} onChange={(event) => setMailPort(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" /></label>
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">Connection security</span><select value={mailSSL ? 'ssl' : 'starttls'} onChange={(event) => { const useSsl = event.target.value === 'ssl'; setMailSSL(useSsl); setMailPort(useSsl ? '465' : '587'); }} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"><option value="starttls">STARTTLS</option><option value="ssl">SSL/TLS</option></select></label>
              <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-semibold text-slate-700">Mail account / SMTP username</span><input type="email" required autoComplete="email" value={mailAccount} onChange={(event) => setMailAccount(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder="you@example.com" /></label>
              <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-semibold text-slate-700">SMTP password / Google App Password</span><input type="password" required autoComplete="new-password" value={mailPassword} onChange={(event) => setMailPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder="Mail provider password" /></label>
            </div>
            <p className="text-[10px] leading-4 text-slate-500">For Google mail, an App Password requires 2-Step Verification. <a href="https://support.google.com/mail/answer/185833?hl=en" target="_blank" rel="noreferrer" className="font-semibold text-blue-700 hover:underline">Google App Password help</a>. The password is sent to the local backend and never shown back to the browser.</p>
            <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">{loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Verifying mail server…</> : <>Verify and send reset link <ArrowRight className="h-4 w-4" /></>}</button>
          </form>}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-2 text-sm text-slate-600">
            {mode === 'login' && <><span>{setupRequired ? 'First time here?' : 'New to EMETS?'}</span><button type="button" onClick={() => changeMode('signup')} className="font-semibold text-blue-700 hover:text-blue-900 hover:underline">Create account</button><span className="px-1 text-slate-300">·</span><button type="button" onClick={() => changeMode('forgot')} className="font-semibold text-blue-700 hover:text-blue-900 hover:underline">Forgot password?</button></>}
            {isSignup && <><span>Already have an account?</span><button type="button" onClick={() => changeMode('login')} className="font-semibold text-blue-700 hover:text-blue-900 hover:underline">Sign in</button></>}
            {(isForgot || isReset) && <button type="button" onClick={() => { changeMode('login'); onResetComplete?.(); }} className="font-semibold text-blue-700 hover:text-blue-900 hover:underline">Back to sign in</button>}
          </div>
          <p className="mt-5 text-center text-[10px] leading-4 text-slate-400">EMETS supports research screening workflows. It does not provide a medical diagnosis.</p>
        </div>
      </section>
    </main>
  );
}
