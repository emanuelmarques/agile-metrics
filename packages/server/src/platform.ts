// The few things that differ between Windows and macOS.
import { dpapiSecretBox, keychainSecretBox, type SecretBox } from './secrets.ts';

export function secretBoxFor(platform: NodeJS.Platform): SecretBox {
  if (platform === 'win32') return dpapiSecretBox();
  if (platform === 'darwin') return keychainSecretBox();
  const unsupported = async (): Promise<never> => {
    throw new Error('Saving a Jira token works on Windows and macOS only.');
  };
  return { seal: unsupported, open: unsupported };
}

/** The command that opens an address in the default browser. */
export function browserCommand(platform: NodeJS.Platform, url: string): [string, string[]] {
  if (platform === 'win32') return ['cmd', ['/c', 'start', '', url]];
  return [platform === 'darwin' ? 'open' : 'xdg-open', [url]];
}
