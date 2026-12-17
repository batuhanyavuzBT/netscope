import { NativeModules } from 'react-native';

import type { PortState, Probe, ProbeResult } from '../../types';
import { parseBanner, WEB_PORTS } from '../banner';
import { identifyHttp } from './httpProbe';

type TcpModule = typeof import('react-native-tcp-socket').default;

/**
 * Modül yalnızca gerektiğinde yüklenir; aksi halde yerel karşılığı olmayan
 * ortamlarda içe aktarma anında hata verir. Kütüphane hem `export default`
 * hem `module.exports` kullandığından ikisi de karşılanır.
 */
function loadTcp(): TcpModule {
  const loaded = require('react-native-tcp-socket') as { default?: TcpModule } & TcpModule;
  return loaded.default ?? loaded;
}

/** Yerel TCP modülü yalnızca geliştirme/üretim derlemesinde bulunur (Expo Go'da yoktur). */
export function isTcpAvailable(): boolean {
  return NativeModules.TcpSockets != null;
}

/** Hedefin bağlantıyı etkin olarak reddettiğini gösteren hata kalıpları. */
const REFUSED_RE = /refused|ECONNREFUSED|Connection reset|code=61\b/i;

/** İşletim sistemi hata metninden port durumunu çıkarır. */
export function classifyTcpError(message: string): PortState {
  return REFUSED_RE.test(message) ? 'closed' : 'filtered';
}

/**
 * TCP "connect" taraması: üçlü el sıkışma tamamlanırsa port açıktır,
 * RST gelirse kapalıdır, yanıt gelmezse filtrelidir. Ham paket (SYN)
 * taramasının aksine yetki gerektirmez, bu yüzden mobilde uygulanabilir.
 */
export const tcpProbe: Probe = {
  kind: 'tcp',
  check(host, port, timeoutMs, signal) {
    return new Promise<ProbeResult>((resolve) => {
      if (signal?.aborted) {
        resolve({ host, port, state: 'filtered' });
        return;
      }

      const TcpSocket = loadTcp();
      const startedAt = Date.now();
      let settled = false;

      const finish = (state: PortState) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        socket.destroy();
        resolve({
          host,
          port,
          state,
          latencyMs: state === 'filtered' ? undefined : Date.now() - startedAt,
        });
      };
      const onAbort = () => finish('filtered');

      const socket = TcpSocket.createConnection({ host, port }, () => finish('open'));
      socket.on('error', (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        finish(classifyTcpError(message));
      });
      const timer = setTimeout(() => finish('filtered'), timeoutMs);
      signal?.addEventListener('abort', onAbort);
    });
  },

  /**
   * Web portlarında HTTP isteği atar; diğerlerinde bağlanıp servisin ilk
   * gönderdiği veriyi (SSH, FTP, SMTP gibi protokoller önce konuşur) okur.
   */
  identify(host, port, timeoutMs, signal) {
    if (WEB_PORTS.has(port)) return identifyHttp(host, port, timeoutMs, signal);

    return new Promise<string | undefined>((resolve) => {
      if (signal?.aborted) {
        resolve(undefined);
        return;
      }
      let settled = false;
      const finish = (raw?: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        socket.destroy();
        resolve(raw ? parseBanner(raw) : undefined);
      };
      const onAbort = () => finish();

      const socket = loadTcp().createConnection({ host, port }, () => undefined);
      socket.on('data', (data: unknown) => finish(typeof data === 'string' ? data : String(data)));
      socket.on('error', () => finish());
      socket.on('close', () => finish());
      const timer = setTimeout(() => finish(), timeoutMs);
      signal?.addEventListener('abort', onAbort);
    });
  },
};
