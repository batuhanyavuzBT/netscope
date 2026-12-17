import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, type IconName, Screen, SectionTitle } from '../components/ui';
import { useHistory } from '../hooks/useScans';
import { buildReport } from '../services/report';
import { colors, spacing, type } from '../theme/tokens';
import type { HistoryEntry } from '../types';
import { formatDateTime } from '../utils/format';
import { HistoryDetail } from './HistoryDetail';

const TYPE_ICONS: Record<HistoryEntry['type'], IconName> = {
  lan: 'wifi',
  ports: 'scan',
  lookup: 'globe-outline',
};

/** Raporu sistem paylaşım sayfasıyla (web'de panoya kopyalayarak) dışa aktarır. */
async function shareReport(entry: HistoryEntry): Promise<'shared' | 'copied' | 'failed'> {
  const message = buildReport(entry);
  try {
    if (Platform.OS === 'web') {
      await navigator.clipboard.writeText(message);
      return 'copied';
    }
    await Share.share({ title: entry.title, message });
    return 'shared';
  } catch {
    return 'failed';
  }
}

export function HistoryScreen() {
  const { entries, loaded, remove, clear } = useHistory();
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ id: string; text: string } | null>(null);

  const handleShare = async (entry: HistoryEntry) => {
    const outcome = await shareReport(entry);
    if (outcome === 'copied') setFeedback({ id: entry.id, text: 'Rapor panoya kopyalandı.' });
    if (outcome === 'failed') setFeedback({ id: entry.id, text: 'Rapor paylaşılamadı.' });
  };

  return (
    <Screen code="05" title="Geçmiş" subtitle="Tarama sonuçları yalnızca bu cihazda saklanır.">
      {entries.length === 0 ? (
        <Card>
          <EmptyState
            icon="time-outline"
            title={loaded ? 'Kayıtlı tarama yok' : 'Yükleniyor…'}
            detail="Tamamlanan her tarama ve sorgu buraya kaydedilir; rapor olarak paylaşabilirsiniz."
          />
        </Card>
      ) : (
        <View style={styles.section}>
          <SectionTitle
            trailing={
              confirmingClear ? (
                <View style={styles.confirmRow}>
                  <Button compact variant="secondary" label="Vazgeç" onPress={() => setConfirmingClear(false)} />
                  <Button
                    compact
                    variant="danger"
                    label="Hepsini sil"
                    onPress={() => {
                      setConfirmingClear(false);
                      clear();
                    }}
                  />
                </View>
              ) : (
                <Button compact variant="secondary" label="Temizle" onPress={() => setConfirmingClear(true)} />
              )
            }
          >
            {`${entries.length} kayıt`}
          </SectionTitle>
          {entries.map((entry) => (
            <Card key={entry.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${entry.title}, ${entry.summary}. Ayrıntıları aç`}
                onPress={() => setOpenId(entry.id)}
                style={({ pressed }) => [styles.entryHeader, pressed && styles.pressed]}
              >
                <View style={styles.entryIcon}>
                  <Ionicons name={TYPE_ICONS[entry.type]} size={18} color={colors.accent} />
                </View>
                <View style={styles.entryBody}>
                  <Text style={type.bodyStrong}>{entry.title}</Text>
                  <Text style={type.caption}>{entry.summary}</Text>
                  <Text style={[type.caption, styles.date]}>{formatDateTime(entry.createdAt)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
              </Pressable>
              {feedback?.id === entry.id ? <Text style={type.caption}>{feedback.text}</Text> : null}
              <View style={styles.actions}>
                <Button
                  compact
                  variant="secondary"
                  icon="share-outline"
                  label="Raporu paylaş"
                  onPress={() => handleShare(entry)}
                />
                <Button compact variant="danger" icon="trash-outline" label="Sil" onPress={() => remove(entry.id)} />
              </View>
            </Card>
          ))}
        </View>
      )}
      <HistoryDetail
        entry={entries.find((entry) => entry.id === openId) ?? null}
        entries={entries}
        onClose={() => setOpenId(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  confirmRow: { flexDirection: 'row', gap: spacing.sm },
  entryHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pressed: { opacity: 0.6 },
  entryIcon: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryBody: { flex: 1, gap: 2 },
  date: { color: colors.textFaint },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
