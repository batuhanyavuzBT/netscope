import { Platform } from 'react-native';

import type { Probe, ProbeResult } from '../../types';
import { describeHttp } from '../banner';

const TLS_PORTS = new Set([443, 8443, 993, 995]);
const MAX_BODY = 16 * 1024;

/**
 * Web servisini HTTP isteğiyle tanır: `Server` başlığı ve sayfa başlığı.
 * Tarayıcıda CORS izni vermeyen sunucuların yanıtı okunamaz (`undefined`).
 */
export async function identifyHttp(
  host: string,
  port: number,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const scheme = TLS_PORTS.has(port) ? 'https' : 'http';
    const response = await fetch(`${scheme}://${host}:${port}/`, { signal: controller.signal });
    const body = (await response.text()).slice(0, MAX_BODY);
    return describeHttp(response.headers.get('server'), body);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Yerel TCP modülü olmayan ortamlar (Expo Go, web) için sınırlı mod.
 *
 * HTTP isteği atar ve sonucu yorumlar:
 *  - yanıt geldi        → port açık (bir web servisi var)
 *  - hızlı hata         → cihaz yanıt verdi ama HTTP konuşmadı: "kapalı" sayılır
 *  - zaman aşımı        → filtreli / cihaz yok
 *
 * HTTP dışı servisler (SSH, SMB...) bu modda "kapalı" görünebilir; arayüz
 * bu sınırı kullanıcıya bildirir.
 */
export const httpProbe: Probe = {
  kind: 'http',
  identify: identifyHttp,
  async check(host, port, timeoutMs, signal): Promise<ProbeResult> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onAbort = () => {
      timedOut = true;
      controller.abort();
    };
    signal?.addEventListener('abort', onAbort);

    const scheme = TLS_PORTS.has(port) ? 'https' : 'http';
    const startedAt = Date.now();
    try {
      await fetch(`${scheme}://${host}:${port}/`, {
        method: 'GET',
        signal: controller.signal,
        // Tarayıcıda CORS başlığı olmayan yanıtlar da "yanıt geldi" sayılsın.
        ...(Platform.OS === 'web' ? { mode: 'no-cors' as const } : null),
      });
      return { host, port, state: 'open', latencyMs: Date.now() - startedAt };
    } catch {
      if (timedOut || signal?.aborted) return { host, port, state: 'filtered' };
      return { host, port, state: 'closed', latencyMs: Date.now() - startedAt };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  },
};
