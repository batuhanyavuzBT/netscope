import { describePort } from '../data/ports';
import type { Finding, PortFinding, Probe, Progress, Severity } from '../types';
import { isPrivateIPv4, isValidIPv4 } from '../utils/ip';
import { runPool } from '../utils/pool';

/** Servis karşılama metnini beklemek için ayrılan süre. */
const BANNER_TIMEOUT_MS = 2000;

export interface PortScanOptions {
  host: string;
  ports: readonly number[];
  probe: Probe;
  timeoutMs?: number;
  concurrency?: number;
  signal?: AbortSignal;
  onResult?: (finding: PortFinding) => void;
  onProgress?: (progress: Progress) => void;
}

/**
 * Hedef doğrulaması. Uygulama bilinçli olarak yalnızca özel (yerel) ağ
 * adreslerini tarar: internetteki üçüncü taraf sistemlere izinsiz port
 * taraması yapılmasını tasarım düzeyinde engeller.
 */
export function validateTarget(input: string): { ok: true; host: string } | { ok: false; error: string } {
  const host = input.trim();
  if (!host) return { ok: false, error: 'Bir IP adresi girin.' };
  if (!isValidIPv4(host)) return { ok: false, error: 'Geçerli bir IPv4 adresi girin (ör. 192.168.1.1).' };
  if (!isPrivateIPv4(host)) {
    return { ok: false, error: 'Yalnızca yerel ağ adresleri taranabilir (10.x, 172.16-31.x, 192.168.x).' };
  }
  return { ok: true, host };
}

/** "22, 80, 8000-8010" → sıralı, tekrarsız port listesi. Geçersiz girdide `null`. */
export function parsePortList(input: string, maxPorts = 1024): number[] | null {
  const ports = new Set<number>();
  for (const part of input.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const match = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/.exec(token);
    if (!match) return null;
    const start = Number(match[1]);
    const end = match[2] === undefined ? start : Number(match[2]);
    if (start < 1 || end > 65535 || start > end) return null;
    for (let port = start; port <= end; port++) {
      ports.add(port);
      if (ports.size > maxPorts) return null;
    }
  }
  return ports.size > 0 ? [...ports].sort((a, b) => a - b) : null;
}

export async function scanPorts(options: PortScanOptions): Promise<PortFinding[]> {
  const { host, ports, probe, signal, onResult, onProgress } = options;
  const timeoutMs = options.timeoutMs ?? 1500;
  const concurrency = options.concurrency ?? 16;
  let done = 0;

  onProgress?.({ done: 0, total: ports.length });

  const findings = await runPool(
    ports,
    concurrency,
    async (port): Promise<PortFinding> => {
      const result = await probe.check(host, port, timeoutMs, signal);
      const finding: PortFinding = { ...result, info: describePort(port) };
      if (result.state === 'open' && probe.identify && !signal?.aborted) {
        const banner = await probe.identify(host, port, BANNER_TIMEOUT_MS, signal).catch(() => undefined);
        if (banner) finding.banner = banner;
      }
      return finding;
    },
    {
      signal,
      onResult: (finding) => {
        done += 1;
        onProgress?.({ done, total: ports.length });
        onResult?.(finding);
      },
    },
  );

  return findings.sort((a, b) => a.port - b.port);
}

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };

export function compareSeverity(a: Severity, b: Severity): number {
  return SEVERITY_ORDER[a] - SEVERITY_ORDER[b];
}

/** Açık portlardan, şiddete göre sıralı güvenlik bulguları üretir. */
export function assessPorts(findings: readonly PortFinding[]): Finding[] {
  const open = findings.filter((finding) => finding.state === 'open');
  if (open.length === 0) {
    return [
      {
        severity: 'info',
        title: 'Açık port bulunamadı',
        detail: 'Taranan portların hiçbiri bağlantı kabul etmedi.',
      },
    ];
  }
  return open
    .filter((finding) => finding.info.advice !== undefined)
    .map((finding) => ({
      severity: finding.info.severity,
      title: `${finding.info.service} açık (port ${finding.port})`,
      detail: finding.info.advice!,
    }))
    .sort((a, b) => compareSeverity(a.severity, b.severity));
}

/** 0 (güvenli) – 100 (yüksek risk) arası özet puan. */
export function riskScore(findings: readonly Finding[]): number {
  const weights: Record<Severity, number> = { high: 30, medium: 15, low: 5, info: 0 };
  return Math.min(100, findings.reduce((sum, finding) => sum + weights[finding.severity], 0));
}
