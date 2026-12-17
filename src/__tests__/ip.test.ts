import {
  compareIPv4,
  formatIPv4,
  hostsInSubnet,
  isPrivateIPv4,
  isValidDomain,
  normalizeDomain,
  parseCidr,
  parseIPv4,
  reverseDnsName,
  subnetOf,
} from '../utils/ip';

describe('parseIPv4 / formatIPv4', () => {
  it('geçerli adresi sayıya çevirir ve geri yazar', () => {
    expect(parseIPv4('192.168.1.10')).toBe(3232235786);
    expect(formatIPv4(3232235786)).toBe('192.168.1.10');
    expect(formatIPv4(parseIPv4('255.255.255.255')!)).toBe('255.255.255.255');
  });

  it.each(['256.1.1.1', '1.2.3', '1.2.3.4.5', 'a.b.c.d', '', '1.2.3.-4'])('geçersiz girdiyi reddeder: %s', (input) => {
    expect(parseIPv4(input)).toBeNull();
  });
});

describe('isPrivateIPv4', () => {
  it.each(['10.0.0.1', '172.16.0.1', '172.31.255.254', '192.168.0.1', '127.0.0.1', '169.254.10.1'])(
    'özel adresi tanır: %s',
    (ip) => expect(isPrivateIPv4(ip)).toBe(true),
  );

  it.each(['8.8.8.8', '172.32.0.1', '172.15.255.255', '192.169.0.1', '11.0.0.1', 'ornek.com'])(
    'genel adresi reddeder: %s',
    (ip) => expect(isPrivateIPv4(ip)).toBe(false),
  );
});

describe('alt ağ hesapları', () => {
  it('IP adresinden /24 ağını bulur', () => {
    expect(subnetOf('192.168.1.57')).toEqual({ network: '192.168.1.0', prefix: 24, cidr: '192.168.1.0/24' });
  });

  it('CIDR gösterimini çözer, ağ adresine yuvarlar', () => {
    expect(parseCidr('10.0.5.99/22')?.cidr).toBe('10.0.4.0/22');
    expect(parseCidr('192.168.1.7')?.cidr).toBe('192.168.1.0/24');
    expect(parseCidr('192.168.1.0/abc')).toBeNull();
    expect(parseCidr('192.168.1.0/33')).toBeNull();
  });

  it('/24 için ağ ve yayın adresleri hariç 254 adres üretir', () => {
    const hosts = hostsInSubnet(subnetOf('192.168.1.1')!);
    expect(hosts).toHaveLength(254);
    expect(hosts[0]).toBe('192.168.1.1');
    expect(hosts[253]).toBe('192.168.1.254');
  });

  it('çok geniş ağları taramayı reddeder', () => {
    expect(hostsInSubnet(subnetOf('10.0.0.0', 8)!)).toEqual([]);
    expect(hostsInSubnet(subnetOf('10.0.0.0', 22)!)).toHaveLength(1022);
  });

  it('adresleri sayısal olarak sıralar', () => {
    expect(['192.168.1.10', '192.168.1.9', '192.168.1.100'].sort(compareIPv4)).toEqual([
      '192.168.1.9',
      '192.168.1.10',
      '192.168.1.100',
    ]);
  });
});

describe('alan adı yardımcıları', () => {
  it('URL girdisini çıplak alan adına indirger', () => {
    expect(normalizeDomain('https://Ornek.com:8443/giris?x=1')).toBe('ornek.com');
    expect(normalizeDomain('  kullanici@ornek.com/yol ')).toBe('ornek.com');
    expect(normalizeDomain('ornek.com.')).toBe('ornek.com');
  });

  it('alan adı biçimini doğrular', () => {
    expect(isValidDomain('alt.ornek.com.tr')).toBe(true);
    expect(isValidDomain('ornek')).toBe(false);
    expect(isValidDomain('-ornek.com')).toBe(false);
    expect(isValidDomain('or nek.com')).toBe(false);
  });

  it('ters DNS adını üretir', () => {
    expect(reverseDnsName('8.8.4.4')).toBe('4.4.8.8.in-addr.arpa');
    expect(reverseDnsName('ornek.com')).toBeNull();
  });
});
