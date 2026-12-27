const ORIGIN = 'https://music.youtube.com';
const FALLBACK_CLIENT_VERSION = '1.20260701.01.00';

function getScriptValue(regex: RegExp): string | undefined {
  for (const script of Array.from(document.scripts)) {
    const match = script.textContent?.match(regex);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

function getCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  for (const part of document.cookie.split('; ')) {
    if (part.startsWith(prefix)) {
      return part.slice(prefix.length);
    }
  }
  return undefined;
}

async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function buildAuthHeader(): Promise<string> {
  // YouTube exposes SAPISID (or __Secure-3PAPISID) specifically for SAPISIDHASH CSRF protection
  const sapisid = getCookie('SAPISID') ?? getCookie('__Secure-3PAPISID');
  if (!sapisid) {
    throw new Error(
      'Not signed in to YouTube Music (missing SAPISID session cookie).',
    );
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = await sha1Hex(`${timestamp} ${sapisid} ${ORIGIN}`);
  return `SAPISIDHASH ${timestamp}_${digest}`;
}

/** Sends an authenticated POST request to a YouTube Music InnerTube endpoint */
export async function postYtMusicAuth(
  path: string,
  payload: Record<string, unknown>,
): Promise<unknown> {
  const authHeader = await buildAuthHeader();
  const clientVersion =
    getScriptValue(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) ??
    FALLBACK_CLIENT_VERSION;
  const authUser = getScriptValue(/"SESSION_INDEX":"?(\d+)"?/) ?? '0';

  const response = await fetch(`${ORIGIN}${path}?prettyPrint=false`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
      'X-Origin': ORIGIN,
      'X-Goog-AuthUser': authUser,
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion,
          hl: 'en',
        },
      },
      ...payload,
    }),
  });

  if (!response.ok) {
    throw new Error(`YouTube Music request failed (HTTP ${response.status}).`);
  }

  return response.json();
}