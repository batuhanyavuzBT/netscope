import { describePort } from '../data/ports';
import type { Device, Finding, HistoryEntry, Severity } from '../types';
import { deviceKey, displayName, type KnownDeviceMap, needsAttention } from './knownDevices';
import { entryTarget } from './diff';
import { compareSeverity } from './portScanner';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface DeviceRisk {
  device: Device;
  name: string;
  /** Keşif ve (varsa) son port taramasında açık bulunan tüm portlar. */
  openPorts: number[];
  findings: Finding[];
  /** En yüksek bulgu şiddeti; bulgu yoksa `info`. */
  severity: Severity;
}

export interface NetworkSummary {
  cidr: string;
  scannedAt: number;
  deviceCount: number;
  /** Orta ya da yüksek şiddette servis çalıştıran cihaz sayısı. */
  riskyCount: number;
  /** Yeni görülen ve güvenilir olarak işaretlenmemiş cihaz sayısı. */
  newCount: number;
  trustedCount: number;
  /** 0 (kötü) – 100 (iyi) arası ağ güvenlik puanı. */
  score: number;
  grade: Grade;
  devices: DeviceRisk[];
  /** Tüm cihazlardaki bulgular, şiddete göre sıralı. */
  findings: Finding[];
}

const PENALTY: Record<Severity, number> = { high: 15, medium: 7, low: 2, info: 0 };
const NEW_DEVICE_PENALTY = 10;

export function gradeFor(score: number): Grade {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

/**
 * Son ağ keşfini, cihaz başına yapılmış en güncel port taramalarıyla
 * birleştirip ağın genel güvenlik özetini çıkarır. Ağ keşfi yoksa `null`.
 */
export function buildNetworkSummary(
  entries: readonly HistoryEntry[],
  known: KnownDeviceMap,
): NetworkSummary | null {
  const sorted = [...entries].sort((a, b) => b.createdAt - a.createdAt);
  const lan = sorted.find((entry) => entry.type === 'lan');
  if (!lan || lan.type !== 'lan') return null;
  const cidr = entryTarget(lan);

  const devices: DeviceRisk[] = lan.devices.map((device) => {
    const portScan = sorted.find((entry) => entry.type === 'ports' && entryTarget(entry) === device.ip);
    const scannedOpen =
      portScan?.type === 'ports' ? portScan.ports.filter((p) => p.state === 'open').map((p) => p.port) : [];
    const openPorts = [...new Set([...device.openPorts, ...scannedOpen])].sort((a, b) => a - b);

    const record = known[deviceKey(cidr, device.ip)];
    const name = displayName(device, record);
    const findings: Finding[] = openPorts
      .map(describePort)
      .filter((info) => info.advice !== undefined && info.severity !== 'info')
      .map((info) => ({
        severity: info.severity,
        title: `${name} · ${info.service} açık (port ${info.port})`,
        detail: info.advice!,
      }));
    if (needsAttention(device, record)) {
      findings.push({
        severity: 'medium',
        title: `${name} · yeni cihaz (${device.ip})`,
        detail: 'Önceki taramalarda yoktu. Tanıyorsanız güvenilir olarak işaretleyin.',
      });
    }
    findings.sort((a, b) => compareSeverity(a.severity, b.severity));
    return { device, name, openPorts, findings, severity: findings[0]?.severity ?? 'info' };
  });

  const newCount = lan.devices.filter((device) => needsAttention(device, known[deviceKey(cidr, device.ip)])).length;
  const portPenalty = devices
    .flatMap((risk) => risk.openPorts.map(describePort))
    .reduce((sum, info) => sum + (info.advice ? PENALTY[info.severity] : 0), 0);
  const score = Math.max(0, 100 - portPenalty - newCount * NEW_DEVICE_PENALTY);

  return {
    cidr,
    scannedAt: lan.createdAt,
    deviceCount: devices.length,
    riskyCount: devices.filter((risk) => risk.severity === 'high' || risk.severity === 'medium').length,
    newCount,
    trustedCount: lan.devices.filter((device) => known[deviceKey(cidr, device.ip)]?.trusted).length,
    score,
    grade: gradeFor(score),
    devices,
    findings: devices.flatMap((risk) => risk.findings).sort((a, b) => compareSeverity(a.severity, b.severity)),
  };
}
