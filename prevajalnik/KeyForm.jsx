import { useState } from 'preact/hooks';
import { setApiKey } from '../src/lib/cloudReader.js';
import { looksLikeKey, verifyKey } from '../src/lib/activation.js';

export function KeyForm({ rejected, onSaved, onCancel }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState(rejected ? 'Shranjeni ključ ne deluje več. Vpiši novega.' : '');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const k = key.trim();
    if (!looksLikeKey(k)) return setError('To ni API ključ. Začne se s sk-ant-.');
    setBusy(true);
    const check = await verifyKey(k); // without internet it is saved and checked on first use
    setBusy(false);
    if (check === 'invalid') return setError('Ključ ne deluje (preklican ali napačen).');
    setApiKey(k);
    onSaved();
  };

  return (
    <form class="panel-card" onSubmit={submit}>
      <div class="field">
        <label for="key">API ključ (Claude)</label>
        <input
          id="key"
          class="input"
          type="password"
          autoComplete="off"
          autoCapitalize="off"
          spellcheck={false}
          placeholder="sk-ant-…"
          value={key}
          onInput={(e) => {
            setKey(e.currentTarget.value);
            setError('');
          }}
        />
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        <p class="hint">Vpišeš ga samo enkrat. Shrani se le na tej napravi.</p>
      </div>
      <div class="key-actions">
        {onCancel && (
          <button class="btn btn-secondary" type="button" onClick={onCancel}>
            Prekliči
          </button>
        )}
        <button class="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Preverjam …' : 'Shrani ključ'}
        </button>
      </div>
    </form>
  );
}
