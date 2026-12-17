import { classifyDevice, scanLan } from '../services/lanScanner';
import { assessPorts, parsePortList, riskScore, scanPorts, validateTarget } from '../services/portScanner';
import { classifyTcpError } from '../services/probe/tcpProbe';
import type { PortState, Probe } from '../types';
import { subnetOf } from '../utils/ip';
import { runPool } from '../utils/pool';

/** Gerçek ağ yerine önceden tanımlı bir "ağ haritası" döndüren sahte yoklayıcı. */
function fakeProbe(network: Record<string, Record<number, PortState>>, kind: Probe['kind'] = 'tcp'): Probe {
  return {
    kind,
    check: async (host, port) => {
      const state = network[host]?.[port] ?? 'filtered';
      return { host, port, state, latencyMs: state === 'filtered' ? undefined : 5 };
    },
  };
}

describe('runPool', () => {
  it('eşzamanlılık sınırını aşmaz ve sırayı korur', async () => {
    let active = 0;
    let peak = 0;
    const results = await runPool([1, 2, 3, 4, 5, 6, 7], 3, async (value) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return value * 2;
    });
    expect(peak).toBe(3);
    expect(results).toEqual([2, 4, 6, 8, 10, 12, 14]);
  });

  it('iptal edilince kalan işleri başlatmaz', async () => {
    const controller = new AbortController();
    const started: number[] = [];
    await runPool(
      [1, 2, 3, 4, 5, 6],
      1,
      async (value) => {
        started.push(value);
        if (value === 2) controller.abort();
        return value;
      },
      { signal: controller.signal },
    );
    expect(started).toEqual([1, 2]);
  });
});

describe('scanLan', () => {
  const subnet = subnetOf('192.168.1.0', 29)!; // .1 – .6

  it('yanıt veren cihazları bulur, sessiz adresleri atlar', async () => {
    const probe = fakeProbe({
      '192.168.1.1': { 80: 'open', 53: 'open' },
      '192.168.1.3': { 22: 'closed' }, // RST: port kapalı ama cihaz ayakta
      '192.168.1.5': { 445: 'open' },
    });
    const progress: number[] = [];
    const devices = await scanLan({ subnet, probe, onProgress: (p) => progress.push(p.done) });

    expect(devices.map((device) => device.ip)).toEqual(['192.168.1.1', '192.168.1.3', '192.168.1.5']);
    expect(devices[0]).toMatchObject({ kind: 'gateway', isGateway: true, openPorts: [80, 53] });
    expect(devices[1]).toMatchObject({ kind: 'unknown', openPorts: [] });
    expect(devices[2]).toMatchObject({ kind: 'windows' });
    expect(progress.at(-1)).toBe(6);
  });

  it('bu cihazı yanıt vermese de listeler', async () => {
    const devices = await scanLan({ subnet, probe: fakeProbe({}), selfIp: '192.168.1.4' });
    expect(devices).toHaveLength(1);
    expect(devices[0]).toMatchObject({ ip: '192.168.1.4', kind: 'self', label: 'Bu cihaz' });
  });

  it('sınırlı modda yalnızca web portlarını yoklar', async () => {
    const seen = new Set<number>();
    const probe: Probe = {
      kind: 'http',
      check: async (host, port) => {
        seen.add(port);
        return { host, port, state: 'filtered' };
      },
    };
    await scanLan({ subnet, probe });
    expect([...seen].sort((a, b) => a - b)).toEqual([80, 443, 8080]);
  });
});

describe('classifyDevice', () => {
  const none = { isSelf: false, isGateway: false };
  it('servis parmak izinden cihaz türünü tahmin eder', () => {
    expect(classifyDevice([62078], none)).toBe('apple');
    expect(classifyDevice([80, 554], none)).toBe('camera');
    expect(classifyDevice([9100], none)).toBe('printer');
    expect(classifyDevice([22], none)).toBe('server');
    expect(classifyDevice([], none)).toBe('unknown');
  });
});

describe('validateTarget', () => {
  it('yerel adresleri kabul eder', () => {
    expect(validateTarget(' 192.168.1.1 ')).toEqual({ ok: true, host: '192.168.1.1' });
  });

  it('genel internet adreslerini ve alan adlarını reddeder', () => {
    expect(validateTarget('8.8.8.8').ok).toBe(false);
    expect(validateTarget('ornek.com').ok).toBe(false);
    expect(validateTarget('').ok).toBe(false);
  });
});

describe('parsePortList', () => {
  it('tekil portları ve aralıkları çözer', () => {
    expect(parsePortList('443, 22, 8000-8002, 22')).toEqual([22, 443, 8000, 8001, 8002]);
  });

  it.each(['', 'abc', '0', '70000', '90-80', '1-65535'])('geçersiz girdiyi reddeder: %s', (input) => {
    expect(parsePortList(input)).toBeNull();
  });
});

describe('scanPorts / assessPorts', () => {
  it('portları tarar ve şiddete göre sıralı bulgu üretir', async () => {
    const probe = fakeProbe({ '10.0.0.5': { 22: 'open', 23: 'open', 80: 'closed', 443: 'open' } });
    const results = await scanPorts({ host: '10.0.0.5', ports: [443, 80, 23, 22, 3389], probe });

    expect(results.map((r) => [r.port, r.state])).toEqual([
      [22, 'open'],
      [23, 'open'],
      [80, 'closed'],
      [443, 'open'],
      [3389, 'filtered'],
    ]);

    const findings = assessPorts(results);
    expect(findings.map((f) => f.severity)).toEqual(['high', 'low']); // Telnet, SSH (HTTPS notsuz)
    expect(findings[0].title).toContain('Telnet');
    expect(riskScore(findings)).toBe(35);
  });

  it('açık port yoksa bilgi bulgusu döndürür', () => {
    const findings = assessPorts([]);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('info');
    expect(riskScore(findings)).toBe(0);
  });

  it('risk puanı 100 ile sınırlıdır', () => {
    const many = Array.from({ length: 10 }, () => ({ severity: 'high' as const, title: '', detail: '' }));
    expect(riskScore(many)).toBe(100);
  });
});

describe('classifyTcpError', () => {
  it('reddedilen bağlantıyı "kapalı", diğerlerini "filtreli" sayar', () => {
    expect(classifyTcpError('connect ECONNREFUSED 192.168.1.1:22')).toBe('closed');
    expect(classifyTcpError('Connection refused')).toBe('closed');
    expect(classifyTcpError('Host unreachable')).toBe('filtered');
  });
});
