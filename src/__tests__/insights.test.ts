import { describePort } from '../data/ports';
import { describeHttp, extractTitle, parseBanner } from '../services/banner';
import { diffLan, diffPorts, entryTarget, findPrevious, isEmptyLanDiff } from '../services/diff';
import { detectNewDevices, deviceKey, displayName, needsAttention, recordSeen } from '../services/knownDevices';
import { scanPorts } from '../services/portScanner';
import { buildNetworkSummary, gradeFor } from '../services/summary';
import type { Device, HistoryEntry, KnownDevice, PortFinding, PortState, Probe } from '../types';

const CIDR = '192.168.1.0/24';

const device = (ip: string, openPorts: number[] = [], extra: Partial<Device> = {}): Device => ({
  ip,
  kind: 'unknown',
  label: 'Bilinmeyen cihaz',
  openPorts,
  isSelf: false,
  isGateway: false,
  ...extra,
});

const port = (number: number, state: PortState): PortFinding => ({
  host: '192.168.1.10',
  port: number,
  state,
  info: describePort(number),
});

const lanEntry = (id: string, createdAt: number, devices: Device[]): HistoryEntry => ({
  id,
  type: 'lan',
  createdAt,
  title: `Ağ keşfi · ${CIDR}`,
  summary: '',
  cidr: CIDR,
  devices,
});

const portsEntry = (id: string, createdAt: number, host: string, ports: PortFinding[]): HistoryEntry => ({
  id,
  type: 'ports',
  createdAt,
  title: `Port taraması · ${host}`,
  summary: '',
  host,
  ports,
  findings: [],
});

describe('parseBanner', () => {
  it('SSH sürümünü okunur hale getirir', () => {
    expect(parseBanner('SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6\r\n')).toBe('OpenSSH 8.9p1 (Ubuntu-3ubuntu0.6)');
    expect(parseBanner('SSH-2.0-dropbear_2022.83')).toBe('dropbear 2022.83');
  });

  it('FTP/SMTP/POP3/IMAP karşılamalarından durum kodunu atar', () => {
    expect(parseBanner('220 ProFTPD 1.3.5 Server ready\r\n')).toBe('ProFTPD 1.3.5 Server ready');
    expect(parseBanner('220-mail.ornek.com ESMTP Postfix')).toBe('mail.ornek.com ESMTP Postfix');
    expect(parseBanner('+OK Dovecot ready.')).toBe('Dovecot ready.');
    expect(parseBanner('* OK IMAP4rev1 hazır')).toBe('IMAP4rev1 hazır');
  });

  it('HTTP yanıtından sunucu ve sayfa başlığını çıkarır', () => {
    const raw = 'HTTP/1.1 200 OK\r\nServer: nginx/1.24.0\r\nContent-Type: text/html\r\n\r\n<html><title>Modem Paneli</title>';
    expect(parseBanner(raw)).toBe('nginx/1.24.0 · Modem Paneli');
  });

  it('boş ve ikili (binary) yanıtları etiket yapmaz', () => {
    expect(parseBanner('')).toBeUndefined();
    expect(parseBanner('\x00\x00\x00')).toBeUndefined();
    expect(parseBanner('\x16\x03\x01\x02\x00\x01\x00\x01\xfc')).toBeUndefined();
  });

  it('uzun metni kırpar', () => {
    expect(parseBanner(`220 ${'x'.repeat(200)}`)!.length).toBe(80);
  });
});

describe('HTTP tanıma yardımcıları', () => {
  it('sayfa başlığını çıkarır ve HTML varlıklarını çözer', () => {
    expect(extractTitle('<head><TITLE>  Tom &amp; Jerry </TITLE></head>')).toBe('Tom & Jerry');
    expect(extractTitle('<html><body>başlık yok</body></html>')).toBeUndefined();
  });

  it('yalnızca eldeki parçaları birleştirir', () => {
    expect(describeHttp('lighttpd', '')).toBe('lighttpd');
    expect(describeHttp(null, '<title>Yazıcı</title>')).toBe('Yazıcı');
    expect(describeHttp(null, '')).toBeUndefined();
  });
});

