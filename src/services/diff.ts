import type { Device, HistoryEntry, PortFinding } from '../types';
import { compareIPv4 } from '../utils/ip';

/** Kaydın hedefi: ağ keşfinde alt ağ, port taramasında IP, sorguda alan adı. */
export function entryTarget(entry: HistoryEntry): string {
  const fromTitle = entry.title.split(' · ')[1] ?? entry.title;
  switch (entry.type) {
    case 'lan':
      return entry.cidr ?? fromTitle;
    case 'ports':
      return entry.host ?? fromTitle;
    case 'lookup':
      return entry.result.query;
  }
}

/** Aynı türde ve aynı hedefe yapılmış bir önceki kaydı bulur. */
export function findPrevious<E extends HistoryEntry>(entries: readonly HistoryEntry[], entry: E): E | undefined {
  const target = entryTarget(entry);
  return entries
    .filter(
      (other): other is E =>
        other.type === entry.type && other.createdAt < entry.createdAt && entryTarget(other) === target,
    )
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

export interface LanDiff {
  /** Önceki taramada olmayan cihazlar. */
  added: Device[];
  /** Önceki taramada olup artık yanıt vermeyen cihazlar. */
  removed: Device[];
  /** İki taramada da olan ama açık portları değişen cihazlar. */
  changed: { ip: string; opened: number[]; closed: number[] }[];
  unchanged: number;
}

export function diffLan(previous: readonly Device[], current: readonly Device[]): LanDiff {
  const before = new Map(previous.map((device) => [device.ip, device]));
  const after = new Map(current.map((device) => [device.ip, device]));
  const diff: LanDiff = { added: [], removed: [], changed: [], unchanged: 0 };

  for (const device of current) {
    const old = before.get(device.ip);
    if (!old) {
      diff.added.push(device);
      continue;
    }
    const opened = device.openPorts.filter((port) => !old.openPorts.includes(port));
    const closed = old.openPorts.filter((port) => !device.openPorts.includes(port));
    if (opened.length > 0 || closed.length > 0) diff.changed.push({ ip: device.ip, opened, closed });
    else diff.unchanged += 1;
  }
  diff.removed = previous.filter((device) => !after.has(device.ip));

  diff.added.sort((a, b) => compareIPv4(a.ip, b.ip));
  diff.removed.sort((a, b) => compareIPv4(a.ip, b.ip));
  return diff;
}

export interface PortDiff {
  /** Önceki taramada kapalı/filtreli olup şimdi açık olan portlar. */
  opened: number[];
  /** Önceki taramada açık olup şimdi açık olmayan portlar. */
  closed: number[];
}

/** Yalnızca iki taramada da yoklanmış portlar karşılaştırılır. */
export function diffPorts(previous: readonly PortFinding[], current: readonly PortFinding[]): PortDiff {
  const before = new Map(previous.map((finding) => [finding.port, finding.state]));
  const diff: PortDiff = { opened: [], closed: [] };
  for (const finding of current) {
    const old = before.get(finding.port);
    if (old === undefined) continue;
    if (finding.state === 'open' && old !== 'open') diff.opened.push(finding.port);
    if (finding.state !== 'open' && old === 'open') diff.closed.push(finding.port);
  }
  return diff;
}

export function isEmptyLanDiff(diff: LanDiff): boolean {
  return diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0;
}
