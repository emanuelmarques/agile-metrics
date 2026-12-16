import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { browserCommand, secretBoxFor } from '../src/platform.ts';
import { keychainSecretBox, type RunSecurity } from '../src/secrets.ts';

/** Stands in for the macOS "security" tool, so the Keychain logic is tested on any system. */
function fakeKeychain({ locked = false } = {}) {
  const items = new Map<string, string>();
  const calls: { args: string[]; input: string }[] = [];
  const word = (words: string[], flag: string) => words[words.indexOf(flag) + 1];
  const run: RunSecurity = async (args, input = '') => {
    calls.push({ args, input });
    if (locked) return { code: 36, out: '' };
    if (args[0] === 'find-generic-password') {
      const value = items.get(word(args, '-s'));
      return value ? { code: 0, out: `${value}\n` } : { code: 44, out: '' };
    }
    const words = input.trim().split(' ');
    if (args[0] !== '-i' || words[0] !== 'add-generic-password') return { code: 1, out: '' };
    // Like the real tool, adding does not overwrite an item that exists.
    if (!items.has(word(words, '-s'))) items.set(word(words, '-s'), word(words, '-w'));
    return { code: 0, out: '' };
  };
  return { run, items, calls };
}

const token = 'tökén-ção-SECRET-123';

describe('Keychain secret box', () => {
  it('seals and opens a secret', async () => {
    const box = keychainSecretBox({ run: fakeKeychain().run });
    const sealed = await box.seal(token);
    expect(sealed).not.toContain('SECRET');
    expect(Buffer.from(sealed, 'base64').toString()).not.toContain('SECRET');
    expect(await box.open(sealed)).toBe(token);
  });

  it('never hands the token to the Keychain tool, nor the key as an argument', async () => {
    const keychain = fakeKeychain();
    await keychainSecretBox({ run: keychain.run }).seal(token);
    const [key] = [...keychain.items.values()];
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    for (const { args, input } of keychain.calls) {
      expect(args.join(' ')).not.toContain(key);
      expect(`${args.join(' ')} ${input}`).not.toContain('SECRET');
    }
  });

  it('opens after a restart with the key already stored', async () => {
    const keychain = fakeKeychain();
    const sealed = await keychainSecretBox({ run: keychain.run }).seal(token);
    expect(await keychainSecretBox({ run: keychain.run }).open(sealed)).toBe(token);
    expect(keychain.items.size).toBe(1);
  });

  it('agrees on one key when two secrets are sealed at once', async () => {
    const box = keychainSecretBox({ run: fakeKeychain().run });
    const [a, b] = await Promise.all([box.seal('first'), box.seal('second')]);
    expect(await box.open(a)).toBe('first');
    expect(await box.open(b)).toBe('second');
  });

  it('asks for the token again when the key is gone, without making a new one', async () => {
    const sealed = await keychainSecretBox({ run: fakeKeychain().run }).seal(token);
    const empty = fakeKeychain();
    await expect(keychainSecretBox({ run: empty.run }).open(sealed)).rejects.toThrow(/Enter it again/);
    expect(empty.items.size).toBe(0);
  });

  it('writes nothing when the Keychain cannot be read', async () => {
    const keychain = fakeKeychain({ locked: true });
    await expect(keychainSecretBox({ run: keychain.run }).seal(token)).rejects.toThrow(/Keychain/);
    expect(keychain.calls.every((c) => c.args[0] === 'find-generic-password')).toBe(true);
  });
});

describe.skipIf(process.platform !== 'darwin')('macOS Keychain', () => {
  const service = `agile-metrics-test-${randomUUID()}`;
  afterAll(() => {
    try {
      execFileSync('security', ['delete-generic-password', '-s', service], { stdio: 'ignore' });
    } catch {
      // Nothing was stored, so there is nothing to remove.
    }
  });

  it('seals and opens a secret', { timeout: 20_000 }, async () => {
    const sealed = await keychainSecretBox({ service }).seal(token);
    expect(sealed).not.toContain('SECRET');
    expect(await keychainSecretBox({ service }).open(sealed)).toBe(token);
  });
});

describe('platform choices', () => {
  const url = 'http://127.0.0.1:4680';

  it('opens the browser the way each system does', () => {
    expect(browserCommand('win32', url)).toEqual(['cmd', ['/c', 'start', '', url]]);
    expect(browserCommand('darwin', url)).toEqual(['open', [url]]);
  });

  it('says where a token can be saved', async () => {
    await expect(secretBoxFor('linux').seal('x')).rejects.toThrow(/Windows and macOS/);
  });
});