describe('scanPorts servis tanıma', () => {
  it('yalnızca açık portlar için kimlik sorar ve sonucu bulguya ekler', async () => {
    const asked: number[] = [];
    const probe: Probe = {
      kind: 'tcp',
      check: async (host, number) => ({ host, port: number, state: number === 22 ? 'open' : 'closed' }),
      identify: async (_host, number) => {
        asked.push(number);
        return 'OpenSSH 9.6';
      },
    };
    const results = await scanPorts({ host: '192.168.1.10', ports: [22, 80], probe });
    expect(asked).toEqual([22]);
    expect(results[0].banner).toBe('OpenSSH 9.6');
    expect(results[1].banner).toBeUndefined();
  });

  it('kimlik okuma hatası taramayı bozmaz', async () => {
    const probe: Probe = {
      kind: 'tcp',
      check: async (host, number) => ({ host, port: number, state: 'open' }),
      identify: async () => {
        throw new Error('bağlantı koptu');
      },
    };
    const [result] = await scanPorts({ host: '192.168.1.10', ports: [22], probe });
    expect(result).toMatchObject({ state: 'open' });
    expect(result.banner).toBeUndefined();
  });
});

describe('tanınan cihazlar', () => {
  it('ilk taramada hiçbir cihazı yeni saymaz', () => {
    expect(detectNewDevices({}, CIDR, ['192.168.1.1', '192.168.1.5'])).toEqual([]);
  });

  it('sonraki taramada yalnızca daha önce görülmemiş IP leri yeni sayar', () => {
    const known = recordSeen({}, CIDR, ['192.168.1.1', '192.168.1.5'], 1000);
    expect(detectNewDevices(known, CIDR, ['192.168.1.1', '192.168.1.5', '192.168.1.77'])).toEqual(['192.168.1.77']);
  });

  it('başka bir alt ağın kaydı bu ağı etkilemez', () => {
    const known = recordSeen({}, '10.0.0.0/24', ['10.0.0.1'], 1000);
    expect(detectNewDevices(known, CIDR, ['192.168.1.1'])).toEqual([]);
  });

  it('yeniden görülen cihazın adını ve güven bilgisini korur', () => {
    const key = deviceKey(CIDR, '192.168.1.5');
    const first = recordSeen({}, CIDR, ['192.168.1.5'], 1000);
    const named = { ...first, [key]: { ...first[key], name: 'Yazıcı', trusted: true } };
    const second = recordSeen(named, CIDR, ['192.168.1.5'], 2000);
    expect(second[key]).toEqual({ key, ip: '192.168.1.5', name: 'Yazıcı', trusted: true, firstSeen: 1000, lastSeen: 2000 });
  });

  it('görünen adı ve uyarı durumunu kayda göre belirler', () => {
    const fresh = device('192.168.1.77', [], { isNew: true });
    const record: KnownDevice = { key: 'k', ip: fresh.ip, name: ' Misafir telefonu ', trusted: true, firstSeen: 0, lastSeen: 0 };
    expect(displayName(fresh, undefined)).toBe('Bilinmeyen cihaz');
    expect(displayName(fresh, record)).toBe('Misafir telefonu');
    expect(needsAttention(fresh, undefined)).toBe(true);
    expect(needsAttention(fresh, record)).toBe(false);
    expect(needsAttention(device('192.168.1.2', [], { isNew: true, isSelf: true }), undefined)).toBe(false);
  });
});

