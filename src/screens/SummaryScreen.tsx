import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FindingList } from '../components/FindingList';
import { Button, Card, EmptyState, ProgressBar, Screen, SectionTitle } from '../components/ui';
import { useHistory, useKnownDevices } from '../hooks/useScans';
import type { TabScreenProps } from '../navigation/RootNavigator';
import { buildNetworkSummary, type DeviceRisk, type Grade } from '../services/summary';
import { colors, fonts, severityColors, spacing, type } from '../theme/tokens';
import { formatDateTime } from '../utils/format';

const MAX_FINDINGS = 6;

const GRADE_INFO: Record<Grade, { color: string; label: string }> = {
  A: { color: colors.success, label: 'Ağınız iyi durumda' },
  B: { color: colors.success, label: 'Küçük iyileştirmeler önerilir' },
  C: { color: colors.warning, label: 'Dikkat gerektiren bulgular var' },
  D: { color: colors.warning, label: 'Ciddi riskler var' },
  F: { color: colors.danger, label: 'Ağ yüksek risk altında' },
};

export function SummaryScreen({ navigation }: TabScreenProps<'Summary'>) {
  const { entries, loaded } = useHistory();
  const { known } = useKnownDevices();
  const summary = useMemo(() => buildNetworkSummary(entries, known), [entries, known]);

  if (!summary) {
    return (
      <Screen code="01" title="Ağ Özeti" subtitle="Ağınızın güvenlik durumu tek bakışta.">
        <Card>
          <EmptyState
            icon="shield-checkmark-outline"
            title={loaded ? 'Henüz ağ taraması yok' : 'Yükleniyor…'}
            detail="İlk taramadan sonra cihaz sayısı, riskli servisler ve ağ güvenlik puanınız burada görünür."
          />
          <Button label="Ağı tara" icon="radio-outline" onPress={() => navigation.navigate('Discover')} />
        </Card>
      </Screen>
    );
  }

  const grade = GRADE_INFO[summary.grade];
  const hiddenFindings = summary.findings.length - MAX_FINDINGS;

  return (
    <Screen code="01" title="Ağ Özeti" subtitle={`${summary.cidr} · ${formatDateTime(summary.scannedAt)}`}>
      <View style={styles.scoreRow}>
        <View style={styles.scoreText}>
          <Text style={type.label}>GÜVENLİK PUANI</Text>
          <Text style={styles.score} accessibilityLabel={`Güvenlik puanı 100 üzerinden ${summary.score}`}>
            {summary.score}
            <Text style={styles.scoreMax}>/100</Text>
          </Text>
        </View>
        <View style={[styles.stamp, { borderColor: grade.color }]} accessibilityLabel={`Not ${summary.grade}`}>
          <Text style={[styles.stampLabel, { color: grade.color }]}>NOT</Text>
          <Text style={[styles.stampGrade, { color: grade.color }]}>{summary.grade}</Text>
        </View>
      </View>
      <View style={styles.meter}>
        <ProgressBar done={summary.score} total={100} />
        <Text style={[styles.verdict, { color: grade.color }]}>{`> ${grade.label}`}</Text>
      </View>

      <View style={styles.tiles}>
        <StatTile label="Cihaz" value={summary.deviceCount} color={colors.text} first />
        <StatTile
          label="Riskli"
          value={summary.riskyCount}
          color={summary.riskyCount > 0 ? colors.danger : colors.text}
        />
        <StatTile label="Yeni" value={summary.newCount} color={summary.newCount > 0 ? colors.warning : colors.text} />
        <StatTile label="Güvenilir" value={summary.trustedCount} color={colors.text} />
      </View>

      <View style={styles.section}>
        <SectionTitle>Öne çıkan bulgular</SectionTitle>
        <Card style={styles.listCard}>
          {summary.findings.length === 0 ? (
            <View style={styles.clean}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={[type.body, styles.cleanText]}>Riskli servis ya da tanınmayan yeni cihaz bulunmadı.</Text>
            </View>
          ) : (
            <FindingList findings={summary.findings.slice(0, MAX_FINDINGS)} />
          )}
          {hiddenFindings > 0 ? (
            <Text style={[type.caption, styles.more]}>ve {hiddenFindings} bulgu daha</Text>
          ) : null}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Cihazlar</SectionTitle>
        <Card style={styles.listCard}>
          {summary.devices.map((risk, index) => (
            <DeviceRiskRow
              key={risk.device.ip}
              risk={risk}
              divider={index > 0}
              onPress={() => navigation.navigate('Ports', { host: risk.device.ip })}
            />
          ))}
        </Card>
      </View>

      <Button
        label="Ağı yeniden tara"
        icon="refresh"
        variant="secondary"
        onPress={() => navigation.navigate('Discover')}
      />
      <Text style={[type.caption, styles.footnote]}>
        Puan, son ağ keşfi ile cihaz başına yapılan en güncel port taramalarından hesaplanır. Cihazlara dokunarak
        ayrıntılı port taraması yapın.
      </Text>
    </Screen>
  );
}

function StatTile({ label, value, color, first }: { label: string; value: number; color: string; first?: boolean }) {
  return (
    <View style={[styles.tile, !first && styles.tileDivider]} accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.tileValue, { color }]}>{String(value).padStart(2, '0')}</Text>
      <Text style={type.label}>{label.toLocaleUpperCase('tr-TR')}</Text>
    </View>
  );
}

function DeviceRiskRow({ risk, divider, onPress }: { risk: DeviceRisk; divider: boolean; onPress: () => void }) {
  const count = risk.findings.length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${risk.name}, ${risk.device.ip}, ${count} bulgu. Portlarını tara`}
      onPress={onPress}
      style={({ pressed }) => [styles.deviceRow, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={[styles.dot, { backgroundColor: count > 0 ? severityColors[risk.severity] : colors.success }]} />
      <View style={styles.deviceBody}>
        <Text style={type.bodyStrong} numberOfLines={1}>
          {risk.name}
        </Text>
        <Text style={type.mono}>{risk.device.ip}</Text>
      </View>
      <Text style={type.caption}>{count > 0 ? `${count} bulgu` : 'Temiz'}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  scoreText: { flex: 1 },
  score: { fontFamily: fonts.display, fontSize: 72, lineHeight: 78, color: colors.accent, letterSpacing: -2 },
  scoreMax: { fontFamily: fonts.mono, fontSize: 16, color: colors.textMuted, letterSpacing: 0 },
  stamp: {
    width: 72,
    height: 72,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  stampLabel: { fontFamily: fonts.monoStrong, fontSize: 9, letterSpacing: 2 },
  stampGrade: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38 },
  meter: { gap: spacing.sm, marginTop: -spacing.md },
  verdict: { fontFamily: fonts.mono, fontSize: 13 },
  tiles: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  tile: { flex: 1, paddingVertical: spacing.md, paddingHorizontal: spacing.sm, gap: 2 },
  tileDivider: { borderLeftWidth: 1, borderLeftColor: colors.border },
  tileValue: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, fontVariant: ['tabular-nums'] },
  section: { gap: spacing.sm },
  listCard: { paddingVertical: spacing.xs, gap: 0 },
  clean: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  cleanText: { flex: 1 },
  more: { paddingBottom: spacing.md },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: 0.6 },
  dot: { width: 10, height: 10 },
  deviceBody: { flex: 1, gap: 2 },
  footnote: { textAlign: 'center', color: colors.textFaint },
});
