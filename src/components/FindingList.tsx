import { StyleSheet, Text, View } from 'react-native';

import { severityLabel } from '../services/report';
import { colors, severityColors, spacing, type } from '../theme/tokens';
import type { Finding } from '../types';
import { Badge } from './ui';

/** Şiddet rozetiyle birlikte güvenlik bulguları listesi. */
export function FindingList({ findings }: { findings: readonly Finding[] }) {
  return (
    <View style={styles.list}>
      {findings.map((finding, index) => (
        <View key={`${finding.title}-${index}`} style={[styles.row, index > 0 && styles.divider]}>
          <View style={[styles.stripe, { backgroundColor: severityColors[finding.severity] }]} />
          <View style={styles.body}>
            <View style={styles.titleRow}>
              <Text style={[type.bodyStrong, styles.title]}>{finding.title}</Text>
              <Badge label={severityLabel(finding.severity)} color={severityColors[finding.severity]} />
            </View>
            <Text style={type.caption}>{finding.detail}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
  row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  stripe: { width: 4 },
  body: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  title: { flex: 1 },
});
