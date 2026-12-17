import type { DnsRecord, Finding, LookupResult, WhoisInfo } from '../types';
import { isValidDomain, isValidIPv4, normalizeDomain, reverseDnsName } from '../utils/ip';
import { LookupError, resolveDns, resolveMany } from './dns';
import { fetchWhois } from './rdap';
import { compareSeverity } from './portScanner';

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(from: number, to: number): number {
  return Math.floor((to - from) / DAY_MS);
}

/**
 * Alan adı için oltalama (phishing) ve e-posta sahteciliği göstergelerini
 * değerlendirir. Yeni kayıtlı alan adları oltalama sitelerinin en güçlü
 * göstergelerinden biridir.
 */
export function assessDomain(
  records: readonly DnsRecord[],
  whois: WhoisInfo | undefined,
  dmarc: readonly DnsRecord[],
  now = Date.now(),
): Finding[] {
  const findings: Finding[] = [];

  if (records.length === 0) {
    findings.push({
      severity: 'medium',
      title: 'DNS kaydı bulunamadı',
      detail: 'Alan adı çözümlenmiyor; yanlış yazılmış ya da kayıtlı olmayabilir.',
    });
  }

  if (whois?.registeredAt) {
    const ageDays = daysBetween(Date.parse(whois.registeredAt), now);
    if (ageDays < 30) {
      findings.push({
        severity: 'high',
        title: `Çok yeni alan adı (${Math.max(ageDays, 0)} günlük)`,
        detail: 'Son 30 günde kaydedilmiş. Oltalama siteleri genellikle yeni alan adları kullanır.',
      });
    } else if (ageDays < 180) {
      findings.push({
        severity: 'medium',
        title: `Yeni alan adı (${ageDays} günlük)`,
        detail: 'Altı aydan kısa süredir kayıtlı. Kimlik bilgisi girmeden önce doğrulayın.',
      });
    } else {
      findings.push({
        severity: 'info',
        title: `Yerleşik alan adı (${Math.floor(ageDays / 365)} yıllık)`,
        detail: 'Alan adı uzun süredir kayıtlı.',
      });
    }
  } else {
    findings.push({
      severity: 'info',
      title: 'Kayıt bilgisi alınamadı',
      detail: 'Bu uzantının kayıt operatörü RDAP hizmeti sunmuyor olabilir.',
    });
  }

  if (whois?.expiresAt) {
    const daysLeft = daysBetween(now, Date.parse(whois.expiresAt));
    if (daysLeft >= 0 && daysLeft < 30) {
      findings.push({
        severity: 'low',
        title: `Kayıt ${daysLeft} gün içinde sona eriyor`,
        detail: 'Süresi dolan alan adları başkaları tarafından devralınabilir.',
      });
    }
  }

  // "0 ." boş MX kaydıdır (RFC 7505): alan adı e-posta kabul etmez.
  const hasMail = records.some((record) => record.type === 'MX' && !/^\d+\s+\.$/.test(record.value));
  const hasSpf = records.some((record) => record.type === 'TXT' && /^v=spf1\b/i.test(record.value));
  const hasDmarc = dmarc.some((record) => /^v=DMARC1\b/i.test(record.value));
  if (hasMail && !hasSpf) {
    findings.push({
      severity: 'medium',
      title: 'SPF kaydı yok',
      detail: 'Bu alan adı adına sahte e-posta gönderilmesi kolaylaşır.',
    });
  }
  if (hasMail && !hasDmarc) {
    findings.push({
      severity: 'low',
      title: 'DMARC kaydı yok',
      detail: 'Alıcı sunucular sahte e-postaları reddetmek için yönlendirilmiyor.',
    });
  }

  return findings.sort((a, b) => compareSeverity(a.severity, b.severity));
}

/** Alan adı ya da IP adresi için DNS + kayıt (WHOIS/RDAP) sorgusu. */
export async function lookup(input: string, signal?: AbortSignal): Promise<LookupResult> {
  const query = normalizeDomain(input);
  if (!query) throw new LookupError('Bir alan adı ya da IP adresi girin.');

  if (isValidIPv4(query)) {
    const [records, whois] = await Promise.all([
      resolveDns(reverseDnsName(query)!, 'PTR', signal).catch(() => []),
      fetchWhois('ip', query, signal),
    ]);
    const findings: Finding[] = [
      whois
        ? {
            severity: 'info',
            title: `Ağ sahibi: ${whois.handle}`,
            detail: whois.country ? `Kayıtlı ülke: ${whois.country}` : 'Ülke bilgisi yayımlanmamış.',
          }
        : { severity: 'info', title: 'Kayıt bilgisi alınamadı', detail: 'Bu adres için RDAP yanıtı yok.' },
    ];
    return { query, kind: 'ip', records, whois, findings };
  }

  if (!isValidDomain(query)) {
    throw new LookupError('Geçerli bir alan adı (ornek.com) ya da IPv4 adresi girin.');
  }

  const [records, dmarc, whois] = await Promise.all([
    resolveMany(query, ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT'], signal),
    resolveDns(`_dmarc.${query}`, 'TXT', signal).catch(() => []),
    fetchWhois('domain', query, signal),
  ]);
  return { query, kind: 'domain', records, whois, findings: assessDomain(records, whois, dmarc) };
}
