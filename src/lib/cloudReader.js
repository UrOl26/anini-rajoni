// Reads the people's names (first name + family name) from a mailbox label photo with Claude Haiku (Claude API).
// The image is sent once for reading and is not stored by the app.
// The API key lives only on Ana's phone (localStorage), never in the code.

const API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-haiku-5-5';

// USD per million tokens for prompts up to 100K tokens (Claude Haiku 5.5).
const PRICE_IN = 0.1;
const PRICE_OUT = 0.5;

const KEY_STORAGE = 'anini.apiKey';

export function getApiKey() {
  try {
    return localStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

const OWNER_STORAGE = 'anini.apiKeyOwner';
const BAD_STORAGE = 'anini.apiKeyBad';

/** Saves (or with '' deletes) the key. `owner` is the optional name from the activation code. */
export function setApiKey(key, owner = '') {
  try {
    localStorage.removeItem(BAD_STORAGE);
    if (key) localStorage.setItem(KEY_STORAGE, key);
    else localStorage.removeItem(KEY_STORAGE);
    if (key && owner) localStorage.setItem(OWNER_STORAGE, owner);
    else localStorage.removeItem(OWNER_STORAGE);
  } catch {
    /* storage unavailable */
  }
}

export function getApiKeyOwner() {
  try {
    return localStorage.getItem(OWNER_STORAGE) || '';
  } catch {
    return '';
  }
}

/** True once the API has rejected the saved key (revoked or wrong). Cleared by setApiKey. */
export function isApiKeyBad() {
  try {
    return localStorage.getItem(BAD_STORAGE) === '1';
  } catch {
    return false;
  }
}

function markApiKeyBad() {
  try {
    localStorage.setItem(BAD_STORAGE, '1');
  } catch {
    /* storage unavailable */
  }
}

/** True when the scanner needs (re)activating: no key, or the saved key was rejected. */
export const needsActivation = () => !getApiKey() || isApiKeyBad();

const SYSTEM_PROMPT = `You read name labels on residential mailboxes in Slovenia.
The image shows one mailbox label (printed, handwritten, engraved or embossed metal, stickers, possibly faded or reflective).
Return the PEOPLE on the label, one item per person, as "First name Family name":
- Spelled exactly as on the label, with correct Slovenian/Balkan letters (č, š, ž, ć, đ), in normal capitalisation (Marko Novak, not NOVAK MARKO).
- Always write the first name first, even if the label shows the family name first ("NOVAK Marko" → "Marko Novak").
- Several people sharing a family name become separate items: "Ana in Marko Novak" → ["Ana Novak", "Marko Novak"].
- If only a family name is given, return just the family name: "Družina Novak" → ["Novak"].
- Keep hyphenated double surnames together ("Ana Novak-Kranjc").
- Leave out words such as "družina", "fam.", titles, apartment or house numbers, and company or advertising text.
- At most 5 items.
- If no name is clearly readable, return an empty list. Never guess.`;

const SCHEMA = {
  type: 'object',
  properties: {
    names: { type: 'array', items: { type: 'string' } },
  },
  required: ['names'],
  additionalProperties: false,
};

export class CloudReaderError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'auth' | 'network' | 'busy' | 'other'
  }
}

/** Turns a canvas into base64 JPEG data (without the data: prefix). */
export function canvasToJpegBase64(canvas, quality = 0.8) {
  return canvas.toDataURL('image/jpeg', quality).split(',')[1];
}