describe('tarama karşılaştırma', () => {
  it('eklenen, kaybolan ve portu değişen cihazları ayırır', () => {
    const diff = diffLan(
      [device('192.168.1.1', [80]), device('192.168.1.5', [22, 80]), device('192.168.1.9')],
      [device('192.168.1.1', [80]), device('192.168.1.5', [80, 445]), device('192.168.1.20')],
    );
    expect(diff.added.map((d) => d.ip)).toEqual(['192.168.1.20']);
    expect(diff.removed.map((d) => d.ip)).toEqual(['192.168.1.9']);
    expect(diff.changed).toEqual([{ ip: '192.168.1.5', opened: [445], closed: [22] }]);
    expect(diff.unchanged).toBe(1);
    expect(isEmptyLanDiff(diff)).toBe(false);
  });

  it('aynı taramalar için boş fark üretir', () => {
    const devices = [device('192.168.1.1', [80])];
    expect(isEmptyLanDiff(diffLan(devices, devices))).toBe(true);
  });

  it('yalnızca iki taramada da yoklanan portları karşılaştırır', () => {
    const diff = diffPorts(
      [port(22, 'open'), port(80, 'closed'), port(443, 'open')],
      [port(22, 'closed'), port(80, 'open'), port(443, 'open'), port(3389, 'open')],
    );
    expect(diff).toEqual({ opened: [80], closed: [22] });
  });

  it('aynı hedefin bir önceki kaydını bulur', () => {
    const oldest = lanEntry('1', 100, []);
    const middle = lanEntry('2', 200, []);
    const other = portsEntry('3', 250, '192.168.1.10', []);
    const latest = lanEntry('4', 300, []);
    const entries = [latest, other, middle, oldest];
    expect(findPrevious(entries, latest)?.id).toBe('2');
    expect(findPrevious(entries, oldest)).toBeUndefined();
    expect(findPrevious(entries, other)).toBeUndefined();
  });

  it('eski kayıtlarda hedefi başlıktan çıkarır', () => {
    expect(entryTarget({ ...lanEntry('1', 1, []), cidr: undefined } as HistoryEntry)).toBe(CIDR);
  });
});

describe('buildNetworkSummary', () => {
  it('ağ keşfi yoksa özet üretmez', () => {
    expect(buildNetworkSummary([portsEntry('1', 1, '192.168.1.10', [])], {})).toBeNull();
  });

  it('temiz ağa tam puan verir', () => {
    const summary = buildNetworkSummary([lanEntry('1', 1, [device('192.168.1.1', [443]), device('192.168.1.2')])], {})!;
    expect(summary).toMatchObject({ deviceCount: 2, riskyCount: 0, newCount: 0, score: 100, grade: 'A' });
    expect(summary.findings).toEqual([]);
  });

  it('keşif ile en güncel port taramasını birleştirip riskleri puanlar', () => {
    const entries = [
      lanEntry('1', 100, [device('192.168.1.1', [80]), device('192.168.1.10', [22])]),
      portsEntry('2', 50, '192.168.1.10', [port(23, 'closed')]), // eski tarama: yok sayılmalı
      portsEntry('3', 200, '192.168.1.10', [port(23, 'open'), port(3389, 'open'), port(443, 'open')]),
    ];
    const summary = buildNetworkSummary(entries, {})!;
    const risky = summary.devices.find((risk) => risk.device.ip === '192.168.1.10')!;

    expect(risky.openPorts).toEqual([22, 23, 443, 3389]);
    expect(risky.severity).toBe('high');
    expect(summary.riskyCount).toBe(1);
    // HTTP(2) + SSH(2) + Telnet(15) + RDP(15) = 34 ceza
    expect(summary.score).toBe(66);
    expect(summary.grade).toBe('C');
    expect(summary.findings[0].severity).toBe('high');
  });

  it('yeni cihazı cezalandırır, güvenilir işaretlenince ceza kalkar ve verilen ad kullanılır', () => {
    const entries = [lanEntry('1', 100, [device('192.168.1.77', [], { isNew: true })])];
    const untrusted = buildNetworkSummary(entries, {})!;
    expect(untrusted).toMatchObject({ newCount: 1, score: 90, riskyCount: 1 });
    expect(untrusted.findings[0].title).toContain('yeni cihaz');

    const key = deviceKey(CIDR, '192.168.1.77');
    const trusted = buildNetworkSummary(entries, {
      [key]: { key, ip: '192.168.1.77', name: 'Tablet', trusted: true, firstSeen: 0, lastSeen: 0 },
    })!;
    expect(trusted).toMatchObject({ newCount: 0, trustedCount: 1, score: 100 });
    expect(trusted.devices[0].name).toBe('Tablet');
  });

  it('puan sıfırın altına inmez', () => {
    const exposed = [21, 23, 445, 1433, 3306, 3389, 5432, 5900, 6379, 27017];
    expect(buildNetworkSummary([lanEntry('1', 1, [device('192.168.1.5', exposed)])], {})!.score).toBe(0);
  });
});

describe('gradeFor', () => {
  it.each([
    [100, 'A'],
    [90, 'A'],
    [89, 'B'],
    [75, 'B'],
    [60, 'C'],
    [40, 'D'],
    [39, 'F'],
  ])('%i puan → %s', (score, grade) => {
    expect(gradeFor(score)).toBe(grade);
  });
});
