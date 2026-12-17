import type { Paginated, PaperExamSummary } from '@classail/contracts';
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
import { Badge, Button, Card, StateView, text } from '../../components/ui';
import { api } from '../../lib/api';
import { PAPER_EXAM_STATUS_LABEL } from '../../lib/format';
import { useSession } from '../../lib/session';
import { useApi } from '../../lib/use-api';
import { colors, space } from '../../theme';

const TONE = {
  DRAFT: 'draft',
  SCANNING: 'info',
  PUBLISHED: 'success',
} as const;

export default function ClassPaperExamsScreen() {
  const { status } = useSession();
  const router = useRouter();
  const { classId, name, memberCount } = useLocalSearchParams<{
    classId: string;
    name?: string;
    memberCount?: string;
  }>();
  const exams = useApi(
    () =>
      api<Paginated<PaperExamSummary>>(
        `/paper-exams?classId=${encodeURIComponent(classId)}&pageSize=100`,
      ),
    [classId],
    { cacheKey: `paper-exams-${classId}` },
  );

  if (status === 'signedOut') return <Redirect href="/login" />;
  // Bài tự luận (F30) có màn riêng; nút luôn hiện, kể cả khi danh sách trắc nghiệm lỗi.
  const essays = (
    <View style={styles.essays}>
      <Button
        label="Bài tự luận của lớp"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: '/class-essays/[classId]',
            params: { classId, name: name ?? '' },
          })
        }
      />
    </View>
  );
  const title = (
    <>
      <Stack.Screen options={{ title: name ?? 'Bài kiểm tra giấy' }} />
      {essays}
    </>
  );

  if (exams.loading)
    return (
      <>
        {title}
        <StateView kind="loading" title="Đang tải bài kiểm tra…" />
      </>
    );
  if (exams.error && !exams.data) {
    // Máy chủ chưa bật chức năng (route trả 501 khi khung còn TODO): báo rõ, không hiện dữ liệu giả.
    const notReady = exams.error.code === 'NOT_IMPLEMENTED';
    return (
      <>
        {title}
        <StateView
          kind={notReady ? 'info' : 'error'}
          title={
            notReady
              ? 'Bài kiểm tra giấy sắp có'
              : 'Không tải được bài kiểm tra giấy'
          }
          text={
            notReady
              ? 'Máy chủ chưa bật chức năng bài kiểm tra giấy. Khi giảng viên tạo được bài trên web, bài sẽ hiện ở đây.'
              : exams.error.message
          }
          actionLabel="Thử lại"
          onAction={exams.reload}
        />
      </>
    );
  }

  const items = exams.data?.data ?? [];
  return (
    <>
      {title}
      <FlatList
        data={items}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={exams.refreshing}
            onRefresh={exams.reload}
          />
        }
        ListEmptyComponent={
          <StateView
            kind="empty"
            title="Lớp chưa có bài kiểm tra giấy"
            text="Tạo bài kiểm tra từ một quiz đã xuất bản trên trang web, in đề và phiếu, rồi quét phiếu bằng ứng dụng này."
          />
        }
        renderItem={({ item }) => (
          <Link
            href={{
              pathname: '/exams/[examId]',
              params: { examId: item.id, memberCount: memberCount ?? '' },
            }}
            asChild
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Mở bài ${item.title}`}
            >
              <Card>
                <View style={styles.row}>
                  <Text style={[text.h3, { flex: 1 }]}>{item.title}</Text>
                  <Badge
                    label={PAPER_EXAM_STATUS_LABEL[item.status]}
                    tone={TONE[item.status]}
                  />
                </View>
                <Text style={text.muted}>
                  {item.questionCount} câu · {item.versionCount} mã đề ·{' '}
                  {item.sheetCount} phiếu đã quét
                </Text>
                {item.needsReviewCount > 0 ? (
                  <Badge
                    label={`${item.needsReviewCount} phiếu cần xem lại`}
                    tone="warning"
                  />
                ) : null}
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
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  essays: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    backgroundColor: colors.bg,
  },
});