/** Sends one image with instructions and a JSON schema; returns { result, stopReason, ms, costUsd }. */
export async function ask(base64Jpeg, apiKey, { system, schema, text, maxTokens = 200, signal }) {
  const t0 = performance.now();
  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        system,
        output_config: { effort: 'low', format: { type: 'json_schema', schema } },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64Jpeg } },
              { type: 'text', text },
            ],
          },
        ],
      }),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new CloudReaderError('network', String(err));
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      markApiKeyBad();
      throw new CloudReaderError('auth', body);
    }
    if (res.status === 429 || res.status === 529 || res.status >= 500)
      throw new CloudReaderError('busy', body);
    throw new CloudReaderError('other', `${res.status} ${body}`);
  }

  const data = await res.json();
  const ms = performance.now() - t0;
  const out = data.content?.find((b) => b.type === 'text')?.text ?? '{}';
  let result = {};
  try {
    result = JSON.parse(out);
  } catch {
    result = {};
  }
  const u = data.usage ?? {};
  const costUsd =
    ((u.input_tokens ?? 0) * PRICE_IN + (u.output_tokens ?? 0) * PRICE_OUT) / 1_000_000;
  return { result, stopReason: data.stop_reason, ms, costUsd };
}

const cleanList = (list, max) =>
  (Array.isArray(list) ? list : [])
    .map((n) => String(n).trim())
    .filter(Boolean)
    .slice(0, max);

/** Reads the people ("Marko Novak", or just "Novak") on one mailbox label. Returns { names, ms, costUsd }. */
export async function readNames(base64Jpeg, apiKey, { signal } = {}) {
  const { result, ms, costUsd } = await ask(base64Jpeg, apiKey, {
    system: SYSTEM_PROMPT,
    schema: SCHEMA,
    text: 'Who is on this mailbox label?',
    signal,
  });
  return { names: cleanList(result.names, 5), ms, costUsd };
}

const LETTER_PROMPT = `You read the recipient on a letter or parcel in Slovenia.
You get a list of the people on this mailbox wall ("First name Family name", or just "Family name").
- "matches": the items FROM THE LIST that fit the recipient. Use the list spelling exactly. An item fits when its family name is the recipient's family name and, if both have a first name, the first names agree. Ignore differences in capital letters, word order, č/š/ž and small misreadings. Empty if none fits.
- "words": every word on the envelope that could be the recipient's family name (not street, town, post code, sender, or words like "ga.", "g.", "družina"), spelled exactly with č, š, ž, in normal capitalisation. Most likely first. At most 8.`;

const LETTER_SCHEMA = {
  type: 'object',
  properties: {
    matches: { type: 'array', items: { type: 'string' } },
    words: { type: 'array', items: { type: 'string' } },
  },
  required: ['matches', 'words'],
  additionalProperties: false,
};

/** Reads the recipient on a letter and matches it to the names on the wall. */
export async function readLetter(base64Jpeg, apiKey, wallNames, { signal } = {}) {
  const { result } = await ask(base64Jpeg, apiKey, {
    system: LETTER_PROMPT,
    schema: LETTER_SCHEMA,
    text: `Names on this wall: ${JSON.stringify(wallNames)}\nWho is this letter for?`,
    maxTokens: 300,
    signal,
  });
  const allowed = new Set(wallNames);
  return {
    matches: cleanList(result.matches, 10).filter((n) => allowed.has(n)),
    words: cleanList(result.words, 8),
  };
}

const ADDRESS_PROMPT = `You read a street address in Slovenia from a house number sign or a letter.
Return it as "<street> <house number>", for example "Celovška cesta 12" or "Trg OF 7a". Use correct č, š, ž and normal capitalisation. Leave out post code, town and names. If an entrance is shown (vhod A), add ", vhod A". If no address is readable, return an empty string.`;

const ADDRESS_SCHEMA = {
  type: 'object',
  properties: { address: { type: 'string' } },
  required: ['address'],
  additionalProperties: false,
};

/** Reads a street address. Returns '' if none was found. */
export async function readAddress(base64Jpeg, apiKey, { signal } = {}) {
  const { result } = await ask(base64Jpeg, apiKey, {
    system: ADDRESS_PROMPT,
    schema: ADDRESS_SCHEMA,
    text: 'What is the address?',
    signal,
  });
  return String(result.address ?? '').trim();
}
