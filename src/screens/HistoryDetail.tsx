import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { FindingList } from '../components/FindingList';
import { Badge, Card, type IconName, KeyValue, SectionTitle, Sheet } from '../components/ui';
import { diffLan, diffPorts, findPrevious, isEmptyLanDiff } from '../services/diff';
import { colors, fonts, spacing, type } from '../theme/tokens';
import type { HistoryEntry } from '../types';
import { formatDate, formatDateTime } from '../utils/format';

type EntryOf<T extends HistoryEntry['type']> = Extract<HistoryEntry, { type: T }>;

/** Geçmiş kaydının tüm içeriği ve bir önceki taramayla karşılaştırması. */
export function HistoryDetail({
  entry,
  entries,
  onClose,
}: {
  entry: HistoryEntry | null;
  entries: readonly HistoryEntry[];
  onClose: () => void;
}) {
  return (
    <Sheet visible={entry !== null} title={entry?.title ?? ''} onClose={onClose}>
      {entry ? (
        <>
          <Card>
            <KeyValue label="Tarih" value={formatDateTime(entry.createdAt)} />
            <KeyValue label="Özet" value={entry.summary} />
          </Card>
          {entry.type === 'lan' ? <LanDetail entry={entry} previous={findPrevious(entries, entry)} /> : null}
          {entry.type === 'ports' ? <PortsDetail entry={entry} previous={findPrevious(entries, entry)} /> : null}
          {entry.type === 'lookup' ? <LookupDetail entry={entry} /> : null}
        </>
      ) : null}
    </Sheet>
  );
}

function ChangeRow({ icon, color, text }: { icon: IconName; color: string; text: string }) {
  return (
    <View style={styles.changeRow}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[type.body, styles.flex]}>{text}</Text>
    </View>
  );
}

function ComparisonCard({ previousAt, children }: { previousAt: number | undefined; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>Önceki taramaya göre</SectionTitle>
      <Card>
        {previousAt === undefined ? (
          <Text style={type.caption}>Bu hedef için karşılaştırılacak daha eski bir tarama yok.</Text>
        ) : (
          <>
            <Text style={type.caption}>Karşılaştırılan tarama: {formatDateTime(previousAt)}</Text>
            {children}
          </>
        )}
      </Card>
    </View>
  );
}

