import type { EssayExamSummary, Paginated } from '@classail/contracts';
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Badge, Card, StateView, text } from '../../components/ui';
import { api } from '../../lib/api';
import { ESSAY_EXAM_STATUS_LABEL } from '../../lib/format';
import { useSession } from '../../lib/session';
import { useApi } from '../../lib/use-api';
import { colors, space } from '../../theme';

const TONE = {
  DRAFT: 'draft',
  COLLECTING: 'info',
  PUBLISHED: 'success',
} as const;

/** Bài tự luận trên giấy của một lớp (F30): chọn bài để chụp trang và duyệt điểm. Soạn đề, rubric trên web. */
export default function ClassEssayExamsScreen() {
  const { status } = useSession();
  const { classId, name } = useLocalSearchParams<{
    classId: string;
    name?: string;
  }>();
  const exams = useApi(
    () =>
      api<Paginated<EssayExamSummary>>(
        `/essay-exams?classId=${encodeURIComponent(classId)}&pageSize=100`,
      ),
    [classId],
    { cacheKey: `essay-exams-${classId}` },
  );

  if (status === 'signedOut') return <Redirect href="/login" />;
  const title = (
    <Stack.Screen
      options={{ title: name ? `Tự luận · ${name}` : 'Bài tự luận' }}
    />
  );
  if (exams.loading)
    return (
      <>
        {title}
        <StateView kind="loading" title="Đang tải bài tự luận…" />
      </>
    );
  if (exams.error && !exams.data)
    return (
      <>
        {title}
        <StateView
          kind="error"
          title="Không tải được bài tự luận"
          text={exams.error.message}
          actionLabel="Thử lại"
          onAction={exams.reload}
        />
      </>
    );

  return (
    <>
      {title}
      <FlatList
        data={exams.data?.data ?? []}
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
            title="Lớp chưa có bài tự luận"
            text="Soạn bài tự luận và rubric trên trang web, chốt đề và in phiếu, rồi chụp bài làm bằng ứng dụng này."
          />
        }
        renderItem={({ item }) => (
          <Link
            href={{ pathname: '/essays/[examId]', params: { examId: item.id } }}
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
                    label={ESSAY_EXAM_STATUS_LABEL[item.status]}
                    tone={TONE[item.status]}
                  />
                </View>
                <Text style={text.muted}>
                  {item.questionCount} câu · {item.pageCount} trang mỗi bài ·{' '}
                  {item.scriptCount} bài làm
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
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});
