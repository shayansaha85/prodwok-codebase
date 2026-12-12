import { describe, expect, it } from 'vitest';
import {
  aesDecrypt,
  aesEncrypt,
  computeHash,
  formatIntegerInBase,
  parseIntegerInBase,
  runEncoding,
} from '@/lib/textCrypto';

describe('textCrypto toolkit', () => {
  it('round-trips all symmetric encodings accurately', () => {
    const sample = 'Hello impstuff! 42';
    for (const method of [
      'base64',
      'base32',
      'hex',
      'base85',
      'base58',
      'binary',
      'ascii',
      'url',
      'rot13',
      'caesar',
      'utf8',
    ] as const) {
      const encoded = runEncoding(method, 'encode', sample, 7);
      const decoded = runEncoding(method, 'decode', encoded, 7);
      expect(decoded).toBe(sample);
    }

    const morse = runEncoding('morse', 'encode', 'SOS 42');
    expect(morse).toBe('... --- ... / ....- ..---');
    expect(runEncoding('morse', 'decode', morse)).toBe('SOS 42');
  });

  it('rejects invalid encoding inputs cleanly', () => {
    expect(() => runEncoding('base64', 'decode', '%%%not-base64%%%')).toThrow();
    expect(() => runEncoding('ascii', 'encode', 'Hi 🚀')).toThrow();
    expect(() => runEncoding('morse', 'decode', '...---...---')).toThrow();
  });

  it('encrypts and decrypts with AES-256-GCM and rejects wrong passphrases', async () => {
    const cipher = await aesEncrypt('Top secret notes 🔐', 'strong-pass');
    expect(cipher).not.toContain('Top secret');
    const plain = await aesDecrypt(cipher, 'strong-pass');
    expect(plain).toBe('Top secret notes 🔐');

    await expect(aesDecrypt(cipher, 'wrong-pass')).rejects.toThrow();
  });

  it('computes exact SHA-256, SHA-512, MD5, and BLAKE3 digests', async () => {
    expect(await computeHash('md5', '')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(await computeHash('md5', 'abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(await computeHash('sha256', 'abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect((await computeHash('sha512', 'abc')).startsWith('ddaf35a193617abacc417349ae204131')).toBe(
      true,
    );
    expect(await computeHash('blake3', '')).toBe(
      'af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262',
    );
    expect(await computeHash('blake3', 'abc')).toBe(
      '6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85',
    );
  });

  it('converts arbitrary-precision signed integers across bases 2–36', () => {
    expect(formatIntegerInBase(parseIntegerInBase('255', 10), 2)).toBe('11111111');
    expect(formatIntegerInBase(parseIntegerInBase('0xFF', 16), 8)).toBe('377');
    expect(formatIntegerInBase(parseIntegerInBase('-1024', 10), 16)).toBe('-400');
    expect(formatIntegerInBase(parseIntegerInBase('Z', 36), 10)).toBe('35');
    expect(() => parseIntegerInBase('19', 8)).toThrow();
  });
});
