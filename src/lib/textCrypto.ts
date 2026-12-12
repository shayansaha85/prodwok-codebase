const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

export type ToolCategory = 'encoding' | 'encryption' | 'hashing';

export type EncodingMethod =
  | 'base64'
  | 'base32'
  | 'hex'
  | 'base85'
  | 'base58'
  | 'binary'
  | 'ascii'
  | 'url'
  | 'rot13'
  | 'caesar'
  | 'morse'
  | 'utf8';

export type EncryptionMethod = 'aes-gcm';
export type HashMethod = 'sha256' | 'sha512' | 'md5' | 'blake3';

export type TransformMethod = EncodingMethod | EncryptionMethod | HashMethod;

export interface MethodDescriptor {
  id: TransformMethod;
  label: string;
  category: ToolCategory;
  requiresKey?: boolean;
  hasShift?: boolean;
  hint: string;
}

export const CRYPTO_METHODS: readonly MethodDescriptor[] = [
  // Encoding (Reversible, no key)
  { id: 'base64', label: 'Base64', category: 'encoding', hint: 'Standard 64-char ASCII transport encoding' },
  { id: 'base32', label: 'Base32', category: 'encoding', hint: 'Case-insensitive RFC 4648 A-Z / 2-7' },
  { id: 'hex', label: 'Base16 (Hex)', category: 'encoding', hint: 'Hexadecimal byte representation' },
  { id: 'base85', label: 'Base85', category: 'encoding', hint: 'Dense Ascii85 printable representation' },
  { id: 'base58', label: 'Base58', category: 'encoding', hint: 'Bitcoin alphabet without 0/O/I/l ambiguity' },
  { id: 'binary', label: 'Binary', category: 'encoding', hint: 'Space-separated 8-bit binary bytes' },
  { id: 'ascii', label: 'ASCII', category: 'encoding', hint: 'Decimal ASCII codes (0–127)' },
  { id: 'url', label: 'URL', category: 'encoding', hint: 'Percent-encoded URI component' },
  { id: 'rot13', label: 'ROT13', category: 'encoding', hint: 'Symmetric 13-letter substitution' },
  { id: 'caesar', label: 'Caesar Cipher', category: 'encoding', hasShift: true, hint: 'Configurable alphabet shift (1–25)' },
  { id: 'morse', label: 'Morse Code', category: 'encoding', hint: 'ITU dots, dashes, and / word breaks' },
  { id: 'utf8', label: 'UTF-8 Bytes', category: 'encoding', hint: 'Escaped \\xHH UTF-8 byte sequence' },
  // Encryption (Reversible with secret key)
  { id: 'aes-gcm', label: 'AES-256-GCM', category: 'encryption', requiresKey: true, hint: 'Authenticated encryption using PBKDF2 + random salt & IV' },
  // Hashing (One-way digest)
  { id: 'sha256', label: 'SHA-256', category: 'hashing', hint: '256-bit cryptographic digest (Web Crypto)' },
  { id: 'sha512', label: 'SHA-512', category: 'hashing', hint: '512-bit cryptographic digest (Web Crypto)' },
  { id: 'md5', label: 'MD5', category: 'hashing', hint: '128-bit legacy checksum (not for security)' },
  { id: 'blake3', label: 'BLAKE3', category: 'hashing', hint: 'Modern 256-bit fast cryptographic hash' },
];

export const CATEGORY_INFO: Record<ToolCategory, { title: string; badge: string; description: string }> = {
  encoding: {
    title: 'Encoding',
    badge: 'Reversible · No Key',
    description: 'Transforms data format for safe transport or readability. Anyone can decode it—not for secrecy.',
  },
  encryption: {
    title: 'Encryption',
    badge: 'Reversible · Key Required',
    description: 'Protects confidentiality using AES-256-GCM. Output can only be decrypted with the exact passphrase.',
  },
  hashing: {
    title: 'Hashing',
    badge: 'One-Way Digest',
    description: 'Produces a fixed-length fingerprint for integrity verification. Cannot be decoded back to original text.',
  },
};

/* -------------------------------------------------------------------------- */
/* Byte / String Helpers                                                      */
/* -------------------------------------------------------------------------- */
function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(input: string): Uint8Array {
  const cleaned = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 === 1) {
    throw new Error('Invalid Base64 string.');
  }
  const padded = cleaned.padEnd(Math.ceil(cleaned.length / 4) * 4, '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  while (out.length % 8 !== 0) out += '=';
  return out;
}

