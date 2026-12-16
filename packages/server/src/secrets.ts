import { spawn } from 'node:child_process';

export interface SecretBox {
  seal(plain: string): Promise<string>;
  open(sealed: string): Promise<string>;
}

// Secrets travel on stdin, never on the command line, where other processes could read them.
function powershell(script: string, input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.on('error', reject);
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
