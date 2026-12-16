import { Icon } from '../components/Icon.tsx';
import { dayToIso, toDay } from '@agile/core';
import { useState, type FormEvent } from 'react';
import { api } from '../api.ts';
import { useApp } from '../state.tsx';

export function Connection({ onSaved }: { onSaved?: () => void }) {
  const { connection, reload, today } = useApp();
  const [siteUrl, setSiteUrl] = useState(connection.siteUrl ?? '');
  const [email, setEmail] = useState(connection.email ?? '');
  const [token, setToken] = useState('');
  const [expiresOn, setExpiresOn] = useState(connection.expiresOn ?? dayToIso(today + 364));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const { userName } = await api.saveConnection({ siteUrl, email, token, expiresOn: expiresOn || null });
      setToken('');
      setMessage({ ok: true, text: `Connected as ${userName}.` });
      await reload();
      onSaved?.();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };

  const remove = async () => {
    if (!confirm('Delete the connection and every synced data set from this computer?')) return;
    await api.deleteConnection();
    localStorage.removeItem('dataSet');
    await reload();
  };

  const daysLeft = connection.expiresOn ? toDay(connection.expiresOn) - today : null;

  return (
    <section className="view narrow">
      <header>
        <h1>Jira connection</h1>
        <p className="subtitle">Your token stays on this computer, encrypted for your user account. The app only reads from Jira.</p>
      </header>
      {daysLeft !== null && daysLeft <= 14 && (
        <p className="warning">{daysLeft < 0 ? 'The token has expired.' : `The token expires in ${daysLeft} days.`} Create a new one and save it here.</p>
      )}
      <ol className="hint">
        <li>
          Open <a href="https://id.atlassian.com/manage-profile/security/api-tokens" target="_blank" rel="noreferrer">API tokens in your Atlassian account</a>.
        </li>
        <li>Choose "Create API token", give it a name and an expiry date, and copy it.</li>
        <li>
          For a scoped token, allow reading: <code>read:jira-work</code>, <code>read:jira-user</code>, and for boards{' '}
          <code>read:board-scope:jira-software</code>, <code>read:board-scope.admin:jira-software</code>, <code>read:project:jira</code>.
        </li>
      </ol>
      <form onSubmit={submit} className="form">
        <label>
          Jira address
          <input required value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} placeholder="https://your-team.atlassian.net" />
        </label>
        <label>
          Email
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </label>
        <label>
          API token
          <input
            type="password"
            required={!connection.configured}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            autoComplete="off"
            placeholder={connection.configured ? `Saved (ends in ${connection.tokenLast4}). Leave empty to keep it.` : ''}
          />
        </label>
        <label>
          Token expiry date (optional)
          <input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />
        </label>
        <div className="row">
          <button type="submit" className="button primary" disabled={busy}><Icon name="check" />{busy ? 'Testing…' : 'Test and save'}</button>
          {connection.configured && (
            <button type="button" className="button danger" onClick={remove}><Icon name="trash" />Delete connection and data</button>
          )}
        </div>
        {message && <p className={message.ok ? 'success' : 'error'} role="status">{message.text}</p>}
      </form>
    </section>
  );
}
