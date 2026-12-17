import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FindingList } from '../components/FindingList';
import { Badge, Button, Card, EmptyState, Field, KeyValue, Screen, SectionTitle } from '../components/ui';
import { useLookup } from '../hooks/useScans';
import { colors, spacing, type } from '../theme/tokens';
import type { DnsRecord, WhoisInfo } from '../types';
import { formatDate } from '../utils/format';

export function LookupScreen() {
  const { status, result, error, start } = useLookup();
  const [query, setQuery] = useState('');
  const running = status === 'running';

  const submit = () => {
    if (!running) start(query);
  };

  return (
    <Screen code="04" title="DNS & WHOIS" subtitle="Şüpheli bir alan adını ya da IP adresini inceleyin.">
      <Card>
        <Field
          label="Alan adı ya da IP adresi"
          value={query}
          onChangeText={setQuery}
          placeholder="ornek.com"
          keyboardType="url"
          returnKeyType="search"
          onSubmitEditing={submit}
          error={error}
        />
        <Button label="Sorgula" icon="search" onPress={submit} loading={running} />
      </Card>

      {result ? (
        <>
          <View style={styles.section}>
            <SectionTitle>Değerlendirme</SectionTitle>
            <Card style={styles.listCard}>
              <FindingList findings={result.findings} />
            </Card>
          </View>

          {result.whois ? (
            <View style={styles.section}>
              <SectionTitle>Kayıt bilgisi</SectionTitle>
              <WhoisCard whois={result.whois} />
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionTitle trailing={<Badge label={String(result.records.length)} color={colors.accent} />}>
              DNS kayıtları
            </SectionTitle>
            {result.records.length === 0 ? (
              <Card>
                <Text style={type.caption}>Bu sorgu için DNS kaydı dönmedi.</Text>
              </Card>
            ) : (
              <Card style={styles.listCard}>
                {result.records.map((record, index) => (
                  <RecordRow key={`${record.type}-${record.value}-${index}`} record={record} divider={index > 0} />
                ))}
              </Card>
            )}
          </View>
        </>
      ) : (
        <Card>
          <EmptyState
            icon="globe-outline"
            title="Bir sorgu başlatın"
            detail="DNS kayıtları, kayıt tarihi ve oltalama göstergeleri burada görünür. Sorgular şifreli DNS (DoH) üzerinden yapılır."
          />
        </Card>
      )}
    </Screen>
  );
}

function WhoisCard({ whois }: { whois: WhoisInfo }) {
  return (
    <Card>
      <KeyValue label="Kayıt adı" value={whois.handle} mono />
      {whois.registrar ? <KeyValue label="Kayıt firması" value={whois.registrar} /> : null}
      {whois.registeredAt ? <KeyValue label="Kayıt tarihi" value={formatDate(whois.registeredAt)} /> : null}
      {whois.expiresAt ? <KeyValue label="Bitiş tarihi" value={formatDate(whois.expiresAt)} /> : null}
      {whois.country ? <KeyValue label="Ülke" value={whois.country} /> : null}
      {whois.nameservers.length > 0 ? (
        <KeyValue label="Ad sunucuları" value={whois.nameservers.join('\n')} mono />
      ) : null}
    </Card>
  );
}

function RecordRow({ record, divider }: { record: DnsRecord; divider: boolean }) {
  return (
    <View style={[styles.recordRow, divider && styles.divider]}>
      <View style={styles.recordType}>
        <Badge label={record.type} color={colors.accent} />
      </View>
      <View style={styles.recordBody}>
        <Text style={type.mono} selectable>
          {record.value}
        </Text>
        <Text style={type.caption}>TTL {record.ttl} sn</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  listCard: { paddingVertical: spacing.xs, gap: 0 },
  recordRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  recordType: { width: 56 },
  recordBody: { flex: 1, gap: 2 },
});
