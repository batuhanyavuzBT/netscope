/** IPv4 adresleri ve alan adları için saf (yan etkisiz) yardımcılar. */

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** "192.168.1.10" → 32 bit işaretsiz tam sayı. Geçersizse `null`. */
export function parseIPv4(input: string): number | null {
  const match = IPV4_RE.exec(input.trim());
  if (!match) return null;
  let value = 0;
  for (let i = 1; i <= 4; i++) {
    const octet = Number(match[i]);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

export function formatIPv4(value: number): string {
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join('.');
}

export function isValidIPv4(input: string): boolean {
  return parseIPv4(input) !== null;
}

function inRange(value: number, base: string, prefix: number): boolean {
  const size = 2 ** (32 - prefix);
  const start = parseIPv4(base)!;
  return value >= start && value < start + size;
}

/** RFC 1918 özel ağları, loopback ve link-local adresleri. */
export function isPrivateIPv4(input: string): boolean {
  const value = parseIPv4(input);
  if (value === null) return false;
  return (
    inRange(value, '10.0.0.0', 8) ||
    inRange(value, '172.16.0.0', 12) ||
    inRange(value, '192.168.0.0', 16) ||
    inRange(value, '127.0.0.0', 8) ||
    inRange(value, '169.254.0.0', 16)
  );
}

export interface Subnet {
  /** Ağ adresi, ör. "192.168.1.0". */
  network: string;
  prefix: number;
  /** CIDR gösterimi, ör. "192.168.1.0/24". */
  cidr: string;
}

/** Bir IP ve önek uzunluğundan ağ bilgisini üretir. */
export function subnetOf(ip: string, prefix = 24): Subnet | null {
  const value = parseIPv4(ip);
  if (value === null || prefix < 0 || prefix > 32) return null;
  const size = 2 ** (32 - prefix);
  const network = formatIPv4(Math.floor(value / size) * size);
  return { network, prefix, cidr: `${network}/${prefix}` };
}

/** "192.168.1.0/24" ya da düz IP ("192.168.1.7" → /24) çözer. */
export function parseCidr(input: string): Subnet | null {
  const [ip, prefixText] = input.trim().split('/');
  const prefix = prefixText === undefined ? 24 : Number(prefixText);
  if (!Number.isInteger(prefix)) return null;
  return subnetOf(ip, prefix);
}

/** Taramanın makul sürede bitmesi için izin verilen en geniş ağ: /22 (1022 adres). */
export const MIN_SCAN_PREFIX = 22;

/** Alt ağdaki kullanılabilir adresler (ağ ve yayın adresleri hariç). */
export function hostsInSubnet(subnet: Subnet): string[] {
  if (subnet.prefix < MIN_SCAN_PREFIX || subnet.prefix > 30) return [];
  const start = parseIPv4(subnet.network)!;
  const size = 2 ** (32 - subnet.prefix);
  const hosts: string[] = [];
  for (let offset = 1; offset < size - 1; offset++) {
    hosts.push(formatIPv4(start + offset));
  }
  return hosts;
}

export function compareIPv4(a: string, b: string): number {
  return (parseIPv4(a) ?? 0) - (parseIPv4(b) ?? 0);
}

/**
 * Kullanıcı girdisini çıplak alan adına indirger:
 * "https://Ornek.com:8443/yol?x=1" → "ornek.com".
 */
export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/^[^@/]*@/, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

export function isValidDomain(input: string): boolean {
  return DOMAIN_RE.test(input);
}

/** "8.8.4.4" → "4.4.8.8.in-addr.arpa" (ters DNS sorgu adı). */
export function reverseDnsName(ip: string): string | null {
  if (!isValidIPv4(ip)) return null;
  return `${ip.trim().split('.').reverse().join('.')}.in-addr.arpa`;
}
