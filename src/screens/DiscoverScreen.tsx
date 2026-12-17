import { Ionicons } from '@expo/vector-icons';
import * as Network from 'expo-network';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  type IconName,
  KeyValue,
  Notice,
  ProgressBar,
  Screen,
  SectionTitle,
  Sheet,
} from '../components/ui';
import { useKnownDevices, useLanScan } from '../hooks/useScans';
import { deviceKey, displayName, needsAttention } from '../services/knownDevices';
import type { TabScreenProps } from '../navigation/RootNavigator';
import { colors, spacing, type } from '../theme/tokens';
import type { Device, DeviceKind, KnownDevice } from '../types';
import { formatLatency } from '../utils/format';
import { hostsInSubnet, isPrivateIPv4, MIN_SCAN_PREFIX, parseCidr, subnetOf } from '../utils/ip';

const DEVICE_ICONS: Record<DeviceKind, IconName> = {
  gateway: 'git-network-outline',
  self: 'phone-portrait-outline',
  apple: 'logo-apple',
  windows: 'logo-windows',
  printer: 'print-outline',
  camera: 'videocam-outline',
  media: 'tv-outline',
  server: 'server-outline',
  unknown: 'help-circle-outline',
};

const CONNECTION_LABELS: Partial<Record<Network.NetworkStateType, string>> = {
  [Network.NetworkStateType.WIFI]: 'Wi-Fi',
  [Network.NetworkStateType.ETHERNET]: 'Ethernet',
  [Network.NetworkStateType.CELLULAR]: 'Hücresel',
  [Network.NetworkStateType.VPN]: 'VPN',
  [Network.NetworkStateType.NONE]: 'Bağlantı yok',
};

