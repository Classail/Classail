import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useScanQueue } from '../scan/queue-context';
import { colors, radius, space } from '../theme';
import { Button } from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Báo về ảnh trong hàng đợi (SCRUM-183, RB-73): ảnh sắp bị xoá vì quá 7 ngày chưa gửi được, ảnh đã bị xoá vì quá hạn,
 * và ảnh máy chủ từ chối (không thấy mốc góc, bài không còn nhận). `examId` có thì chỉ báo của bài đó. Giảng viên bấm
 * "Đã xem" để ẩn các báo đã đọc trong lần mở màn này.
 */
export function QueueNotices({ examId }: { examId?: string }) {
  const { expiring, outcomes, online } = useScanQueue();
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const mine = (e: { examId: string }) => !examId || e.examId === examId;

  const soon = expiring.filter(mine);
  const dropped = outcomes.filter(
    (o) => o.kind === 'dropped' && mine(o) && !seen.has(o.id),
  );
  const expired = outcomes.filter(
    (o) => o.kind === 'expired' && mine(o) && !seen.has(o.id),
  );
  if (!soon.length && !dropped.length && !expired.length) return null;

  const firstDeadline = soon.length
    ? Math.min(...soon.map((i) => new Date(i.createdAt).getTime() + 7 * DAY_MS))
    : 0;
  const hoursLeft = Math.max(
    1,
    Math.round((firstDeadline - Date.now()) / 36e5),
  );

  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      {soon.length ? (
        <Text style={styles.text}>
          {soon.length} ảnh chưa gửi được sẽ bị xoá sau khoảng {hoursLeft} giờ
          nữa (giữ tối đa 7 ngày).{' '}
          {online
            ? 'App đang thử gửi lại.'
            : 'Hãy kết nối mạng để ảnh được gửi đi.'}
        </Text>
      ) : null}
      {expired.length ? (
        <Text style={styles.text}>
          {expired.length} ảnh quá 7 ngày chưa gửi được đã bị xoá khỏi máy. Chụp
          lại các phiếu, trang đó.
        </Text>
      ) : null}
      {dropped.length ? (
        <View style={{ gap: space.xs }}>
          <Text style={styles.text}>
            Máy chủ không nhận {dropped.length} ảnh; ảnh đã bị bỏ, cần chụp lại:
          </Text>
          {[...new Set(dropped.map((o) => o.kind === 'dropped' && o.message))]
            .filter(Boolean)
            .map((m) => (
              <Text key={String(m)} style={styles.item}>
                • {m}
              </Text>
            ))}
        </View>
      ) : null}
      {dropped.length || expired.length ? (
        <Button
          label="Đã xem"
          variant="ghost"
          onPress={() =>
            setSeen(
              (prev) =>
                new Set([
                  ...prev,
                  ...[...dropped, ...expired].map((o) => o.id),
                ]),
            )
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: space.md,
    gap: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.warningBg,
  },
  text: { color: colors.warning, fontSize: 15, lineHeight: 22 },
  item: { color: colors.warning, fontSize: 14, lineHeight: 20 },
});
