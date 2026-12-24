// Prevajalnik: photo or screenshot → translation → Word.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import '../src/styles.css';
import './style.css';
import { getApiKey, isApiKeyBad, needsActivation, CloudReaderError } from '../src/lib/cloudReader.js';
import { Icon } from '../src/components/ui.jsx';
import { LANGUAGES, translateImage } from './translate.js';
import { fileToBase64 } from './image.js';
import { KeyForm } from './KeyForm.jsx';
import { CameraDialog } from './CameraDialog.jsx';

const LANG_STORAGE = 'prevajalnik.lang';
const isPhone = matchMedia('(pointer: coarse)').matches;
const loadWord = () => import('./word.js');

function savedLanguage() {
  let code;
  try {
    code = localStorage.getItem(LANG_STORAGE);
  } catch {
    /* storage unavailable */
  }
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

function errorText(err) {
  const code = err instanceof CloudReaderError ? err.code : '';
  if (code === 'network') return 'Ni povezave z internetom. Poskusi znova, ko bo spet na voljo.';
  if (code === 'busy') return 'Storitev je trenutno zasedena. Poskusi znova čez nekaj trenutkov.';
  if (code === 'long') return 'Na sliki je preveč besedila za en prevod. Slikaj ga po delih.';
  return 'Prevod ni uspel. Poskusi znova.';
}

/** Phones get the share sheet (Word, Files, mail …), computers a download. */
async function deliver(file) {
  if (isPhone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // closed the share sheet
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

const Upload = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
  </svg>
);

/** Consecutive bullets share one list. */
function Blocks({ blocks }) {
  const out = [];
  for (const { type, text } of blocks) {
    if (type === 'bullet') {
      const last = out.at(-1);
      if (last?.items) last.items.push(text);
      else out.push({ items: [text] });
    } else out.push({ type, text });
  }
  return out.map((b) =>
    b.items ? <ul>{b.items.map((t) => <li>{t}</li>)}</ul> : b.type === 'heading' ? <h3>{b.text}</h3> : <p>{b.text}</p>,
  );
}

function App() {
  const [language, setLanguage] = useState(savedLanguage);
  const [image, setImage] = useState(''); // base64 JPEG
  const [status, setStatus] = useState('idle'); // 'idle' | 'working' | 'done' | 'error'
  const [blocks, setBlocks] = useState([]);
  const [error, setError] = useState('');
  const [askKey, setAskKey] = useState(needsActivation);
  const [camera, setCamera] = useState(false);
  const [exporting, setExporting] = useState(false);
  const cameraInput = useRef();
  const fileInput = useRef();
  const request = useRef(null);

  const fail = (text) => {
    setError(text);
    setStatus('error');
  };

  /** Translates `img`; a newer image or language replaces a request still running. */
  const translate = async (img, lang) => {
    request.current?.abort();
    setBlocks([]);
    setError('');
    if (needsActivation()) {
      setStatus('idle');
      setAskKey(true); // carries on by itself once the key is saved
      return;
    }
    const ctrl = new AbortController();
    request.current = ctrl;
    setStatus('working');
    try {
      const found = await translateImage(img, getApiKey(), lang, { signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      if (!found.length) return fail('Na sliki ni berljivega besedila. Slikaj bližje in brez bleščanja.');
      setBlocks(found);
      setStatus('done');
      loadWord().catch(() => {}); // ready before the button is tapped
    } catch (err) {
      if (ctrl.signal.aborted) return;
      console.error(err);
      if (err.code === 'auth') {
        setStatus('idle');
        setAskKey(true);
      } else fail(errorText(err));
    }
  };

  const useImage = (base64) => {
    setCamera(false);
    setImage(base64);
    translate(base64, language);
  };

  const useFile = async (file) => {
    if (!file) return;
    let base64;
    try {
      base64 = await fileToBase64(file);
    } catch {
      request.current?.abort();
      setImage('');
      setBlocks([]);
      return fail('Te datoteke ni mogoče odpreti kot sliko.');
    }
    useImage(base64);
  };

  const onPick = (e) => {
    const file = e.currentTarget.files[0];
    e.currentTarget.value = ''; // the same file can be picked again
    useFile(file);
  };

  // A print screen can be pasted straight in.
  const useFileRef = useRef(useFile);
  useFileRef.current = useFile;
  useEffect(() => {
    const onPaste = (e) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      useFileRef.current(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const changeLanguage = (e) => {
    const lang = LANGUAGES.find((l) => l.code === e.currentTarget.value);
    setLanguage(lang);
    try {
      localStorage.setItem(LANG_STORAGE, lang.code);
    } catch {
      /* storage unavailable */
    }
    if (image) translate(image, lang);
  };

  const exportWord = async () => {
    setExporting(true);
    setError('');
    try {
      const { makeWordFile } = await loadWord();
      await deliver(await makeWordFile(blocks, language));
    } catch (err) {
      console.error(err);
      setError('Wordove datoteke ni bilo mogoče narediti. Preveri internet in poskusi znova.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div class="screen">
      <header class="topbar">
        <div class="tb-titles">
          <h1>Prevajalnik</h1>
        </div>
        <button class="icon-btn" type="button" aria-label="API ključ" onClick={() => setAskKey(true)}>
          <Icon.gear />
        </button>
      </header>

      <main class="translator">
        {askKey && (
          <KeyForm
            rejected={isApiKeyBad()}
            onSaved={() => {
              setAskKey(false);
              if (image && status !== 'done') translate(image, language);
            }}
            onCancel={needsActivation() ? null : () => setAskKey(false)}
          />
        )}

        <div class="field">
          <label for="lang">Prevedi v</label>
          <select id="lang" class="input" value={language.code} onChange={changeLanguage}>
            {LANGUAGES.map((l) => (
              <option value={l.code} key={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div class="sources">
          <button
            class="btn btn-primary"
            type="button"
            onClick={() => (isPhone ? cameraInput.current.click() : setCamera(true))}
          >
            <Icon.camera />
            Odpri kamero
          </button>
          <button class="btn btn-secondary" type="button" onClick={() => fileInput.current.click()}>
            <Upload />
            Naloži sliko
          </button>
        </div>
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={onPick} />
        {!isPhone && <p class="hint">Print screen lahko tudi prilepiš: Ctrl + V (na Macu Cmd + V).</p>}

        {image && <img class="preview" src={`data:image/jpeg;base64,${image}`} alt="Izbrana slika" />}

        <div aria-live="polite">
          {status === 'working' && (
            <p class="working">
              <span class="spinner" />
              Prevajam …
            </p>
          )}
          {status === 'done' && (
            <section>
              <h2>Prevod</h2>
              <div class="panel-card result" lang={language.code}>
                <Blocks blocks={blocks} />
              </div>
            </section>
          )}
        </div>

        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        {status === 'error' && image && (
          <button class="btn btn-secondary" type="button" onClick={() => translate(image, language)}>
            Poskusi znova
          </button>
        )}
        {status === 'done' && (
          <button class="btn btn-primary" type="button" disabled={exporting} onClick={exportWord}>
            {exporting ? 'Pripravljam …' : 'Izvozi v Word'}
          </button>
        )}
      </main>

      {camera && <CameraDialog onShot={useImage} onClose={() => setCamera(false)} />}
    </div>
  );
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/anini-rajoni/prevajalnik/sw.js').catch(() => {});
}

render(<App />, document.getElementById('app'));
