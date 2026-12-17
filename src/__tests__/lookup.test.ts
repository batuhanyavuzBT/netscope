import { parseDohResponse } from '../services/dns';
import { assessDomain } from '../services/lookup';
import { parseRdapResponse } from '../services/rdap';
import { buildReport } from '../services/report';
import type { DnsRecord, WhoisInfo } from '../types';

const NOW = Date.parse('2026-12-18T00:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

const record = (type: DnsRecord['type'], value: string): DnsRecord => ({ type, name: 'ornek.com', value, ttl: 300 });
const whois = (overrides: Partial<WhoisInfo>): WhoisInfo => ({
  handle: 'ornek.com',
  statuses: [],
  nameservers: [],
  ...overrides,
});

describe('parseDohResponse', () => {
  it('istenen tipteki kayıtları ayıklar ve sondaki noktayı atar', () => {
    const records = parseDohResponse(
      {
        Status: 0,
        Answer: [
          { name: 'ornek.com.', type: 5, TTL: 60, data: 'cdn.ornek.net.' },
          { name: 'ornek.com.', type: 1, TTL: 120, data: '93.184.216.34' },
        ],
      },
      'A',
    );
    expect(records).toEqual([{ type: 'A', name: 'ornek.com', value: '93.184.216.34', ttl: 120 }]);
  });

  it('parçalı TXT değerlerini birleştirir', () => {
    const [txt] = parseDohResponse(
      { Status: 0, Answer: [{ name: 'ornek.com.', type: 16, TTL: 60, data: '"v=spf1 " "include:_spf.ornek.com -all"' }] },
      'TXT',
    );
    expect(txt.value).toBe('v=spf1 include:_spf.ornek.com -all');
  });

  it('yanıtsız sorguda boş liste döner', () => {
    expect(parseDohResponse({ Status: 3 }, 'A')).toEqual([]);
  });
});

describe('parseRdapResponse', () => {
  it('kayıt firması, tarihler ve ad sunucularını çıkarır', () => {
    const info = parseRdapResponse(
      {
        ldhName: 'ORNEK.COM',
        status: ['client transfer prohibited'],
        events: [
          { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
          { eventAction: 'expiration', eventDate: '2027-08-13T04:00:00Z' },
        ],
        entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', 'Ornek Kayıt A.Ş.']]] }],
        nameservers: [{ ldhName: 'A.NS.ORNEK.COM' }, {}],
      },
      'ornek.com',
    );
    expect(info).toMatchObject({
      handle: 'ornek.com',
      registrar: 'Ornek Kayıt A.Ş.',
      registeredAt: '1995-08-14T04:00:00Z',
      expiresAt: '2027-08-13T04:00:00Z',
      nameservers: ['a.ns.ornek.com'],
    });
  });
});

describe('assessDomain', () => {
  const healthy = [record('A', '1.2.3.4'), record('MX', '10 mail.ornek.com'), record('TXT', 'v=spf1 -all')];
  const dmarc = [record('TXT', 'v=DMARC1; p=reject')];

  it('30 günden yeni alan adını yüksek risk olarak işaretler', () => {
    const findings = assessDomain(healthy, whois({ registeredAt: new Date(NOW - 2 * DAY).toISOString() }), dmarc, NOW);
    expect(findings[0]).toMatchObject({ severity: 'high' });
    expect(findings[0].title).toContain('2 günlük');
  });

  it('yerleşik ve doğru yapılandırılmış alan adında yalnızca bilgi bulgusu verir', () => {
    const findings = assessDomain(healthy, whois({ registeredAt: '2010-01-01T00:00:00Z' }), dmarc, NOW);
    expect(findings.map((f) => f.severity)).toEqual(['info']);
  });

  it('e-posta alan ama SPF/DMARC yayımlamayan alan adını uyarır', () => {
    const findings = assessDomain(
      [record('A', '1.2.3.4'), record('MX', '10 mail.ornek.com')],
      whois({ registeredAt: '2010-01-01T00:00:00Z' }),
      [],
      NOW,
    );
    expect(findings.map((f) => f.title)).toEqual(expect.arrayContaining(['SPF kaydı yok', 'DMARC kaydı yok']));
  });

  it('çözümlenmeyen alan adını ve eksik kayıt bilgisini bildirir', () => {
    const findings = assessDomain([], undefined, [], NOW);
    expect(findings.map((f) => f.title)).toEqual(['DNS kaydı bulunamadı', 'Kayıt bilgisi alınamadı']);
  });

  it('süresi dolmak üzere olan kaydı bildirir', () => {
    const findings = assessDomain(
      healthy,
      whois({ registeredAt: '2010-01-01T00:00:00Z', expiresAt: new Date(NOW + 10 * DAY).toISOString() }),
      dmarc,
      NOW,
    );
    expect(findings.some((f) => f.title.includes('10 gün'))).toBe(true);
  });
});

describe('buildReport', () => {
  it('port taraması için açık portları ve bulguları içeren metin üretir', () => {
    const report = buildReport({
      id: '1',
      type: 'ports',
      createdAt: NOW,
      title: 'Port taraması · 192.168.1.1',
      summary: '2 porttan 1 tanesi açık',
      ports: [
        { host: '192.168.1.1', port: 23, state: 'open', info: { port: 23, service: 'Telnet', description: 'Şifresiz uzak kabuk', severity: 'high' } },
        { host: '192.168.1.1', port: 80, state: 'closed', info: { port: 80, service: 'HTTP', description: 'Web sunucusu', severity: 'low' } },
      ],
      findings: [{ severity: 'high', title: 'Telnet açık (port 23)', detail: 'Kapatın.' }],
    });
    expect(report).toContain('Port taraması · 192.168.1.1');
    expect(report).toContain('23     Telnet');
    expect(report).not.toContain('HTTP —');
    expect(report).toContain('[YÜKSEK] Telnet açık (port 23)');
  });
});
