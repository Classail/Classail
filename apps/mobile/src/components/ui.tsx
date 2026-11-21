import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { colors, radius, shadow, space, touch } from '../theme';

// Thành phần dùng chung theo DESIGN.md v2.0 (Đất sét): nút viên màu đặc, thẻ bo tròn bóng mềm, nhãn trạng thái bằng chữ.

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
}) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'ghost' && styles.ghost,
        off && styles.disabled,
        pressed && !off && { transform: [{ translateY: 1 }] },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.onFace} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === 'primary' && { color: colors.onFace },
            variant === 'ghost' && { color: colors.brand },
            off && { color: '#7E7A98' },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  ...input
}: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#8A86A6"
        style={[styles.input, error ? styles.inputError : null]}
        {...input}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Badge({
  label,
  tone = 'draft',
}: {
  label: string;
  tone?: 'draft' | 'success' | 'info' | 'warning';
}) {
  const palette = {
    draft: { bg: '#EFEDF6', fg: '#55527A' },
    success: { bg: colors.successBg, fg: colors.success },
    info: { bg: colors.infoBg, fg: colors.info },
    warning: { bg: colors.warningBg, fg: colors.warning },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

/** Trạng thái rỗng, đang tải hoặc lỗi: nói chuyện gì xảy ra và làm gì tiếp (DESIGN.md mục 6). */
export function StateView({
  kind,
  title,
  text,
  actionLabel,
  onAction,
}: {
  kind: 'loading' | 'empty' | 'error' | 'info';
  title?: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.state} accessibilityLiveRegion="polite">
      {kind === 'loading' ? (
        <ActivityIndicator size="large" color={colors.roleText} />
      ) : null}
      {title ? <Text style={styles.stateTitle}>{title}</Text> : null}
      {text ? <Text style={styles.stateText}>{text}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} />
      ) : null}
    </View>
  );
}

export const text = StyleSheet.create({
  h1: { fontSize: 26, lineHeight: 34, fontWeight: '600', color: colors.ink },
  h3: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.ink },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
});

const styles = StyleSheet.create({
  button: {
    minHeight: touch + 4,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.face, ...shadow },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ghost: { backgroundColor: 'transparent' },
  disabled: { backgroundColor: '#ECEAF3', shadowOpacity: 0, elevation: 0 },
  buttonText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  input: {
    minHeight: touch + 4,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontSize: 16,
    color: colors.ink,
  },
  inputError: { borderColor: '#E33D6E', borderWidth: 2 },
  errorText: { fontSize: 14, color: colors.danger, fontWeight: '500' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    ...shadow,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    height: 26,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    padding: space.xxl,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
  stateText: { fontSize: 15, color: colors.textMuted, textAlign: 'center' },
});
