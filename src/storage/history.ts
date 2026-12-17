import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HistoryEntry, NewHistoryEntry } from '../types';

const STORAGE_KEY = 'netscope.history.v1';
const MAX_ENTRIES = 50;

type Listener = (entries: HistoryEntry[]) => void;

/**
 * Tarama geçmişi deposu. Veriler yalnızca cihazda (AsyncStorage) tutulur;
 * hiçbir tarama sonucu uzak sunucuya gönderilmez.
 */
class HistoryStore {
  private entries: HistoryEntry[] | null = null;
  private listeners = new Set<Listener>();

  async load(): Promise<HistoryEntry[]> {
    if (this.entries) return this.entries;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      this.entries = Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
    } catch {
      this.entries = [];
    }
    return this.entries;
  }

  async add(entry: NewHistoryEntry): Promise<HistoryEntry> {
    const current = await this.load();
    const createdAt = Date.now();
    const saved = {
      ...entry,
      id: `${createdAt}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt,
    } as HistoryEntry;
    await this.commit([saved, ...current].slice(0, MAX_ENTRIES));
    return saved;
  }

  async remove(id: string): Promise<void> {
    const current = await this.load();
    await this.commit(current.filter((entry) => entry.id !== id));
  }

  async clear(): Promise<void> {
    await this.commit([]);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async commit(entries: HistoryEntry[]): Promise<void> {
    this.entries = entries;
    this.listeners.forEach((listener) => listener(entries));
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Depolama dolu/erişilemez olsa da oturum içi geçmiş çalışmaya devam eder.
    }
  }
}

export const historyStore = new HistoryStore();
