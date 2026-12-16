import { spawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { join } from 'node:path';

export interface SecretBox {
  seal(plain: string): Promise<string>;
  open(sealed: string): Promise<string>;
}

// The full path, so that it is found whatever the PATH holds and nothing else of that name runs instead.
const POWERSHELL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');

// Secrets travel on stdin, never on the command line, where other processes could read them.
function powershell(script: string, input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(POWERSHELL, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.on('error', () => reject(new Error(`Windows PowerShell could not be started (${POWERSHELL}), so the token cannot be protected.`)));
    child.on('close', (code) => {
      if (code === 0) resolve(out.trim());
      else reject(new Error('Windows could not protect or read the stored token. Enter it again.'));
    });
    child.stdin.end(input);
  });
}

const script = (operation: 'Protect' | 'Unprotect') => `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())
$result = [Security.Cryptography.ProtectedData]::${operation}($bytes, $null, 'CurrentUser')
[Convert]::ToBase64String($result)
`;

/** Windows data protection (DPAPI): only the current Windows user can open what was sealed. */
export function dpapiSecretBox(): SecretBox {
  return {
    seal: (plain) => powershell(script('Protect'), Buffer.from(plain, 'utf8').toString('base64')),
    open: async (sealed) => Buffer.from(await powershell(script('Unprotect'), sealed), 'base64').toString('utf8'),
  };
}

export type RunSecurity = (args: string[], input?: string) => Promise<{ code: number; out: string }>;

const security: RunSecurity = (args, input = '') =>
  new Promise((resolve, reject) => {
    const child = spawn('/usr/bin/security', args);
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.resume();
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, out }));
    // The tool may exit without reading; its exit code is what matters.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });

const ACCOUNT = 'token-key';
const NOT_FOUND = 44;

/**
 * macOS: the token is encrypted with a random key kept in the current user's Keychain, so the token
 * itself is never handed to another program.
 */
export function keychainSecretBox({ run = security, service = 'agile-metrics' } = {}): SecretBox {
  const failed = () => new Error('The macOS Keychain could not protect or read the stored token. Enter it again.');

  const find = async () => {
    const { code, out } = await run(['find-generic-password', '-s', service, '-a', ACCOUNT, '-w']);
    if (code === NOT_FOUND) return null;
    const key = Buffer.from(out.trim(), 'hex');
    if (code !== 0 || key.length !== 32) throw failed();
    return key;
  };

  const findOrCreate = async () => {
    const existing = await find();
    if (existing) return existing;
    // Interactive mode reads the command from stdin, so the key never shows in the process list.
    await run(['-i'], `add-generic-password -s ${service} -a ${ACCOUNT} -w ${randomBytes(32).toString('hex')}\n`);
    // Reading it back confirms it was stored, and picks up a key that another request stored first.
    const stored = await find();
    if (!stored) throw failed();
    return stored;
  };

  // Sealed form: 12 bytes of IV, 16 of authentication tag, then the encrypted text.
  return {
    seal: async (plain) => {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', await findOrCreate(), iv);
      const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
    },
    open: async (sealed) => {
      const key = await find();
      if (!key) throw failed();
      const bytes = Buffer.from(sealed, 'base64');
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12), { authTagLength: 16 });
        decipher.setAuthTag(bytes.subarray(12, 28));
        return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
      } catch {
        throw failed();
      }
    },
  };
}
