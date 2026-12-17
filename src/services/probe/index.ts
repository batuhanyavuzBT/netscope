import type { Probe } from '../../types';
import { httpProbe } from './httpProbe';
import { isTcpAvailable, tcpProbe } from './tcpProbe';

/**
 * Çalışma ortamına uygun yoklama stratejisini seçer (Strateji deseni).
 * Tarayıcı servisleri yalnızca `Probe` arayüzünü bilir; böylece testlerde
 * sahte bir yoklayıcı verilebilir.
 */
export function getDefaultProbe(): Probe {
  return isTcpAvailable() ? tcpProbe : httpProbe;
}

export { httpProbe, tcpProbe };
