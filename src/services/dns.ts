import type { DnsRecord, DnsRecordType } from '../types';

/**
 * DNS-over-HTTPS (RFC 8484, JSON biçimi) istemcisi.
 *
 * Mobil uygulamalar UDP/53 üzerinden doğrudan DNS sorgusu atamaz; DoH hem
 * bu kısıtı aşar hem de sorguyu yerel ağdaki dinleyicilerden gizler.
 */
const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';

const TYPE_CODES: Record<number, DnsRecordType> = {
  1: 'A',
  2: 'NS',
  5: 'CNAME',
  12: 'PTR',
  15: 'MX',
  16: 'TXT',
  28: 'AAAA',
};

interface DohAnswer {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

interface DohResponse {
  Status: number;
  Answer?: DohAnswer[];
}

export class LookupError extends Error {}

/** DoH yanıtını uygulamanın kayıt modeline çevirir (bilinmeyen tipler atılır). */
export function parseDohResponse(body: DohResponse, wanted: DnsRecordType): DnsRecord[] {
  return (body.Answer ?? [])
    .filter((answer) => TYPE_CODES[answer.type] === wanted)
    .map((answer) => ({
      type: wanted,
      name: answer.name.replace(/\.$/, ''),
      // TXT değerleri tırnak içinde ve parçalı gelebilir: "v=spf1 " "include:..."
      value: wanted === 'TXT' ? answer.data.replace(/"\s*"/g, '').replace(/^"|"$/g, '') : answer.data.replace(/(?<=\S)\.$/, ''),
      ttl: answer.TTL,
    }));
}

export async function resolveDns(name: string, type: DnsRecordType, signal?: AbortSignal): Promise<DnsRecord[]> {
  const url = `${DOH_ENDPOINT}?name=${encodeURIComponent(name)}&type=${type}`;
  let response: Response;
  try {
    response = await fetch(url, { headers: { accept: 'application/dns-json' }, signal });
  } catch {
    throw new LookupError('DNS sunucusuna ulaşılamadı. İnternet bağlantınızı kontrol edin.');
  }
  if (!response.ok) throw new LookupError(`DNS sorgusu başarısız oldu (HTTP ${response.status}).`);
  return parseDohResponse((await response.json()) as DohResponse, type);
}

/** Birden çok kayıt tipini paralel sorgular; tek tek başarısız olanlar boş döner. */
export async function resolveMany(
  name: string,
  types: readonly DnsRecordType[],
  signal?: AbortSignal,
): Promise<DnsRecord[]> {
  const settled = await Promise.allSettled(types.map((type) => resolveDns(name, type, signal)));
  if (settled.every((result) => result.status === 'rejected')) {
    throw (settled[0] as PromiseRejectedResult).reason;
  }
  return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}
