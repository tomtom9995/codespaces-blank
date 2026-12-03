import { t } from '../i18n';
import { deserialize, serialize, type SimState } from '../sim/state';

/**
 * Save codes: the game state as copyable text (backup, moving to another
 * device). Compressed with gzip where the browser supports it, otherwise plain
 * base64. The prefix tells which.
 */
const ZIP = 'RSIMZ:';
const RAW = 'RSIM:';

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const res = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export async function encodeSave(state: SimState): Promise<string> {
  const bytes = new TextEncoder().encode(serialize(state));
  if (typeof CompressionStream !== 'undefined') {
    try {
      return ZIP + toBase64(await pipe(bytes, new CompressionStream('gzip')));
    } catch {
      /* fall back to plain */
    }
  }
  return RAW + toBase64(bytes);
}

/** Reads a save code; throws a German message if it is not a valid save. */
export async function decodeSave(code: string): Promise<SimState> {
  const text = code.replace(/\s+/g, '');
  let json: string;
  try {
    if (text.startsWith(ZIP)) {
      if (typeof DecompressionStream === 'undefined') throw new Error('zip');
      json = new TextDecoder().decode(await pipe(fromBase64(text.slice(ZIP.length)), new DecompressionStream('gzip')));
    } else if (text.startsWith(RAW)) {
      json = new TextDecoder().decode(fromBase64(text.slice(RAW.length)));
    } else if (text.startsWith('{')) {
      json = text;
    } else {
      throw new Error('prefix');
    }
  } catch (e) {
    throw new Error((e as Error).message === 'zip' ? t('Dieser Browser kann den Code nicht entpacken.') : t('Das ist kein gültiger Spielstand-Code.'));
  }
  try {
    const state = deserialize(json);
    if (!state.setup || !Array.isArray(state.objects)) throw new Error('shape');
    return state;
  } catch {
    throw new Error('Der Spielstand ist beschädigt oder zu neu für diese Version.');
  }
}
