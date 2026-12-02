import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mail, Save, ShieldCheck, Server } from 'lucide-react';

export default function Account() {
  const [email, setEmail] = useState('');
  const [managedByEnvironment, setManagedByEnvironment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [mailHost, setMailHost] = useState('smtp.gmail.com');
  const [mailPort, setMailPort] = useState('587');
  const [mailUsername, setMailUsername] = useState('');
  const [mailPassword, setMailPassword] = useState('');
  const [mailSender, setMailSender] = useState('');
  const [mailSSL, setMailSSL] = useState(false);
  const [mailConfigured, setMailConfigured] = useState(false);
  const [mailLoading, setMailLoading] = useState(true);
  const [mailSaving, setMailSaving] = useState(false);
  const [mailError, setMailError] = useState('');
  const [mailSuccess, setMailSuccess] = useState('');

  useEffect(() => {
    fetch('/api/auth/recovery-email')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Unable to load account settings.');
        setEmail(data.email || '');
        setManagedByEnvironment(Boolean(data.environment_managed));
      })
      .catch((err) => setError(err.message || 'Unable to connect to the account service.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetch('/api/auth/email-settings')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Unable to load mail settings.');
        setMailHost(data.host || 'smtp.gmail.com');
        setMailPort(String(data.port || 587));
        setMailUsername(data.username || '');
        setMailSender(data.sender || '');
        setMailSSL(Boolean(data.use_ssl));
        setMailConfigured(Boolean(data.configured));
      })
      .catch((err) => setMailError(err.message || 'Unable to connect to the account service.'))
      .finally(() => setMailLoading(false));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const response = await fetch('/api/auth/recovery-email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Unable to save recovery email.');
      setEmail(data.email);
      setSuccess('Recovery email saved. Password reset links will be sent to this address.');
    } catch (err) {
      setError(err.message || 'Unable to connect to the account service.');
    } finally {
      setSaving(false);
    }
  };

  const saveMail = async (event) => {
    event.preventDefault();
    setMailError('');
    setMailSuccess('');
    setMailSaving(true);
    const payload = {
      host: mailHost,
      port: Number(mailPort),
      username: mailUsername,
      sender: mailSender,
      use_ssl: mailSSL,
      starttls: !mailSSL,
    };
    if (mailPassword) payload.password = mailPassword;
    try {
      const response = await fetch('/api/auth/email-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Unable to save mail settings.');
      setMailConfigured(true);
      setMailPassword('');
      setMailSuccess('SMTP connection verified. Password recovery email is ready to send.');
    } catch (err) {
      setMailError(err.message || 'Unable to connect to the mail server. Check the app password and connection settings.');
    } finally {
      setMailSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-700">Account</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">Recovery email</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">Keep this address current so you can reset your EMETS password if you lose access.</p>
      </div>

      <form onSubmit={save} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-blue-900">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
          <p>The recovery address is used only to deliver password reset links. Each link expires after 60 minutes and works once.</p>
        </div>

        {loading ? <div className="flex items-center gap-2 py-3 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading account settings…</div> : (
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Recovery email address</span>
            <span className="flex items-center gap-3 rounded-xl border border-slate-300 px-3.5 py-3 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
              <Mail className="h-4 w-4 text-slate-400" />
              <input type="email" autoComplete="email" required maxLength={320} disabled={managedByEnvironment} value={email} onChange={(event) => setEmail(event.target.value)} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:text-slate-500" placeholder="you@example.com" />
            </span>
          </label>
        )}

        {managedByEnvironment && <p className="text-xs leading-5 text-slate-500">This sign-in is managed by backend environment credentials. Configure its recovery separately in your deployment.</p>}
        {error && <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
        {success && <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}
        {!managedByEnvironment && <button disabled={loading || saving} className="flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{saving ? 'Saving…' : 'Save recovery email'}</button>}
      </form>

      <form onSubmit={saveMail} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><Server className="h-5 w-5 text-blue-700" />Password recovery email delivery</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">Configure the workspace mail sender here. Gmail users need a Google App Password, not their regular Google password.</p>
        </div>
        {mailLoading ? <div className="flex items-center gap-2 py-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading mail settings…</div> : (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold text-slate-700">SMTP host</span><input required value={mailHost} onChange={(e) => setMailHost(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder="smtp.gmail.com" /></label>
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Port</span><input required type="number" min="1" max="65535" value={mailPort} onChange={(e) => setMailPort(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" /></label>
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Connection security</span><select value={mailSSL ? 'ssl' : 'starttls'} onChange={(e) => { const useSsl = e.target.value === 'ssl'; setMailSSL(useSsl); setMailPort(useSsl ? '465' : '587'); }} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"><option value="starttls">STARTTLS (587)</option><option value="ssl">SSL (465)</option></select></label>
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">SMTP username</span><input required type="email" autoComplete="email" value={mailUsername} onChange={(e) => setMailUsername(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder="you@gmail.com" /></label>
            <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Google App Password</span><input type="password" autoComplete="new-password" required={!mailConfigured} value={mailPassword} onChange={(e) => setMailPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder={mailConfigured ? 'Saved on this computer; leave blank to keep' : '16-character app password'} /></label>
            <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold text-slate-700">From address</span><input required type="email" autoComplete="email" value={mailSender} onChange={(e) => setMailSender(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" placeholder="same Gmail address as SMTP username" /></label>
          </div>
        )}
        {mailConfigured && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">Mail sending is configured. The saved password is never returned to the browser.</p>}
        {mailError && <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{mailError}</div>}
        {mailSuccess && <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{mailSuccess}</div>}
        <p className="text-xs leading-5 text-slate-500">Settings are saved in the local backend `.env` file. The SMTP password is only sent to the backend, is never returned to the browser, and is not included in frontend code.</p>
        <button disabled={mailLoading || mailSaving} className="flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">{mailSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{mailSaving ? 'Verifying and saving…' : 'Verify and save mail settings'}</button>
      </form>
    </div>
  );
}