function LanDetail({ entry, previous }: { entry: EntryOf<'lan'>; previous: EntryOf<'lan'> | undefined }) {
  const diff = previous ? diffLan(previous.devices, entry.devices) : null;
  return (
    <>
      <ComparisonCard previousAt={previous?.createdAt}>
        {diff && isEmptyLanDiff(diff) ? (
          <ChangeRow icon="checkmark-circle" color={colors.success} text="Değişiklik yok." />
        ) : null}
        {diff?.added.map((device) => (
          <ChangeRow
            key={`a-${device.ip}`}
            icon="add-circle"
            color={colors.warning}
            text={`Yeni cihaz: ${device.ip} (${device.label})`}
          />
        ))}
        {diff?.removed.map((device) => (
          <ChangeRow
            key={`r-${device.ip}`}
            icon="remove-circle"
            color={colors.textMuted}
            text={`Artık yanıt vermiyor: ${device.ip} (${device.label})`}
          />
        ))}
        {diff?.changed.map((change) => (
          <ChangeRow
            key={`c-${change.ip}`}
            icon="swap-horizontal"
            color={colors.caution}
            text={
              `${change.ip}: ` +
              [
                change.opened.length > 0 ? `yeni açılan ${change.opened.join(', ')}` : null,
                change.closed.length > 0 ? `kapanan ${change.closed.join(', ')}` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            }
          />
        ))}
      </ComparisonCard>

      <View style={styles.section}>
        <SectionTitle trailing={<Badge label={String(entry.devices.length)} color={colors.accent} />}>Cihazlar</SectionTitle>
        <Card style={styles.listCard}>
          {entry.devices.length === 0 ? <Text style={[type.caption, styles.pad]}>Cihaz bulunamadı.</Text> : null}
          {entry.devices.map((device, index) => (
            <View key={device.ip} style={[styles.row, index > 0 && styles.divider]}>
              <View style={styles.flex}>
                <Text style={type.bodyStrong}>{device.label}</Text>
                <Text style={type.mono}>{device.ip}</Text>
                {device.openPorts.length > 0 ? (
                  <Text style={type.caption}>Açık: {device.openPorts.join(', ')}</Text>
                ) : null}
              </View>
              {device.isNew ? <Badge label="YENİ" color={colors.warning} /> : null}
            </View>
          ))}
        </Card>
      </View>
    </>
  );
}

function PortsDetail({ entry, previous }: { entry: EntryOf<'ports'>; previous: EntryOf<'ports'> | undefined }) {
  const diff = previous ? diffPorts(previous.ports, entry.ports) : null;
  const open = entry.ports.filter((port) => port.state === 'open');
  return (
    <>
      <ComparisonCard previousAt={previous?.createdAt}>
        {diff && diff.opened.length === 0 && diff.closed.length === 0 ? (
          <ChangeRow icon="checkmark-circle" color={colors.success} text="Değişiklik yok." />
        ) : null}
        {diff && diff.opened.length > 0 ? (
          <ChangeRow icon="add-circle" color={colors.warning} text={`Yeni açılan portlar: ${diff.opened.join(', ')}`} />
        ) : null}
        {diff && diff.closed.length > 0 ? (
          <ChangeRow icon="remove-circle" color={colors.success} text={`Kapanan portlar: ${diff.closed.join(', ')}`} />
        ) : null}
      </ComparisonCard>

      {entry.findings.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Bulgular</SectionTitle>
          <Card style={styles.listCard}>
            <FindingList findings={entry.findings} />
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle trailing={<Badge label={`${open.length} / ${entry.ports.length}`} color={colors.accent} />}>
          Açık portlar
        </SectionTitle>
        <Card style={styles.listCard}>
          {open.length === 0 ? <Text style={[type.caption, styles.pad]}>Açık port bulunamadı.</Text> : null}
          {open.map((port, index) => (
            <View key={port.port} style={[styles.row, index > 0 && styles.divider]}>
              <Text style={[type.mono, styles.port]}>{port.port}</Text>
              <View style={styles.flex}>
                <Text style={type.bodyStrong}>{port.info.service}</Text>
                <Text style={type.caption}>{port.info.description}</Text>
                {port.banner ? <Text style={[type.caption, styles.banner]}>{port.banner}</Text> : null}
              </View>
            </View>
          ))}
        </Card>
      </View>
    </>
  );
}

function LookupDetail({ entry }: { entry: EntryOf<'lookup'> }) {
  const { findings, whois, records } = entry.result;
  return (
    <>
      <View style={styles.section}>
        <SectionTitle>Değerlendirme</SectionTitle>
        <Card style={styles.listCard}>
          <FindingList findings={findings} />
        </Card>
      </View>
      {whois ? (
        <View style={styles.section}>
          <SectionTitle>Kayıt bilgisi</SectionTitle>
          <Card>
            <KeyValue label="Kayıt adı" value={whois.handle} mono />
            {whois.registrar ? <KeyValue label="Kayıt firması" value={whois.registrar} /> : null}
            {whois.registeredAt ? <KeyValue label="Kayıt tarihi" value={formatDate(whois.registeredAt)} /> : null}
            {whois.expiresAt ? <KeyValue label="Bitiş tarihi" value={formatDate(whois.expiresAt)} /> : null}
          </Card>
        </View>
      ) : null}
      <View style={styles.section}>
        <SectionTitle trailing={<Badge label={String(records.length)} color={colors.accent} />}>DNS kayıtları</SectionTitle>
        <Card style={styles.listCard}>
          {records.length === 0 ? <Text style={[type.caption, styles.pad]}>Kayıt dönmedi.</Text> : null}
          {records.map((record, index) => (
            <View key={`${record.type}-${index}`} style={[styles.row, index > 0 && styles.divider]}>
              <View style={styles.recordType}>
                <Badge label={record.type} color={colors.accent} />
              </View>
              <Text style={[type.mono, styles.flex]} selectable>
                {record.value}
              </Text>
            </View>
          ))}
        </Card>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  listCard: { paddingVertical: spacing.xs, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  changeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
  pad: { paddingVertical: spacing.md },
  port: { width: 52, fontSize: 16, fontFamily: fonts.monoStrong },
  banner: { color: colors.accent, fontFamily: fonts.mono, fontSize: 12 },
  recordType: { width: 56 },
});
