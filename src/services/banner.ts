/**
 * Servis tanıma (banner grabbing): açık bir porttaki servisin kendini nasıl
 * tanıttığını okuyup insan tarafından okunabilir bir etikete çevirir.
 * Buradaki işlevler saftır; ağ erişimi yoklayıcılarda (probe) yapılır.
 */

const MAX_LENGTH = 80;

/** HTTP konuşması beklenen portlar; bunlarda kimlik HTTP isteğiyle alınır. */
export const WEB_PORTS: ReadonlySet<number> = new Set([80, 443, 3000, 5000, 8000, 8008, 8080, 8081, 8443, 8888]);

function clip(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > MAX_LENGTH ? `${clean.slice(0, MAX_LENGTH - 1)}…` : clean;
}

/** HTML gövdesinden sayfa başlığını çıkarır. */
export function extractTitle(html: string): string | undefined {
  const match = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
  const title = match?.[1].replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
  return title && title.trim() ? clip(title) : undefined;
}

/** Sunucu başlığı ile sayfa başlığını tek etikette birleştirir. */
export function describeHttp(server: string | null | undefined, body: string): string | undefined {
  const parts = [server?.trim(), extractTitle(body)].filter((part) => part);
  return parts.length > 0 ? clip(parts.join(' · ')) : undefined;
}

/**
 * Ham karşılama metnini yorumlar.
 *  - "SSH-2.0-OpenSSH_8.9p1 Ubuntu-3"  → "OpenSSH 8.9p1 (Ubuntu-3)"
 *  - "220 ProFTPD 1.3.5 Server ready"  → "ProFTPD 1.3.5 Server ready"
 *  - "HTTP/1.1 200 OK\r\nServer: nginx" → "nginx"
 */
export function parseBanner(raw: string): string | undefined {
  const text = raw.replace(/\0/g, '').trim();
  if (!text) return undefined;

  if (text.startsWith('HTTP/')) {
    const [head, ...rest] = text.split(/\r?\n\r?\n/);
    const server = /^server:\s*(.+)$/im.exec(head)?.[1];
    return describeHttp(server, rest.join('\n'));
  }

  const firstLine = text.split(/\r?\n/)[0];

  const ssh = /^SSH-[\d.]+-(\S+)(?:\s+(.+))?$/.exec(firstLine);
  if (ssh) {
    const software = ssh[1].replace(/_/g, ' ');
    return clip(ssh[2] ? `${software} (${ssh[2]})` : software);
  }

  // FTP/SMTP durum kodu ("220 ..."), POP3 ("+OK ..."), IMAP ("* OK ...")
  const greeting = /^(?:\d{3}[ -]|\+OK\s|\*\s+OK\s)(.*)$/i.exec(firstLine);
  if (greeting) return greeting[1].trim() ? clip(greeting[1]) : undefined;

  // İkili (binary) protokol yanıtlarını etiket olarak gösterme.
  const printable = firstLine.replace(/[^\x20-\x7E -￿]/g, '');
  if (printable.length < firstLine.length * 0.8 || printable.trim().length < 3) return undefined;
  return clip(printable);
}
