import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FindingList } from '../components/FindingList';
import { Badge, Button, Card, Chip, EmptyState, Field, Notice, ProgressBar, Screen, SectionTitle } from '../components/ui';
import { PORT_PRESETS } from '../data/ports';
import { usePortScan } from '../hooks/useScans';
import type { TabScreenProps } from '../navigation/RootNavigator';
import { parsePortList, riskScore, validateTarget } from '../services/portScanner';
import { colors, fonts, severityColors, spacing, type } from '../theme/tokens';
import type { PortFinding, PortState } from '../types';
import { formatLatency } from '../utils/format';

const CUSTOM = 'custom';

const STATE_LABELS: Record<PortState, string> = { open: 'AÇIK', closed: 'KAPALI', filtered: 'FİLTRELİ' };
const STATE_COLORS: Record<PortState, string> = {
  open: colors.success,
  closed: colors.textMuted,
  filtered: colors.textFaint,
};

function riskSummary(score: number): { label: string; color: string } {
  if (score >= 60) return { label: 'Yüksek risk', color: colors.danger };
  if (score >= 25) return { label: 'Orta risk', color: colors.warning };
  if (score > 0) return { label: 'Düşük risk', color: colors.caution };
  return { label: 'Risk bulgusu yok', color: colors.success };
}

