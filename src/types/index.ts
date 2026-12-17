/** Uygulama genelinde paylaşılan alan (domain) tipleri. */

/** Bir TCP portunun yoklama sonucu. */
export type PortState =
  /** Bağlantı kuruldu: portta dinleyen bir servis var. */
  | 'open'
  /** Hedef bağlantıyı reddetti (RST): cihaz ayakta ama port kapalı. */
  | 'closed'
  /** Süre doldu: cihaz yok ya da güvenlik duvarı paketi düşürüyor. */
  | 'filtered';

export interface ProbeResult {
  host: string;
  port: number;
  state: PortState;
  /** Yanıt süresi (ms). Zaman aşımında tanımsızdır. */
  latencyMs?: number;
}

/** Tek bir porta bağlantı deneyen strateji. */
export interface Probe {
  /** `tcp`: gerçek soket. `http`: yerel modül yokken kullanılan sınırlı mod. */
  readonly kind: 'tcp' | 'http';
  check(host: string, port: number, timeoutMs: number, signal?: AbortSignal): Promise<ProbeResult>;
  /** Açık bir porttaki servisin kendini tanıttığı metni (banner) okur. */
  identify?(host: string, port: number, timeoutMs: number, signal?: AbortSignal): Promise<string | undefined>;
}

export type DeviceKind =
  | 'gateway'
  | 'self'
  | 'apple'
  | 'windows'
  | 'printer'
  | 'camera'
  | 'media'
  | 'server'
  | 'unknown';

export interface Device {
  ip: string;
  kind: DeviceKind;
  /** Kullanıcıya gösterilen tahmini cihaz etiketi. */
  label: string;
  openPorts: number[];
  /** En hızlı yanıtın süresi (ms). */
  latencyMs?: number;
  isSelf: boolean;
  isGateway: boolean;
  /** Bu alt ağın önceki taramalarında hiç görülmemiş cihaz. */
  isNew?: boolean;
}

/** Kullanıcının adlandırdığı / güvenilir olarak işaretlediği cihaz kaydı. */
export interface KnownDevice {
  /** `${cidr}|${ip}` — MAC adresi okunamadığından kimlik ağ + IP'dir. */
  key: string;
  ip: string;
  name?: string;
  trusted: boolean;
  firstSeen: number;
  lastSeen: number;
}

export type Severity = 'info' | 'low' | 'medium' | 'high';

export interface PortInfo {
  port: number;
  service: string;
  description: string;
  severity: Severity;
  /** Port açıksa kullanıcıya gösterilecek güvenlik notu. */
  advice?: string;
}

export interface PortFinding extends ProbeResult {
  info: PortInfo;
  /** Servisin kendini tanıttığı metin, ör. "OpenSSH 8.9p1". */
  banner?: string;
}

export interface Finding {
  severity: Severity;
  title: string;
  detail: string;
}

export type ScanStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

export interface Progress {
  done: number;
  total: number;
}

export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'NS' | 'TXT' | 'PTR';

export interface DnsRecord {
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
}

export interface WhoisInfo {
  /** Alan adı ya da IP ağı adı. */
  handle: string;
  registrar?: string;
  registeredAt?: string;
  expiresAt?: string;
  updatedAt?: string;
  country?: string;
  statuses: string[];
  nameservers: string[];
}

export interface LookupResult {
  query: string;
  kind: 'domain' | 'ip';
  records: DnsRecord[];
  whois?: WhoisInfo;
  findings: Finding[];
}

export type HistoryEntry =
  | {
      id: string;
      type: 'lan';
      createdAt: number;
      title: string;
      summary: string;
      /** Taranan alt ağ (CIDR). Eski kayıtlarda bulunmayabilir. */
      cidr?: string;
      devices: Device[];
    }
  | {
      id: string;
      type: 'ports';
      createdAt: number;
      title: string;
      summary: string;
      /** Taranan hedef IP. Eski kayıtlarda bulunmayabilir. */
      host?: string;
      ports: PortFinding[];
      findings: Finding[];
    }
  | {
      id: string;
      type: 'lookup';
      createdAt: number;
      title: string;
      summary: string;
      result: LookupResult;
    };

/** `id` ve `createdAt` alanları depo tarafından atanır. */
export type NewHistoryEntry = HistoryEntry extends infer E
  ? E extends HistoryEntry
    ? Omit<E, 'id' | 'createdAt'>
    : never
  : never;
