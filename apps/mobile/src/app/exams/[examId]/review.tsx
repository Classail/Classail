import type { Paginated, PaperSheetView } from '@classail/contracts';
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
} from 'react-native';
import { Card, StateView, text } from '../../../components/ui';
import { api } from '../../../lib/api';
import { fetchAllPages, MAX_PAGE_SIZE } from '../../../lib/paging';
import { useSession } from '../../../lib/session';
import { useApi } from '../../../lib/use-api';
import { ISSUE_LABEL, sheetSummary } from '../../../scan/labels';
import { colors, space } from '../../../theme';

export default function ReviewQueueScreen() {
  const { status } = useSession();
  const { examId } = useLocalSearchParams<{ examId: string }>();
  // Lấy đủ mọi trang của hàng chờ, không chỉ 100 phiếu đầu (RB-74).
  const sheets = useApi(
    () =>
      fetchAllPages((page) =>
        api<Paginated<PaperSheetView>>(
          `/paper-exams/${encodeURIComponent(examId)}/sheets?status=NEEDS_REVIEW&pageSize=${MAX_PAGE_SIZE}&page=${page}`,
        ),
      ),
    [examId],
  );

  if (status === 'signedOut') return <Redirect href="/login" />;
  if (sheets.loading)
    return <StateView kind="loading" title="Đang tải hàng chờ…" />;
  if (sheets.error && !sheets.data)
    return (
      <StateView
        kind="error"
        title="Không tải được hàng chờ"
        text={sheets.error.message}
        actionLabel="Thử lại"
        onAction={sheets.reload}
      />
    );

  return (
    <>
      <Stack.Screen options={{ title: 'Phiếu cần xem lại' }} />
      <FlatList
        data={sheets.data ?? []}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={sheets.refreshing}
            onRefresh={sheets.reload}
          />
        }
        ListEmptyComponent={
          <StateView
            kind="empty"
            title="Không còn phiếu nào cần xem lại"
            text="Mọi phiếu đã được xác nhận hoặc loại."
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
              accessibilityLabel={`Xem lại phiếu ${sheetSummary(item)}`}
            >
              <Card>
                <Text style={text.h3}>{sheetSummary(item)}</Text>
                <Text style={{ color: colors.warning, fontSize: 14 }}>
                  {item.issues.map((i) => ISSUE_LABEL[i]).join(' · ')}
                </Text>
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
});