function decodeBase32(input: string): Uint8Array {
  const clean = input.replace(/\s+/g, '').toUpperCase().replace(/=+$/, '');
  if (!/^[A-Z2-7]*$/.test(clean)) throw new Error('Invalid Base32 characters.');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function encodeBase85(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 4) {
    const chunkLen = Math.min(4, bytes.length - i);
    let val = 0;
    for (let j = 0; j < 4; j++) {
      val = val * 256 + (j < chunkLen ? bytes[i + j] : 0);
    }
    if (chunkLen === 4 && val === 0) {
      out += 'z';
      continue;
    }
    const digits: string[] = new Array(5);
    for (let d = 4; d >= 0; d--) {
      digits[d] = String.fromCharCode((val % 85) + 33);
      val = Math.floor(val / 85);
    }
    out += digits.slice(0, chunkLen + 1).join('');
  }
  return out;
}

function decodeBase85(input: string): Uint8Array {
  const clean = input
    .trim()
    .replace(/^<~/, '')
    .replace(/~>$/, '')
    .replace(/\s+/g, '');
  const out: number[] = [];
  let i = 0;
  while (i < clean.length) {
    if (clean[i] === 'z') {
      out.push(0, 0, 0, 0);
      i++;
      continue;
    }
    const rem = clean.length - i;
    if (rem === 1) throw new Error('Invalid Base85 block length.');
    const take = Math.min(5, rem);
    let val = 0;
    for (let j = 0; j < 5; j++) {
      const code = j < take ? clean.charCodeAt(i + j) : 117; // 'u' padding per Ascii85 spec
      if (code < 33 || code > 117) throw new Error('Invalid Base85 character.');
      val = val * 85 + (code - 33);
    }
    if (val > 0xffffffff) throw new Error('Base85 value overflow.');
    const tuple = [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
    for (let j = 0; j < take - 1; j++) out.push(tuple[j]);
    i += take;
  }
  return new Uint8Array(out);
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let num = 0n;
  for (const b of bytes) num = (num << 8n) | BigInt(b);
  let out = '';
  while (num > 0n) {
    out = BASE58_ALPHABET[Number(num % 58n)] + out;
    num /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = '1' + out;
  }
  return out;
}

function decodeBase58(input: string): Uint8Array {
  const clean = input.trim();
  if (!clean) return new Uint8Array(0);
  let num = 0n;
  for (const ch of clean) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid Base58 character "${ch}".`);
    num = num * 58n + BigInt(idx);
  }
  const hex = num === 0n ? '' : num.toString(16);
  const paddedHex = hex.length % 2 === 1 ? '0' + hex : hex;
  const tail: number[] = [];
  for (let i = 0; i < paddedHex.length; i += 2) {
    tail.push(parseInt(paddedHex.slice(i, i + 2), 16));
  }
  let leadingZeros = 0;
  for (const ch of clean) {
    if (ch !== '1') break;
    leadingZeros++;
  }
  const res = new Uint8Array(leadingZeros + tail.length);
  res.set(tail, leadingZeros);
  return res;
}

const MORSE_MAP: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
  I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
  Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.',
  '-': '-....-', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...',
  ';': '-.-.-.', '=': '-...-', '+': '.-.-.', _: '..--.-', '"': '.-..-.',
  $: '...-..-', '@': '.--.-.', "'": '.----.',
};
const MORSE_REVERSE = Object.fromEntries(Object.entries(MORSE_MAP).map(([k, v]) => [v, k]));

function shiftCaesar(input: string, shift: number): string {
  const s = ((shift % 26) + 26) % 26;
  return input.replace(/[A-Za-z]/g, (ch) => {
    const base = ch >= 'a' ? 97 : 65;
    return String.fromCharCode(((ch.charCodeAt(0) - base + s) % 26) + base);
  });
}

export function runEncoding(
  method: EncodingMethod,
  direction: 'encode' | 'decode',
  input: string,
  shift = 3,
): string {
  if (!input) return '';

  switch (method) {
    case 'base64':
      return direction === 'encode'
        ? bytesToBase64(utf8Encoder.encode(input))
        : utf8Decoder.decode(base64ToBytes(input));

    case 'base32':
      return direction === 'encode'
        ? encodeBase32(utf8Encoder.encode(input))
        : utf8Decoder.decode(decodeBase32(input));

    case 'hex': {
      if (direction === 'encode') {
        return Array.from(utf8Encoder.encode(input))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(' ');
      }
      const hex = input.replace(/\s+/g, '');
      if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
        throw new Error('Invalid Hex string (must be even count of 0-9 / A-F digits).');
      }
      const out = new Uint8Array(hex.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      return utf8Decoder.decode(out);
    }

    case 'base85':
      return direction === 'encode'
        ? encodeBase85(utf8Encoder.encode(input))
        : utf8Decoder.decode(decodeBase85(input));

    case 'base58':
      return direction === 'encode'
        ? encodeBase58(utf8Encoder.encode(input))
        : utf8Decoder.decode(decodeBase58(input));

    case 'binary': {
      if (direction === 'encode') {
        return Array.from(utf8Encoder.encode(input))
          .map((b) => b.toString(2).padStart(8, '0'))
          .join(' ');
      }
      const groups = input.trim().split(/\s+/);
      const bytes = new Uint8Array(
        groups.map((g) => {
          if (!/^[01]{1,8}$/.test(g)) throw new Error(`Invalid binary byte "${g}".`);
          return parseInt(g, 2);
        }),
      );
      return utf8Decoder.decode(bytes);
    }

    case 'ascii': {
      if (direction === 'encode') {
        return Array.from(input)
          .map((ch) => {
            const code = ch.charCodeAt(0);
            if (code > 127) {
              throw new Error(`Character "${ch}" is non-ASCII (>127); use UTF-8 Bytes for Unicode.`);
            }
            return String(code);
          })
          .join(' ');
      }
      const codes = input.trim().split(/[\s,]+/);
      return codes
        .map((c) => {
          if (!/^\d+$/.test(c)) throw new Error(`Invalid ASCII decimal code "${c}".`);
          const n = Number(c);
          if (n < 0 || n > 127) throw new Error(`ASCII code out of range (0–127): ${n}.`);
          return String.fromCharCode(n);
        })
        .join('');
    }

    case 'url':
      try {
        return direction === 'encode' ? encodeURIComponent(input) : decodeURIComponent(input);
      } catch {
        throw new Error('Malformed percent-encoded URL string.');
      }

    case 'rot13':
      return shiftCaesar(input, 13);

    case 'caesar':
      return shiftCaesar(input, direction === 'encode' ? shift : -shift);

    case 'morse': {
      if (direction === 'encode') {
        return input
          .toUpperCase()
          .trim()
          .split(/\s+/)
          .map((word) =>
            Array.from(word)
              .map((ch) => {
                const m = MORSE_MAP[ch];
                if (!m) throw new Error(`No ITU Morse mapping for "${ch}".`);
                return m;
              })
              .join(' '),
          )
          .join(' / ');
      }
      return input
        .trim()
        .split(/\s*\/\s*/)
        .map((word) =>
          word
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((code) => {
              const ch = MORSE_REVERSE[code];
              if (!ch) throw new Error(`Unknown Morse sequence "${code}".`);
              return ch;
            })
            .join(''),
        )
        .join(' ');
    }

    case 'utf8': {
      if (direction === 'encode') {
        return Array.from(utf8Encoder.encode(input))
          .map((b) => `\\x${b.toString(16).padStart(2, '0')}`)
          .join('');
      }
      const cleaned = input.replace(/\\x/gi, ' ').replace(/\s+/g, '');
      if (cleaned.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(cleaned)) {
        throw new Error('Invalid UTF-8 byte sequence (expected \\xHH or hex pairs).');
      }
      const out = new Uint8Array(cleaned.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
      return utf8Decoder.decode(out);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* AES-256-GCM Encryption / Decryption (Web Crypto API)                       */
/* -------------------------------------------------------------------------- */
async function deriveAesKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, usage: KeyUsage[]) {
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    utf8Encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export async function aesEncrypt(plaintext: string, passphrase: string): Promise<string> {
  if (!passphrase) throw new Error('Passphrase is required for AES encryption.');
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const key = await deriveAesKey(passphrase, salt, ['encrypt']);
  const cipher = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      utf8Encoder.encode(plaintext),
    ),
  );
  const packed = new Uint8Array(16 + 12 + cipher.length);
  packed.set(salt, 0);
  packed.set(iv, 16);
  packed.set(cipher, 28);
  return bytesToBase64(packed);
}

export async function aesDecrypt(ciphertextB64: string, passphrase: string): Promise<string> {
  if (!passphrase) throw new Error('Passphrase is required for AES decryption.');
  const packed = base64ToBytes(ciphertextB64);
  if (packed.length < 29) throw new Error('Encrypted payload is too short or corrupted.');
  const salt = new Uint8Array(packed.slice(0, 16));
  const iv = new Uint8Array(packed.slice(16, 28));
  const cipher = new Uint8Array(packed.slice(28));
  const key = await deriveAesKey(passphrase, salt, ['decrypt']);
  try {
    const plain = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return utf8Decoder.decode(new Uint8Array(plain));
  } catch {
    throw new Error('AES decryption failed — verify your passphrase or encrypted payload.');
  }
}

/* -------------------------------------------------------------------------- */
/* Hashing: SHA-256, SHA-512, MD5, BLAKE3                                     */
/* -------------------------------------------------------------------------- */
function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function md5Bytes(bytes: Uint8Array): Uint8Array {
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000);

  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 8) >> 6) * 64 + 64;
  const msg = new Uint8Array(padLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(padLen - 8, bitLen >>> 0, true);
  view.setUint32(padLen - 4, Math.floor(bitLen / 0x100000000), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let off = 0; off < padLen; off += 64) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      const temp = D;
      D = C;
      C = B;
      const sum = (A + F + K[i] + view.getUint32(off + g * 4, true)) >>> 0;
      const rot = (sum << s[i]) | (sum >>> (32 - s[i]));
      B = (B + rot) >>> 0;
      A = temp;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

const BLAKE3_IV = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);
const BLAKE3_PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];

function rotr32(v: number, n: number): number {
  return (v >>> n) | (v << (32 - n));
}

function blake3Compress(
  cv: Uint32Array,
  blockWords: Uint32Array,
  counter: bigint,
  blockLen: number,
  flags: number,
): Uint32Array {
  const s = new Uint32Array(16);
  s.set(cv, 0);
  s.set(BLAKE3_IV.subarray(0, 4), 8);
  s[12] = Number(counter & 0xffffffffn);
  s[13] = Number((counter >> 32n) & 0xffffffffn);
  s[14] = blockLen >>> 0;
  s[15] = flags >>> 0;

  const m = new Uint32Array(blockWords);
  const g = (a: number, b: number, c: number, d: number, mx: number, my: number) => {
    s[a] = (s[a] + s[b] + mx) >>> 0;
    s[d] = rotr32(s[d] ^ s[a], 16);
    s[c] = (s[c] + s[d]) >>> 0;
    s[b] = rotr32(s[b] ^ s[c], 12);
    s[a] = (s[a] + s[b] + my) >>> 0;
    s[d] = rotr32(s[d] ^ s[a], 8);
    s[c] = (s[c] + s[d]) >>> 0;
    s[b] = rotr32(s[b] ^ s[c], 7);
  };

  for (let round = 0; round < 7; round++) {
    g(0, 4, 8, 12, m[0], m[1]);
    g(1, 5, 9, 13, m[2], m[3]);
    g(2, 6, 10, 14, m[4], m[5]);
    g(3, 7, 11, 15, m[6], m[7]);
    g(0, 5, 10, 15, m[8], m[9]);
    g(1, 6, 11, 12, m[10], m[11]);
    g(2, 7, 8, 13, m[12], m[13]);
    g(3, 4, 9, 14, m[14], m[15]);
    if (round < 6) {
      const next = new Uint32Array(16);
      for (let i = 0; i < 16; i++) next[i] = m[BLAKE3_PERM[i]];
      m.set(next);
    }
  }

  for (let i = 0; i < 8; i++) {
    s[i] = (s[i] ^ s[i + 8]) >>> 0;
    s[i + 8] = (s[i + 8] ^ cv[i]) >>> 0;
  }
  return s;
}

function blake3Bytes(input: Uint8Array): Uint8Array {
  const CHUNK_START = 1, CHUNK_END = 2, PARENT = 4, ROOT = 8;
  const readWords = (buf: Uint8Array, offset: number, len: number) => {
    const words = new Uint32Array(16);
    const tmp = new Uint8Array(64);
    tmp.set(buf.subarray(offset, offset + len));
    const dv = new DataView(tmp.buffer);
    for (let i = 0; i < 16; i++) words[i] = dv.getUint32(i * 4, true);
    return words;
  };

  const cvStack: Uint32Array[] = [];
  const totalChunks = Math.max(1, Math.ceil(input.length / 1024));

  const pushCv = (cv: Uint32Array, chunkIdx: number) => {
    let cur = cv;
    let t = chunkIdx;
    while ((t & 1) === 1) {
      const left = cvStack.pop()!;
      const words = new Uint32Array(16);
      words.set(left, 0);
      words.set(cur, 8);
      cur = blake3Compress(BLAKE3_IV, words, 0n, 64, PARENT).subarray(0, 8);
      t >>= 1;
    }
    cvStack.push(cur);
  };

  for (let c = 0; c < totalChunks; c++) {
    const chunkStart = c * 1024;
    const chunkLen = Math.min(1024, Math.max(0, input.length - chunkStart));
    let cv: Uint32Array = BLAKE3_IV.slice();
    const numBlocks = Math.max(1, Math.ceil(chunkLen / 64));

    for (let b = 0; b < numBlocks; b++) {
      const bStart = chunkStart + b * 64;
      const bLen = Math.min(64, Math.max(0, input.length - bStart));
      let flags = 0;
      if (b === 0) flags |= CHUNK_START;
      if (b === numBlocks - 1) flags |= CHUNK_END;
      const words = readWords(input, bStart, bLen);

      if (totalChunks === 1 && b === numBlocks - 1) {
        const outWords = blake3Compress(cv, words, 0n, bLen, flags | ROOT).subarray(0, 8);
        const out = new Uint8Array(32);
        const dv = new DataView(out.buffer);
        for (let i = 0; i < 8; i++) dv.setUint32(i * 4, outWords[i], true);
        return out;
      }
      cv = blake3Compress(cv, words, BigInt(c), bLen, flags).subarray(0, 8);
    }
    pushCv(cv, c);
  }

  let acc = cvStack.pop()!;
  while (cvStack.length > 0) {
    const left = cvStack.pop()!;
    const words = new Uint32Array(16);
    words.set(left, 0);
    words.set(acc, 8);
    const isLast = cvStack.length === 0;
    const res = blake3Compress(BLAKE3_IV, words, 0n, 64, PARENT | (isLast ? ROOT : 0));
    if (isLast) {
      const out = new Uint8Array(32);
      const dv = new DataView(out.buffer);
      for (let i = 0; i < 8; i++) dv.setUint32(i * 4, res[i], true);
      return out;
    }
    acc = res.subarray(0, 8);
  }
  return new Uint8Array(32);
}

export async function computeHash(method: HashMethod, input: string): Promise<string> {
  const bytes = utf8Encoder.encode(input);
  switch (method) {
    case 'sha256':
      return toHex(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)));
    case 'sha512':
      return toHex(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-512', bytes)));
    case 'md5':
      return toHex(md5Bytes(bytes));
    case 'blake3':
      return toHex(blake3Bytes(bytes));
  }
}

/* -------------------------------------------------------------------------- */
/* Number Base Converter (BigInt arbitrary precision, Base 2–36)              */
/* -------------------------------------------------------------------------- */
const BASE_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function parseIntegerInBase(raw: string, base: number): bigint {
  if (base < 2 || base > 36) throw new Error('Base must be between 2 and 36.');
  let s = raw.trim().replace(/[_\s]+/g, '');
  if (!s) throw new Error('Enter a number to convert.');

  let sign = 1n;
  if (s.startsWith('-')) {
    sign = -1n;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  if (base === 2 && /^0b/i.test(s)) s = s.slice(2);
  else if (base === 8 && /^0o/i.test(s)) s = s.slice(2);
  else if (base === 16 && /^0x/i.test(s)) s = s.slice(2);

  if (!s) throw new Error('Enter digits after prefix.');

  let result = 0n;
  const b = BigInt(base);
  for (const ch of s.toUpperCase()) {
    const d = BASE_DIGITS.indexOf(ch);
    if (d < 0 || d >= base) {
      throw new Error(`Invalid digit "${ch}" for Base ${base}.`);
    }
    result = result * b + BigInt(d);
  }
  return sign * result;
}

export function formatIntegerInBase(value: bigint, base: number): string {
  if (base < 2 || base > 36) throw new Error('Base must be between 2 and 36.');
  if (value === 0n) return '0';
  const sign = value < 0n ? '-' : '';
  const str = (value < 0n ? -value : value).toString(base).toUpperCase();
  return sign + str;
}
