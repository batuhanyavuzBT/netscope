import type { WhoisInfo } from '../types';

/**
 * RDAP (RFC 9082/9083) istemcisi. RDAP, metin tabanlı WHOIS'in (TCP/43)
 * yerini alan, JSON döndüren HTTPS tabanlı kayıt sorgulama protokolüdür.
 * rdap.org, sorguyu ilgili kayıt operatörüne yönlendiren bir önyükleyicidir.
 */
const RDAP_ENDPOINT = 'https://rdap.org';

interface RdapEntity {
  roles?: string[];
  handle?: string;
  vcardArray?: [string, [string, unknown, string, unknown][]];
}

export interface RdapResponse {
  ldhName?: string;
  name?: string;
  handle?: string;
  country?: string;
  status?: string[];
  events?: { eventAction: string; eventDate: string }[];
  entities?: RdapEntity[];
  nameservers?: { ldhName?: string }[];
}

function eventDate(body: RdapResponse, action: string): string | undefined {
  return body.events?.find((event) => event.eventAction === action)?.eventDate;
}

function registrarName(body: RdapResponse): string | undefined {
  const registrar = body.entities?.find((entity) => entity.roles?.includes('registrar'));
  const fullName = registrar?.vcardArray?.[1]?.find((field) => field[0] === 'fn')?.[3];
  return typeof fullName === 'string' ? fullName : registrar?.handle;
}

export function parseRdapResponse(body: RdapResponse, fallbackHandle: string): WhoisInfo {
  return {
    handle: (body.ldhName ?? body.name ?? body.handle ?? fallbackHandle).toLowerCase(),
    registrar: registrarName(body),
    registeredAt: eventDate(body, 'registration'),
    expiresAt: eventDate(body, 'expiration'),
    updatedAt: eventDate(body, 'last changed'),
    country: body.country,
    statuses: body.status ?? [],
    nameservers: (body.nameservers ?? [])
      .map((server) => server.ldhName?.toLowerCase())
      .filter((name) => name !== undefined),
  };
}

/**
 * Kayıt bilgisini getirir. Her üst düzey alan adı RDAP sunmaz (ör. `.tr`);
 * bu durumda hata fırlatmak yerine `undefined` döner.
 */
export async function fetchWhois(
  kind: 'domain' | 'ip',
  query: string,
  signal?: AbortSignal,
): Promise<WhoisInfo | undefined> {
  try {
    const response = await fetch(`${RDAP_ENDPOINT}/${kind}/${encodeURIComponent(query)}`, {
      headers: { accept: 'application/rdap+json' },
      signal,
    });
    if (!response.ok) return undefined;
    return parseRdapResponse((await response.json()) as RdapResponse, query);
  } catch {
    return undefined;
  }
}
