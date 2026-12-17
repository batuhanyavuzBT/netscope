import AsyncStorage from '@react-native-async-storage/async-storage';

import { detectNewDevices, deviceKey, type KnownDeviceMap, recordSeen } from '../services/knownDevices';
import type { KnownDevice } from '../types';

const STORAGE_KEY = 'netscope.devices.v1';

type Listener = (devices: KnownDeviceMap) => void;

/** Tanınan cihazların kalıcı kaydı (yalnızca cihazda saklanır). */
class KnownDeviceStore {
  private devices: Record<string, KnownDevice> | null = null;
  private listeners = new Set<Listener>();

  async load(): Promise<KnownDeviceMap> {
    if (this.devices) return this.devices;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      this.devices = parsed && typeof parsed === 'object' ? (parsed as Record<string, KnownDevice>) : {};
    } catch {
      this.devices = {};
    }
    return this.devices;
  }

  /** Taramayı kayda işler ve bu taramada ilk kez görülen IP'leri döndürür. */
  async recordScan(cidr: string, ips: readonly string[]): Promise<string[]> {
    const current = await this.load();
    const fresh = detectNewDevices(current, cidr, ips);
    await this.commit(recordSeen(current, cidr, ips, Date.now()));
    return fresh;
  }

  async update(cidr: string, ip: string, changes: { name?: string; trusted?: boolean }): Promise<void> {
    const current = await this.load();
    const key = deviceKey(cidr, ip);
    const now = Date.now();
    const existing = current[key] ?? { key, ip, trusted: false, firstSeen: now, lastSeen: now };
    await this.commit({ ...current, [key]: { ...existing, ...changes } });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async commit(devices: Record<string, KnownDevice>): Promise<void> {
    this.devices = devices;
    this.listeners.forEach((listener) => listener(devices));
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(devices));
    } catch {
      // Depolama erişilemezse kayıt oturum boyunca bellekte kalır.
    }
  }
}

export const knownDeviceStore = new KnownDeviceStore();
