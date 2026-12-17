import type { PortInfo } from '../types';

/**
 * Bilinen servis portları ve açık bulunduklarında gösterilecek güvenlik notları.
 * Şiddet düzeyi, servisin yerel ağda açık olmasının tipik riskini yansıtır.
 */
const PORTS: PortInfo[] = [
  {
    port: 21,
    service: 'FTP',
    description: 'Dosya aktarımı',
    severity: 'high',
    advice: 'FTP parolaları ve dosyaları şifresiz taşır. SFTP ya da FTPS kullanın.',
  },
  {
    port: 22,
    service: 'SSH',
    description: 'Güvenli uzak kabuk',
    severity: 'low',
    advice: 'Parola yerine anahtar tabanlı giriş kullanın ve root girişini kapatın.',
  },
  {
    port: 23,
    service: 'Telnet',
    description: 'Şifresiz uzak kabuk',
    severity: 'high',
    advice: 'Telnet tüm trafiği açık metin taşır. Kapatıp SSH kullanın.',
  },
  {
    port: 25,
    service: 'SMTP',
    description: 'E-posta gönderimi',
    severity: 'medium',
    advice: 'Açık aktarıcı (open relay) olmadığını doğrulayın.',
  },
  { port: 53, service: 'DNS', description: 'Alan adı çözümleme', severity: 'info' },
  {
    port: 80,
    service: 'HTTP',
    description: 'Web sunucusu',
    severity: 'low',
    advice: 'Yönetim panelleri HTTP üzerinden parolayı şifresiz gönderir. HTTPS tercih edin.',
  },
  { port: 110, service: 'POP3', description: 'E-posta alma', severity: 'medium', advice: 'Şifreli sürümü (995) kullanın.' },
  {
    port: 135,
    service: 'MSRPC',
    description: 'Windows RPC',
    severity: 'medium',
    advice: 'Yalnızca güvenilen ağlarda erişilebilir olmalı.',
  },
  {
    port: 139,
    service: 'NetBIOS',
    description: 'Windows dosya paylaşımı (eski)',
    severity: 'medium',
    advice: 'Kullanılmıyorsa NetBIOS üzerinden paylaşımı kapatın.',
  },
  { port: 143, service: 'IMAP', description: 'E-posta alma', severity: 'medium', advice: 'Şifreli sürümü (993) kullanın.' },
  { port: 443, service: 'HTTPS', description: 'Şifreli web sunucusu', severity: 'info' },
  {
    port: 445,
    service: 'SMB',
    description: 'Windows dosya paylaşımı',
    severity: 'high',
    advice: 'SMBv1 kapalı ve sistem güncel olmalı; paylaşımlar parola korumalı olmalı.',
  },
  { port: 548, service: 'AFP', description: 'Apple dosya paylaşımı', severity: 'low' },
  {
    port: 554,
    service: 'RTSP',
    description: 'Canlı video akışı',
    severity: 'medium',
    advice: 'Ağda yayın yapan bir kamera olabilir. Tanımadığınız bir cihazsa inceleyin.',
  },
  { port: 631, service: 'IPP', description: 'Yazıcı servisi', severity: 'info' },
  { port: 993, service: 'IMAPS', description: 'Şifreli IMAP', severity: 'info' },
  { port: 995, service: 'POP3S', description: 'Şifreli POP3', severity: 'info' },
  {
    port: 1433,
    service: 'MSSQL',
    description: 'Microsoft SQL Server',
    severity: 'high',
    advice: 'Veritabanı portları ağa doğrudan açılmamalı.',
  },
  {
    port: 1883,
    service: 'MQTT',
    description: 'IoT mesajlaşma',
    severity: 'medium',
    advice: 'Kimlik doğrulama ve TLS (8883) etkin olmalı.',
  },
  {
    port: 3306,
    service: 'MySQL',
    description: 'MySQL / MariaDB',
    severity: 'high',
    advice: 'Veritabanı portları ağa doğrudan açılmamalı.',
  },
  {
    port: 3389,
    service: 'RDP',
    description: 'Uzak masaüstü',
    severity: 'high',
    advice: 'RDP kaba kuvvet saldırılarının sık hedefidir. VPN arkasına alın, NLA açın.',
  },
  { port: 5000, service: 'UPnP/AirPlay', description: 'Cihaz servisi', severity: 'info' },
  {
    port: 5432,
    service: 'PostgreSQL',
    description: 'PostgreSQL veritabanı',
    severity: 'high',
    advice: 'Veritabanı portları ağa doğrudan açılmamalı.',
  },
  {
    port: 5900,
    service: 'VNC',
    description: 'Uzak ekran paylaşımı',
    severity: 'high',
    advice: 'VNC zayıf şifreleme kullanır. Güçlü parola ve tünel şart.',
  },
  {
    port: 6379,
    service: 'Redis',
    description: 'Redis veri deposu',
    severity: 'high',
    advice: 'Redis varsayılan olarak parolasızdır; ağa açılmamalı.',
  },
  { port: 7000, service: 'AirPlay', description: 'Apple AirPlay', severity: 'info' },
  {
    port: 8080,
    service: 'HTTP-Alt',
    description: 'Web paneli / vekil sunucu',
    severity: 'low',
    advice: 'Yönetim paneli olabilir. Varsayılan parolayı değiştirin.',
  },
  { port: 8443, service: 'HTTPS-Alt', description: 'Şifreli web paneli', severity: 'info' },
  { port: 9100, service: 'JetDirect', description: 'Ağ yazıcısı', severity: 'low' },
  {
    port: 27017,
    service: 'MongoDB',
    description: 'MongoDB veritabanı',
    severity: 'high',
    advice: 'Kimlik doğrulama etkin olmalı; ağa doğrudan açılmamalı.',
  },
  { port: 62078, service: 'iPhone-Sync', description: 'Apple cihaz eşitleme', severity: 'info' },
];

const BY_PORT = new Map(PORTS.map((info) => [info.port, info]));

export function describePort(port: number): PortInfo {
  return (
    BY_PORT.get(port) ?? {
      port,
      service: 'Bilinmiyor',
      description: 'Tanımlanmamış servis',
      severity: 'info',
    }
  );
}

export interface PortPreset {
  id: string;
  label: string;
  ports: number[];
}

export const PORT_PRESETS: PortPreset[] = [
  { id: 'common', label: 'Yaygın', ports: [21, 22, 23, 53, 80, 139, 443, 445, 3389, 8080] },
  { id: 'web', label: 'Web', ports: [80, 443, 8080, 8443] },
  { id: 'remote', label: 'Uzak erişim', ports: [22, 23, 3389, 5900] },
  { id: 'database', label: 'Veritabanı', ports: [1433, 3306, 5432, 6379, 27017] },
  { id: 'iot', label: 'IoT / Kamera', ports: [80, 554, 1883, 5000, 8080, 9100] },
  { id: 'all', label: 'Tümü', ports: PORTS.map((info) => info.port) },
];

/**
 * Cihaz keşfinde yoklanan portlar. Açık ya da "reddedildi" yanıtı veren
 * her port, cihazın ayakta olduğunu kanıtlar; açık olanlar ayrıca cihaz
 * türünü tahmin etmek için kullanılır.
 */
export const DISCOVERY_PORTS = [80, 443, 22, 445, 53, 554, 7000, 9100, 62078];

/** Sınırlı (HTTP) modda yalnızca web portları anlamlı sonuç verir. */
export const HTTP_DISCOVERY_PORTS = [80, 443, 8080];
