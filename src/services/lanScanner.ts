import { DISCOVERY_PORTS, HTTP_DISCOVERY_PORTS } from '../data/ports';
import type { Device, DeviceKind, Probe, Progress } from '../types';
import { compareIPv4, hostsInSubnet, type Subnet } from '../utils/ip';
import { runPool } from '../utils/pool';

export interface LanScanOptions {
  subnet: Subnet;
  probe: Probe;
  /** Bu cihazın kendi IP adresi (biliniyorsa listede işaretlenir). */
  selfIp?: string;
  timeoutMs?: number;
  /** Aynı anda taranan cihaz sayısı. */
  concurrency?: number;
  signal?: AbortSignal;
  onDevice?: (device: Device) => void;
  onProgress?: (progress: Progress) => void;
}

const KIND_LABELS: Record<DeviceKind, string> = {
  gateway: 'Ağ geçidi / Modem',
  self: 'Bu cihaz',
  apple: 'Apple cihazı',
  windows: 'Windows bilgisayar',
  printer: 'Yazıcı',
  camera: 'IP kamera',
  media: 'Medya cihazı',
  server: 'Sunucu / Bilgisayar',
  unknown: 'Bilinmeyen cihaz',
};

/**
 * Açık portlardan cihaz türünü tahmin eder.
 *
 * Güncel iOS ve Android sürümleri uygulamaların ARP tablosunu okumasına
 * izin vermediğinden MAC/üretici bilgisi alınamaz; bunun yerine servis
 * parmak izi kullanılır.
 */
export function classifyDevice(
  openPorts: readonly number[],
  flags: { isSelf: boolean; isGateway: boolean },
): DeviceKind {
  const has = (port: number) => openPorts.includes(port);
  if (flags.isSelf) return 'self';
  if (flags.isGateway) return 'gateway';
  if (has(62078) || has(7000) || has(548)) return 'apple';
  if (has(554)) return 'camera';
  if (has(9100) || has(631)) return 'printer';
  if (has(445) || has(139) || has(3389)) return 'windows';
  if (has(22)) return 'server';
  if (has(8080) || has(5000)) return 'media';
  if (has(53)) return 'gateway';
  return 'unknown';
}

export function deviceLabel(kind: DeviceKind): string {
  return KIND_LABELS[kind];
}

/**
 * Alt ağdaki her adresi keşif portlarından yoklar. Bir port açık ya da
 * "reddedildi" yanıtı verirse cihaz ayakta kabul edilir.
 */
export async function scanLan(options: LanScanOptions): Promise<Device[]> {
  const { subnet, probe, selfIp, signal, onDevice, onProgress } = options;
  const timeoutMs = options.timeoutMs ?? 800;
  const concurrency = options.concurrency ?? 24;
  const ports = probe.kind === 'tcp' ? DISCOVERY_PORTS : HTTP_DISCOVERY_PORTS;
  const hosts = hostsInSubnet(subnet);
  const gatewayIp = hosts[0];
  let done = 0;

  onProgress?.({ done: 0, total: hosts.length });

  const scanHost = async (ip: string): Promise<Device | null> => {
    const results = await Promise.all(ports.map((port) => probe.check(ip, port, timeoutMs, signal)));
    const answered = results.filter((result) => result.state !== 'filtered');
    const isSelf = ip === selfIp;
    if (answered.length === 0 && !isSelf) return null;

    const openPorts = results.filter((result) => result.state === 'open').map((result) => result.port);
    const latencies = answered.map((result) => result.latencyMs).filter((ms) => ms !== undefined);
    const isGateway = ip === gatewayIp;
    const kind = classifyDevice(openPorts, { isSelf, isGateway });
    return {
      ip,
      kind,
      label: deviceLabel(kind),
      openPorts,
      latencyMs: latencies.length > 0 ? Math.min(...latencies) : undefined,
      isSelf,
      isGateway,
    };
  };

  const found = await runPool(hosts, concurrency, scanHost, {
    signal,
    onResult: (device) => {
      done += 1;
      onProgress?.({ done, total: hosts.length });
      if (device) onDevice?.(device);
    },
  });

  return found.filter((device) => device !== null).sort((a, b) => compareIPv4(a.ip, b.ip));
}
