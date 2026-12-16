/** Addresses look like #/b/<board>/<page>, so that every board can be bookmarked and opened in its own tab. */
export interface Route {
  board: string | null;
  page: string;
}

const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
};

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  const match = /^b\/([^/]+)\/?(.*)$/.exec(path);
  return match ? { board: decode(match[1]), page: match[2] || 'dashboard' } : { board: null, page: path || 'dashboard' };
}

export const boardHash = (board: string, page: string) => `#/b/${encodeURIComponent(board)}/${page}`;

/** Pages that are not about one board. */
export const isGlobal = (page: string) => page === 'setup' || page === 'settings/connection';
