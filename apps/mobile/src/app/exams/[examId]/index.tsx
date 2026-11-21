import type {
  Paginated,
  PaperExamDetail,
  PaperSheetView,
} from '@aquora/contracts';
import {
  Link,
  Redirect,
  Stack,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Badge, Button, Card, StateView, text } from '../../../components/ui';
import { api } from '../../../lib/api';
import { PAPER_EXAM_STATUS_LABEL } from '../../../lib/format';
import { useSession } from '../../../lib/session';
import { useApi } from '../../../lib/use-api';
import {
  missingCount,
  SHEET_STATUS_LABEL,
  sheetSummary,
} from '../../../scan/labels';
import { useScanQueue } from '../../../scan/queue-context';
import { colors, space } from '../../../theme';

const SHEET_TONE = {
  NEEDS_REVIEW: 'warning',
  CONFIRMED: 'success',
  REJECTED: 'draft',
} as const;

export default function PaperExamScreen() {
  const { status } = useSession();
  const router = useRouter();
  const { examId, memberCount } = useLocalSearchParams<{
    examId: string;
    memberCount?: string;
  }>();
  const { items, online, outcomes } = useScanQueue();
  const lastOutcome = outcomes.find((o) => o.examId === examId)?.id;
  const data = useApi(
    async () => {
      const [exam, sheets] = await Promise.all([
        api<PaperExamDetail>(`/paper-exams/${encodeURIComponent(examId)}`),
        api<Paginated<PaperSheetView>>(
          `/paper-exams/${encodeURIComponent(examId)}/sheets?pageSize=100`,
        ),
      ]);
      return { exam, sheets: sheets.data };
    },
    // Tải lại khi có ảnh vừa tải lên xong.
    [examId, lastOutcome],
  );

  if (status === 'signedOut') return <Redirect href="/login" />;
  if (data.loading)
    return <StateView kind="loading" title="Đang tải bài kiểm tra…" />;
  if (data.error && !data.data)
    return (
      <StateView
        kind="error"
        title="Không tải được bài kiểm tra"
        text={data.error.message}
        actionLabel="Thử lại"
        onAction={data.reload}
      />
    );

  if (!data.data) return null;
  const { exam, sheets } = data.data;
  const waiting = items.filter((i) => i.examId === examId).length;
  const review = sheets.filter((s) => s.status === 'NEEDS_REVIEW').length;
  const members = Number(memberCount);
  const scanning = exam.status === 'SCANNING';

  return (
    <>
      <Stack.Screen options={{ title: exam.title }} />
      <FlatList
        data={sheets}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={data.refreshing}
            onRefresh={data.reload}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            <Card>
              <View style={styles.row}>
                <Text style={[text.h3, { flex: 1 }]}>{exam.className}</Text>
                <Badge
                  label={PAPER_EXAM_STATUS_LABEL[exam.status]}
                  tone={scanning ? 'info' : 'draft'}
                />
              </View>
              <Text style={text.muted}>
                {sheets.length} phiếu đã quét
                {Number.isFinite(members)
                  ? ` · ${missingCount(members, sheets)} sinh viên chưa có phiếu`
                  : ''}
              </Text>
              {waiting > 0 ? (
                <Badge
                  label={`${waiting} ảnh chờ tải lên${online ? '' : ' · đang mất mạng'}`}
                  tone="warning"
                />
              ) : null}
              {scanning ? (
                <Button
                  label="Quét phiếu"
                  onPress={() =>
                    router.push({
                      pathname: '/exams/[examId]/scan',
                      params: { examId, title: exam.title },
                    })
                  }
                />
              ) : (
                <Text style={text.muted}>
                  {exam.status === 'DRAFT'
                    ? 'Chốt đề trên trang web trước khi quét phiếu.'
                    : 'Bài đã công bố điểm, không nhận thêm phiếu.'}
                </Text>
              )}
              {review > 0 ? (
                <Button
                  label={`Xem lại ${review} phiếu chưa chắc chắn`}
                  variant="secondary"
                  onPress={() =>
                    router.push({
                      pathname: '/exams/[examId]/review',
                      params: { examId },
                    })
                  }
                />
              ) : null}
            </Card>
            <Text style={text.muted}>Phiếu mới quét trước</Text>
          </View>
        }
        ListEmptyComponent={
          <StateView
            kind="empty"
            title="Chưa có phiếu nào"
            text="Bấm Quét phiếu để chụp phiếu trả lời của sinh viên."
          />
        }
        renderItem={({ item }) => (
          <Link
            href={{
              pathname: '/sheets/[sheetId]',
              params: { sheetId: item.id },
            }}
            asChild
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Mở phiếu ${sheetSummary(item)}`}
            >
              <Card>
                <View style={styles.row}>
                  <Text style={[text.body, { flex: 1 }]}>
                    {sheetSummary(item)}
                  </Text>
                  <Badge
                    label={SHEET_STATUS_LABEL[item.status]}
                    tone={SHEET_TONE[item.status]}
                  />
                </View>
              </Card>
            </Pressable>
          </Link>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: space.lg,
    gap: space.md,
    flexGrow: 1,
    backgroundColor: colors.bg,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