export function PortScanScreen({ route }: TabScreenProps<'Ports'>) {
  const scan = usePortScan();
  const [host, setHost] = useState('');
  const [presetId, setPresetId] = useState(PORT_PRESETS[0].id);
  const [customPorts, setCustomPorts] = useState('');
  const [hostError, setHostError] = useState<string | null>(null);
  const [portsError, setPortsError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Keşif ekranından bir cihaz seçildiyse hedefi doldur.
  const routeHost = route.params?.host;
  useEffect(() => {
    if (routeHost) {
      setHost(routeHost);
      setHostError(null);
    }
  }, [routeHost]);

  const running = scan.status === 'running';
  const openPorts = useMemo(() => scan.ports.filter((port) => port.state === 'open'), [scan.ports]);
  const visiblePorts = showAll ? scan.ports : openPorts;
  const score = riskScore(scan.findings);
  const risk = riskSummary(score);

  const handleStart = () => {
    const target = validateTarget(host);
    const ports =
      presetId === CUSTOM
        ? parsePortList(customPorts)
        : (PORT_PRESETS.find((preset) => preset.id === presetId)?.ports ?? null);
    setHostError(target.ok ? null : target.error);
    setPortsError(ports ? null : 'Örnek: 22, 80, 8000-8010 (en çok 1024 port).');
    if (!target.ok || !ports) return;
    scan.start(target.host, ports);
  };

  return (
    <Screen code="03" title="Port Taraması" subtitle="Bir cihazdaki açık servisleri ve risklerini görün.">
      <Card>
        <Field
          label="Hedef IP adresi"
          value={host}
          onChangeText={setHost}
          placeholder="192.168.1.1"
          keyboardType="numbers-and-punctuation"
          editable={!running}
          error={hostError}
        />
        <View style={styles.presets}>
          <Text style={type.label}>PORT PROFİLİ</Text>
          <View style={styles.chips}>
            {PORT_PRESETS.map((preset) => (
              <Chip
                key={preset.id}
                label={`${preset.label} (${preset.ports.length})`}
                selected={presetId === preset.id}
                onPress={() => setPresetId(preset.id)}
              />
            ))}
            <Chip label="Özel" selected={presetId === CUSTOM} onPress={() => setPresetId(CUSTOM)} />
          </View>
        </View>
        {presetId === CUSTOM ? (
          <Field
            label="Portlar"
            value={customPorts}
            onChangeText={setCustomPorts}
            placeholder="22, 80, 8000-8010"
            keyboardType="numbers-and-punctuation"
            editable={!running}
            error={portsError}
          />
        ) : null}
        {running ? (
          <>
            <ProgressBar done={scan.progress.done} total={scan.progress.total} />
            <Text style={type.caption}>
              {scan.progress.done} / {scan.progress.total} port tarandı · {openPorts.length} açık
            </Text>
            <Button label="Durdur" icon="stop" variant="secondary" onPress={scan.cancel} />
          </>
        ) : (
          <Button label="Portları tara" icon="scan" onPress={handleStart} />
        )}
      </Card>

      {scan.probeKind === 'http' ? (
        <Notice color={colors.warning} icon="warning-outline">
          Sınırlı mod: yalnızca HTTP/HTTPS konuşan servisler “açık” olarak doğrulanabilir. SSH, SMB gibi servisler
          kapalı görünebilir.
        </Notice>
      ) : null}

      {scan.status === 'done' ? (
        <Card>
          <View style={styles.riskRow}>
            <View style={styles.riskText}>
              <Text style={type.label}>RİSK DEĞERLENDİRMESİ</Text>
              <Text style={[styles.riskLabel, { color: risk.color }]}>{risk.label}</Text>
            </View>
            <Text style={[styles.riskScore, { color: risk.color }]}>{score}</Text>
          </View>
          <FindingList findings={scan.findings} />
        </Card>
      ) : null}

      <View style={styles.section}>
        <SectionTitle
          trailing={
            scan.ports.length > 0 ? (
              <Button
                compact
                variant="secondary"
                label={showAll ? 'Yalnızca açıklar' : 'Tümünü göster'}
                onPress={() => setShowAll((current) => !current)}
              />
            ) : null
          }
        >
          Sonuçlar
        </SectionTitle>
        {visiblePorts.length === 0 ? (
          <Card>
            <EmptyState
              icon="scan"
              title={
                running
                  ? 'Portlar taranıyor…'
                  : scan.status === 'done'
                    ? 'Açık port yok'
                    : scan.status === 'cancelled'
                      ? 'Tarama durduruldu'
                      : 'Henüz tarama yapılmadı'
              }
              detail="Açık portlar servis adı, yanıt süresi ve güvenlik notuyla burada listelenir."
            />
          </Card>
        ) : (
          <Card style={styles.listCard}>
            {visiblePorts.map((port, index) => (
              <PortRow key={port.port} finding={port} divider={index > 0} />
            ))}
          </Card>
        )}
      </View>
    </Screen>
  );
}

function PortRow({ finding, divider }: { finding: PortFinding; divider: boolean }) {
  const open = finding.state === 'open';
  return (
    <View style={[styles.portRow, divider && styles.divider]}>
      <Text style={[type.mono, styles.portNumber, !open && styles.muted]}>{finding.port}</Text>
      <View style={styles.portBody}>
        <Text style={[type.bodyStrong, !open && styles.muted]}>{finding.info.service}</Text>
        <Text style={type.caption}>{finding.info.description}</Text>
        {finding.banner ? (
          <Text style={[type.caption, styles.banner]} numberOfLines={2}>
            {finding.banner}
          </Text>
        ) : null}
      </View>
      <View style={styles.portMeta}>
        <Badge
          label={STATE_LABELS[finding.state]}
          color={open && finding.info.severity !== 'info' ? severityColors[finding.info.severity] : STATE_COLORS[finding.state]}
        />
        <Text style={type.caption}>{formatLatency(finding.latencyMs)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  presets: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  section: { gap: spacing.sm },
  listCard: { paddingVertical: spacing.xs, gap: 0 },
  riskRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  riskText: { gap: 2 },
  riskLabel: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24 },
  riskScore: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, fontVariant: ['tabular-nums'] },
  portRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  portNumber: { width: 52, fontSize: 16, fontFamily: fonts.monoStrong },
  portBody: { flex: 1, gap: 2 },
  portMeta: { alignItems: 'flex-end', gap: spacing.xs },
  muted: { color: colors.textMuted },
  banner: { color: colors.accent, fontFamily: fonts.mono, fontSize: 12 },
});