export function DiscoverScreen({ navigation }: TabScreenProps<'Discover'>) {
  const networkState = Network.useNetworkState();
  const scan = useLanScan();
  const { known, update } = useKnownDevices();
  const [selected, setSelected] = useState<Device | null>(null);
  const [selfIp, setSelfIp] = useState<string | null>(null);
  const [cidr, setCidr] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Cihazın yerel IP'sinden taranacak alt ağı önerir.
  useEffect(() => {
    let active = true;
    Network.getIpAddressAsync()
      .then((ip) => {
        if (!active || !isPrivateIPv4(ip)) return;
        setSelfIp(ip);
        setCidr((current) => current || (subnetOf(ip)?.cidr ?? ''));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [networkState.type]);

  const running = scan.status === 'running';
  const recordOf = (device: Device) => (scan.cidr ? known[deviceKey(scan.cidr, device.ip)] : undefined);
  const newDevices = scan.devices.filter((device) => needsAttention(device, recordOf(device)));
  const connection = (networkState.type && CONNECTION_LABELS[networkState.type]) ?? 'Bilinmiyor';

  const handleStart = () => {
    const subnet = parseCidr(cidr);
    if (!subnet || !isPrivateIPv4(subnet.network)) {
      setError('Yerel bir alt ağ girin (ör. 192.168.1.0/24).');
      return;
    }
    if (hostsInSubnet(subnet).length === 0) {
      setError(`Önek /${MIN_SCAN_PREFIX} ile /30 arasında olmalı.`);
      return;
    }
    setError(null);
    scan.start(subnet, selfIp ?? undefined);
  };

  return (
    <Screen code="02" title="Ağ Keşfi" subtitle="Bağlı olduğunuz ağdaki etkin cihazları bulun.">
      <Card>
        <View style={styles.networkRow}>
          <NetworkStat label="Bağlantı" value={connection} />
          <NetworkStat label="IP adresiniz" value={selfIp ?? '—'} mono />
        </View>
        <Field
          label="Taranacak alt ağ (CIDR)"
          value={cidr}
          onChangeText={setCidr}
          placeholder="192.168.1.0/24"
          keyboardType="numbers-and-punctuation"
          editable={!running}
          error={error}
        />
        {running ? (
          <>
            <ProgressBar done={scan.progress.done} total={scan.progress.total} />
            <Text style={type.caption}>
              {scan.progress.done} / {scan.progress.total} adres tarandı · {scan.devices.length} cihaz
            </Text>
            <Button label="Durdur" icon="stop" variant="secondary" onPress={scan.cancel} />
          </>
        ) : (
          <Button label="Taramayı başlat" icon="radio-outline" onPress={handleStart} />
        )}
      </Card>

      {scan.probeKind === 'http' ? (
        <Notice color={colors.warning} icon="warning-outline">
          Sınırlı mod: yerel TCP modülü bu ortamda yok. Yalnızca web servisi çalıştıran cihazlar bulunabilir.
          Tam tarama için geliştirme derlemesi kullanın.
        </Notice>
      ) : null}

      {newDevices.length > 0 ? (
        <Notice color={colors.warning} icon="alert-circle-outline">
          {newDevices.length} yeni cihaz: önceki taramalarda yoktu. Tanıyorsanız cihaza dokunup güvenilir olarak
          işaretleyin.
        </Notice>
      ) : null}

      <View style={styles.section}>
        <SectionTitle trailing={scan.devices.length > 0 ? <Badge label={String(scan.devices.length)} color={colors.accent} /> : null}>
          Cihazlar
        </SectionTitle>
        {scan.devices.length === 0 ? (
          <Card>
            <EmptyState
              icon={running ? 'radio-outline' : 'wifi'}
              title={
                running
                  ? 'Ağ taranıyor…'
                  : scan.status === 'done'
                    ? 'Cihaz bulunamadı'
                    : scan.status === 'error'
                      ? 'Tarama tamamlanamadı'
                      : 'Henüz tarama yapılmadı'
              }
              detail={
                scan.status === 'done'
                  ? 'Alt ağı kontrol edin; cihazlar güvenlik duvarı arkasında olabilir.'
                  : 'Bulunan cihazlar IP adresi, tahmini türü ve açık servisleriyle burada listelenir.'
              }
            />
          </Card>
        ) : (
          <Card style={styles.listCard}>
            {scan.devices.map((device, index) => (
              <DeviceRow
                key={device.ip}
                device={device}
                record={recordOf(device)}
                divider={index > 0}
                onPress={() => setSelected(device)}
              />
            ))}
          </Card>
        )}
      </View>

      <Text style={[type.caption, styles.footnote]}>
        Yalnızca size ait ya da tarama izniniz olan ağlarda kullanın.
      </Text>

      <DeviceSheet
        device={selected}
        record={selected ? recordOf(selected) : undefined}
        onClose={() => setSelected(null)}
        onSave={(changes) => {
          if (selected && scan.cidr) update(scan.cidr, selected.ip, changes);
          setSelected(null);
        }}
        onScanPorts={() => {
          const host = selected?.ip;
          setSelected(null);
          if (host) navigation.navigate('Ports', { host });
        }}
      />
    </Screen>
  );
}

function NetworkStat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={type.label}>{label.toLocaleUpperCase('tr-TR')}</Text>
      <Text style={mono ? type.mono : type.bodyStrong}>{value}</Text>
    </View>
  );
}

function DeviceRow({
  device,
  record,
  divider,
  onPress,
}: {
  device: Device;
  record: KnownDevice | undefined;
  divider: boolean;
  onPress: () => void;
}) {
  const name = displayName(device, record);
  const isNew = needsAttention(device, record);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${device.ip}${isNew ? ', yeni cihaz' : ''}. Ayrıntıları aç`}
      onPress={onPress}
      style={({ pressed }) => [styles.deviceRow, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={styles.deviceIcon}>
        <Ionicons name={DEVICE_ICONS[device.kind]} size={20} color={colors.accent} />
      </View>
      <View style={styles.deviceBody}>
        <View style={styles.nameRow}>
          <Text style={[type.bodyStrong, styles.name]} numberOfLines={1}>
            {name}
          </Text>
          {record?.trusted ? <Ionicons name="shield-checkmark" size={16} color={colors.success} /> : null}
          {isNew ? <Badge label="YENİ" color={colors.warning} /> : null}
        </View>
        <Text style={type.mono}>{device.ip}</Text>
        {device.openPorts.length > 0 ? (
          <Text style={type.caption}>Açık: {device.openPorts.join(', ')}</Text>
        ) : null}
      </View>
      <Text style={type.caption}>{formatLatency(device.latencyMs)}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
  );
}

/** Cihaz ayrıntısı: adlandırma, güvenilir olarak işaretleme, port taramasına geçiş. */
function DeviceSheet({
  device,
  record,
  onClose,
  onSave,
  onScanPorts,
}: {
  device: Device | null;
  record: KnownDevice | undefined;
  onClose: () => void;
  onSave: (changes: { name: string; trusted: boolean }) => void;
  onScanPorts: () => void;
}) {
  const [name, setName] = useState('');
  const [trusted, setTrusted] = useState(false);

  // Sayfa her açıldığında formu seçili cihazın kaydıyla doldur.
  useEffect(() => {
    setName(record?.name ?? '');
    setTrusted(record?.trusted ?? false);
  }, [device?.ip, record?.name, record?.trusted]);

  return (
    <Sheet visible={device !== null} title={device ? displayName(device, record) : ''} onClose={onClose}>
      {device ? (
        <>
          <Card>
            <KeyValue label="IP adresi" value={device.ip} mono />
            <KeyValue label="Tahmini tür" value={device.label} />
            <KeyValue
              label="Keşifte açık bulunan portlar"
              value={device.openPorts.length > 0 ? device.openPorts.join(', ') : 'Yok'}
              mono
            />
            <KeyValue label="Yanıt süresi" value={formatLatency(device.latencyMs)} />
          </Card>

          <Card>
            <Field label="Cihaz adı" value={name} onChangeText={setName} placeholder="ör. Salon televizyonu" autoCapitalize="sentences" />
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={type.bodyStrong}>Güvenilir cihaz</Text>
                <Text style={type.caption}>Tanıdığınız cihazları işaretleyin; yeni cihaz uyarısı kalkar.</Text>
              </View>
              <Switch
                accessibilityLabel="Güvenilir cihaz"
                value={trusted}
                onValueChange={setTrusted}
                trackColor={{ true: colors.accent, false: colors.border }}
              />
            </View>
            <Button label="Kaydet" icon="checkmark" onPress={() => onSave({ name: name.trim(), trusted })} />
          </Card>

          <Button label="Portlarını tara" icon="scan" variant="secondary" onPress={onScanPorts} />
          <Text style={[type.caption, styles.footnote]}>
            Telefonlar MAC adresine erişim vermediğinden cihazlar IP adresiyle tanınır; IP adresi değişen bir cihaz
            yeni görünebilir.
          </Text>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  networkRow: { flexDirection: 'row', gap: spacing.lg },
  stat: { flex: 1, gap: 2 },
  section: { gap: spacing.sm },
  listCard: { paddingVertical: spacing.xs, gap: 0 },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: 0.6 },
  deviceIcon: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceBody: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchText: { flex: 1, gap: 2 },
  footnote: { textAlign: 'center', color: colors.textFaint },
});
