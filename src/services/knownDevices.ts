import type { Device, KnownDevice } from '../types';

export type KnownDeviceMap = Readonly<Record<string, KnownDevice>>;

/**
 * Cihaz kimliği. Güncel iOS/Android MAC adresini vermediğinden cihaz,
 * bulunduğu alt ağ ve IP adresiyle tanınır. DHCP adresi değişen bir cihaz
 * bu yüzden "yeni" görünebilir; arayüz bunu kullanıcıya açıklar.
 */
export function deviceKey(cidr: string, ip: string): string {
  return `${cidr}|${ip}`;
}

/**
 * Bu taramada ilk kez görülen IP'ler. Alt ağ daha önce hiç taranmadıysa
 * karşılaştırılacak bir geçmiş olmadığından hiçbir cihaz "yeni" sayılmaz.
 */
export function detectNewDevices(known: KnownDeviceMap, cidr: string, ips: readonly string[]): string[] {
  const prefix = `${cidr}|`;
  const subnetSeenBefore = Object.keys(known).some((key) => key.startsWith(prefix));
  if (!subnetSeenBefore) return [];
  return ips.filter((ip) => known[deviceKey(cidr, ip)] === undefined);
}

/** Taramada görülen cihazları kayda işler; ad ve güven bilgisi korunur. */
export function recordSeen(
  known: KnownDeviceMap,
  cidr: string,
  ips: readonly string[],
  now: number,
): Record<string, KnownDevice> {
  const next: Record<string, KnownDevice> = { ...known };
  for (const ip of ips) {
    const key = deviceKey(cidr, ip);
    const existing = next[key];
    next[key] = existing
      ? { ...existing, lastSeen: now }
      : { key, ip, trusted: false, firstSeen: now, lastSeen: now };
  }
  return next;
}

/** Kullanıcının verdiği ad varsa onu, yoksa tahmini cihaz etiketini döndürür. */
export function displayName(device: Device, known: KnownDevice | undefined): string {
  return known?.name?.trim() || device.label;
}

/** Yeni görülen ve henüz güvenilir olarak işaretlenmemiş cihaz. */
export function needsAttention(device: Device, known: KnownDevice | undefined): boolean {
  return device.isNew === true && !device.isSelf && known?.trusted !== true;
}
