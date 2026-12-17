import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, spacing, type } from '../theme/tokens';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const upper = (text: string) => text.toLocaleUpperCase('tr-TR');

/**
 * Ekran iskeleti. Başlık bir terminal satırı gibidir: üstte komut istemi
 * ve sayfa numarası, altında imleçle biten ekran adı.
 */
export function Screen({
  code,
  title,
  subtitle,
  children,
}: {
  /** Antetteki sayfa numarası, ör. "02". */
  code: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.screenContent, { paddingTop: insets.top + spacing.md }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={styles.kicker} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[type.heading, styles.prompt]}>{'> NETSCOPE'}</Text>
          <View style={styles.rule} />
          <Text style={type.label}>{code}/05</Text>
        </View>
        <Text style={type.title} accessibilityRole="header" accessibilityLabel={title}>
          {title}
          <Text style={styles.cursor}>_</Text>
        </Text>
        {subtitle ? <Text style={type.caption}>{subtitle}</Text> : null}
        <View style={styles.headerRule} />
      </View>
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Bölüm başlığı: büyük harf etiket, satırı dolduran çizgi ve sağda isteğe bağlı öğe. */
export function SectionTitle({ children, trailing }: { children: string; trailing?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={type.heading} accessibilityRole="header" accessibilityLabel={children}>
        <Text style={styles.prompt}>{'// '}</Text>
        {upper(children)}
      </Text>
      <View style={styles.rule} />
      {trailing}
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
}

export function Button({ label, onPress, icon, variant = 'primary', disabled, loading, compact }: ButtonProps) {
  const foreground =
    variant === 'primary' ? colors.onAccent : variant === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        variant === 'primary' ? styles.buttonPrimary : styles.buttonSecondary,
        variant === 'danger' && styles.buttonDanger,
        (disabled || loading) && styles.disabled,
        pressed && (variant === 'primary' ? styles.pressedPrimary : styles.pressed),
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        <Ionicons name={icon} size={compact ? 14 : 16} color={foreground} />
      ) : null}
      <Text style={[styles.buttonLabel, compact && styles.buttonLabelCompact, { color: foreground }]}>
        {upper(label)}
      </Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
    >
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

/** Damga benzeri küçük etiket. */
export function Badge({ label, color = colors.textMuted }: { label: string; color?: string }) {
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeLabel, { color }]}>{label}</Text>
    </View>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  error?: string | null;
}

/** Form satırı: kutu yerine, komut satırı gibi tek bir alt çizgi. */
export function Field({ label, error, style, ...inputProps }: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={type.label}>{upper(label)}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        selectionColor={colors.accent}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...inputProps}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

const SEGMENTS = 24;

/** Parçalı ilerleme göstergesi (terminal ilerleme çubuğu gibi). */
export function ProgressBar({ done, total }: { done: number; total: number }) {
  const ratio = total > 0 ? Math.min(1, done / total) : 0;
  const filled = Math.round(ratio * SEGMENTS);
  return (
    <View
      style={styles.progress}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: done }}
    >
      {Array.from({ length: SEGMENTS }, (_, index) => (
        <View key={index} style={[styles.segment, index < filled && styles.segmentFilled]} />
      ))}
    </View>
  );
}

export function Notice({
  icon = 'information-circle-outline',
  color = colors.caution,
  children,
}: {
  icon?: IconName;
  color?: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.notice, { borderLeftColor: color }]}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[type.caption, styles.noticeText]}>{children}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, detail }: { icon: IconName; title: string; detail: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={26} color={colors.accent} />
      <Text style={[type.heading, styles.emptyTitle]}>{upper(title)}</Text>
      <Text style={[type.caption, styles.emptyDetail]}>{detail}</Text>
    </View>
  );
}

/** Etiket–değer satırı. */
export function KeyValue({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.keyValue}>
      <Text style={type.label}>{upper(label)}</Text>
      <Text style={[mono ? type.mono : type.body, styles.keyValueValue]} selectable>
        {value}
      </Text>
    </View>
  );
}

/** Alttan açılan tam ekran sayfa (detay ve düzenleme görünümleri için). */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kapat"
            hitSlop={12}
            onPress={onClose}
            style={({ pressed }) => [styles.sheetClose, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={18} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={[styles.sheetContent, { paddingBottom: insets.bottom + spacing.xxl }]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  screenContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  header: { gap: spacing.xs },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
  headerRule: { height: 1, backgroundColor: colors.border, marginTop: spacing.md },
  prompt: { color: colors.accent },
  cursor: { color: colors.accent },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
  button: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.textFaint,
  },
  buttonCompact: { minHeight: 34, paddingHorizontal: spacing.md },
  buttonPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  buttonSecondary: { backgroundColor: 'transparent' },
  buttonDanger: { borderColor: colors.danger },
  buttonLabel: { fontFamily: fonts.monoStrong, fontSize: 13, letterSpacing: 1.2 },
  buttonLabelCompact: { fontSize: 11, letterSpacing: 1 },
  disabled: { opacity: 0.4 },
  pressed: { backgroundColor: colors.accentMuted },
  pressedPrimary: { opacity: 0.75 },
  chip: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.accentMuted, borderColor: colors.accent },
  chipLabel: { fontFamily: fonts.mono, fontSize: 12, color: colors.text },
  chipLabelSelected: { color: colors.accent },
  badge: { borderWidth: 1.5, paddingHorizontal: 5, paddingVertical: 1, alignSelf: 'flex-start' },
  badgeLabel: { fontFamily: fonts.monoStrong, fontSize: 10, letterSpacing: 0.8 },
  field: { gap: 2 },
  input: {
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: colors.textFaint,
    paddingHorizontal: 0,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 17,
  },
  inputError: { borderBottomColor: colors.danger },
  fieldError: { fontFamily: fonts.sans, fontSize: 13, color: colors.danger, marginTop: spacing.xs },
  progress: { flexDirection: 'row', gap: 2, height: 12 },
  segment: { flex: 1, backgroundColor: colors.surfaceRaised },
  segmentFilled: { backgroundColor: colors.accent },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    borderLeftWidth: 4,
  },
  noticeText: { flex: 1, color: colors.text },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  emptyTitle: { marginTop: spacing.xs, textAlign: 'center' },
  emptyDetail: { textAlign: 'center', maxWidth: 300 },
  keyValue: { gap: 2 },
  keyValueValue: { flexShrink: 1 },
  sheet: { flex: 1, backgroundColor: colors.background },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  sheetTitle: { flex: 1, fontFamily: fonts.display, fontSize: 17, color: colors.text },
  sheetClose: {
    width: 34,
    height: 34,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetContent: { padding: spacing.lg, gap: spacing.xl, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
