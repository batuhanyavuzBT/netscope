import type { Finding, HistoryEntry, Severity } from '../types';
import { formatDateTime } from '../utils/format';

const SEVERITY_LABELS: Record<Severity, string> = {
  high: 'YÜKSEK',
  medium: 'ORTA',
  low: 'DÜŞÜK',
  info: 'BİLGİ',
};

export function severityLabel(severity: Severity): string {
  return SEVERITY_LABELS[severity];
}

function findingLines(findings: readonly Finding[]): string[] {
  if (findings.length === 0) return [];
  return ['', 'BULGULAR', ...findings.map((f) => `[${severityLabel(f.severity)}] ${f.title} — ${f.detail}`)];
}

/** Geçmiş kaydını paylaşılabilir düz metin rapora çevirir. */
export function buildReport(entry: HistoryEntry): string {
  const lines = ['NETSCOPE RAPORU', entry.title, `Tarih: ${formatDateTime(entry.createdAt)}`, `Özet: ${entry.summary}`];

  switch (entry.type) {
    case 'lan':
      lines.push('', 'CİHAZLAR');
      for (const device of entry.devices) {
        const ports = device.openPorts.length > 0 ? ` — açık portlar: ${device.openPorts.join(', ')}` : '';
        lines.push(`${device.ip.padEnd(15)} ${device.label}${ports}`);
      }
      break;
    case 'ports':
      lines.push('', 'PORTLAR');
      for (const port of entry.ports.filter((p) => p.state === 'open')) {
        const banner = port.banner ? ` [${port.banner}]` : '';
        lines.push(`${String(port.port).padEnd(6)} ${port.info.service} — ${port.info.description}${banner}`);
      }
      lines.push(...findingLines(entry.findings));
      break;
    case 'lookup': {
      const { records, whois, findings } = entry.result;
      lines.push('', 'DNS KAYITLARI', ...records.map((r) => `${r.type.padEnd(6)} ${r.value}`));
      if (whois) {
        lines.push('', 'KAYIT BİLGİSİ');
        if (whois.registrar) lines.push(`Kayıt firması: ${whois.registrar}`);
        if (whois.registeredAt) lines.push(`Kayıt tarihi: ${whois.registeredAt.slice(0, 10)}`);
        if (whois.expiresAt) lines.push(`Bitiş tarihi: ${whois.expiresAt.slice(0, 10)}`);
      }
      lines.push(...findingLines(findings));
      break;
    }
  }
  return lines.join('\n');
}
