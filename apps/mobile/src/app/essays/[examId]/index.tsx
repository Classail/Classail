import type {
  ApproveConfidentResponse,
  EssayExamDetail,
  EssayPageView,
  EssayScriptView,
} from '@classail/contracts';
import {
  Link,
  Redirect,
  Stack,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Badge, Button, Card, StateView, text } from '../../../components/ui';
import { ApiError, api } from '../../../lib/api';
import { ESSAY_EXAM_STATUS_LABEL, formatPoints } from '../../../lib/format';
import { useSession } from '../../../lib/session';
import { useApi } from '../../../lib/use-api';
import {
  documentScannerAvailable,
  scanDocumentPages,
} from '../../../scan/document-scanner';
import {
  IMAGE_TOO_LARGE_MESSAGE,
  imageTooLarge,
  readImageBytes,
} from '../../../scan/image-limits';
import { ESSAY_SCRIPT_STATUS_LABEL } from '../../../scan/labels';
import { useScanQueue } from '../../../scan/queue-context';
import { QueueNotices } from '../../../components/queue-notices';
import { colors, space } from '../../../theme';

const SCRIPT_TONE = {
  INCOMPLETE: 'warning',
  AI_PENDING: 'info',
  NEEDS_REVIEW: 'draft',
  APPROVED: 'success',
} as const;

/**
 * Một bài tự luận trên app (F30, BRD v0.9 BR-TEA-15, RB-76 đến RB-82): chụp các trang bài làm (trình quét tài liệu
 * của máy, hoặc camera), xem bài làm theo MSSV, xử lý trang chờ, duyệt hàng loạt và công bố.
 */
export default function EssayExamScreen() {
  const { status } = useSession();
  const router = useRouter();
  const { examId } = useLocalSearchParams<{ examId: string }>();
  const { queue, items, online, outcomes } = useScanQueue();
  const [busy, setBusy] = useState(false);
  const lastOutcome = outcomes.find((o) => o.examId === examId)?.id;
  const id = encodeURIComponent(examId);
  // Đề lưu lại để chụp được khi mất mạng; bài làm, trang chờ (có MSSV, họ tên) không lưu (SCRUM-183).
  const examQ = useApi(
    () => api<EssayExamDetail>(`/essay-exams/${id}`),
    [examId, lastOutcome],
    { cacheKey: `essay-exam-${examId}` },
  );
  const lists = useApi(async () => {
    const [scripts, pages] = await Promise.all([
      api<EssayScriptView[]>(`/essay-exams/${id}/scripts`),
      api<EssayPageView[]>(`/essay-exams/${id}/pages?status=NEEDS_REVIEW`),
    ]);
    return { scripts, pages };
  }, [examId, lastOutcome]);
  const data = {
    reload: () => {
      examQ.reload();
      lists.reload();
    },
    refreshing: examQ.refreshing || lists.refreshing,
  };

  if (status === 'signedOut') return <Redirect href="/login" />;
  if (examQ.loading)
    return <StateView kind="loading" title="Đang tải bài tự luận…" />;
  if (examQ.error && !examQ.data)
    return (
      <StateView
        kind="error"
        title="Không tải được bài tự luận"
        text={examQ.error.message}
        actionLabel="Thử lại"
        onAction={data.reload}
      />
    );
  if (!examQ.data) return null;

  const exam = examQ.data;
  const scripts = lists.data?.scripts ?? [];
  const pages = lists.data?.pages ?? [];
  const collecting = exam.status === 'COLLECTING';
  const waiting = items.filter((i) => i.examId === examId).length;
  const approved = scripts.filter((s) => s.status === 'APPROVED').length;

  const scan = async () => {
    try {
      const uris = await scanDocumentPages();
      let tooLarge = 0;
      for (const uri of uris) {
        // Máy 48 MP cho ảnh quá 10 MB: máy chủ từ chối (413), nên chặn ngay khi chụp.
        if (imageTooLarge(await readImageBytes(uri))) {
          tooLarge += 1;
          continue;
        }
        await queue.enqueue(examId, uri, 'essay');
      }
      if (tooLarge)
        Alert.alert(
          `${tooLarge} trang chưa được nhận`,
          IMAGE_TOO_LARGE_MESSAGE,
        );
      if (uris.length > tooLarge) void queue.kick();
    } catch {
      Alert.alert(
        'Không mở được trình quét',
        'Dùng Chụp bằng camera để chụp từng trang.',
      );
    }
  };

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    try {
      Alert.alert('Xong', await action());
      data.reload();
    } catch (e) {
      Alert.alert(
        'Chưa làm được',
        e instanceof ApiError ? e.message : 'Có lỗi xảy ra. Thử lại sau.',
      );
    } finally {
      setBusy(false);
    }
  };

  const approveConfident = () =>
    run(async () => {
      const r = await api<ApproveConfidentResponse>(
        `/essay-exams/${id}/approve-confident`,
        { method: 'POST' },
      );
      return r.approvedCount
        ? `Đã duyệt ${r.approvedCount} bài; ${r.skippedCount} bài cần duyệt từng bài.`
        : 'Không có bài nào đủ chắc chắn để duyệt hàng loạt.';
    });

  const publish = () =>
    Alert.alert(
      'Công bố điểm?',
      'Điểm thang 10 vào bảng điểm lớp, sinh viên xem được điểm và nhận xét. Sau khi công bố không sửa điểm được nữa.',
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Công bố',
          onPress: () =>
            void run(async () => {
              await api(`/essay-exams/${id}/publish`, { method: 'POST' });
              return 'Đã công bố điểm.';
            }),
        },
      ],
    );

  return (
    <>
      <Stack.Screen options={{ title: exam.title }} />
      <FlatList
        data={scripts}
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
                  label={ESSAY_EXAM_STATUS_LABEL[exam.status]}
                  tone={collecting ? 'info' : 'draft'}
                />
              </View>
              <Text style={text.muted}>
                {exam.questions.length} câu · {exam.pageCount} trang mỗi bài ·{' '}
                {scripts.length} bài làm · {approved} đã duyệt
              </Text>
              {waiting > 0 ? (
                <Badge
                  label={`${waiting} trang chờ tải lên${online ? '' : ' · đang mất mạng'}`}
                  tone="warning"
                />
              ) : null}
              {collecting ? (
                <>
                  {documentScannerAvailable() ? (
                    <Button
                      label="Quét các trang bài làm"
                      onPress={() => void scan()}
                    />
                  ) : null}
                  <Button
                    label="Chụp bằng camera"
                    variant={
                      documentScannerAvailable() ? 'secondary' : 'primary'
                    }
                    onPress={() =>
                      router.push({
                        pathname: '/exams/[examId]/scan',
                        params: { examId, title: exam.title, kind: 'essay' },
                      })
                    }
                  />
                </>
              ) : (
                <Text style={text.muted}>
                  {exam.status === 'DRAFT'
                    ? 'Chốt đề trên trang web trước khi chụp bài làm.'
                    : 'Bài đã công bố điểm, không nhận thêm trang.'}
                </Text>
              )}
              {pages.length > 0 ? (
                <Button
                  label={`Xử lý ${pages.length} trang chờ`}
                  variant="secondary"
                  onPress={() =>
                    router.push({
                      pathname: '/essays/[examId]/pages',
                      params: { examId },
                    })
                  }
                />
              ) : null}
              {collecting && scripts.length > 0 ? (
                <View style={styles.actions}>
                  <Button
                    label="Duyệt bài chắc chắn"
                    variant="secondary"
                    disabled={busy}
                    onPress={() => void approveConfident()}
                  />
                  <Button
                    label="Công bố điểm"
                    variant="ghost"
                    disabled={busy}
                    onPress={publish}
                  />
                </View>
              ) : null}
            </Card>
            <QueueNotices examId={examId} />
            {lists.error && !lists.data ? (
              <Text style={text.muted}>
                Chưa tải được bài làm ({lists.error.message}). Vẫn chụp được;
                kéo xuống để tải lại khi có mạng.
              </Text>
            ) : null}
            <Text style={text.muted}>Bài làm theo MSSV</Text>
          </View>
        }
        ListEmptyComponent={
          <StateView
            kind="empty"
            title="Chưa có bài làm"
            text="Quét từng trang phiếu tự luận; các trang được gom theo MSSV in trong mã QR hoặc tô trên phiếu."
          />
        }
        renderItem={({ item }) => (
          <Link
            href={{
              pathname: '/essay-scripts/[scriptId]',
              params: { scriptId: item.id },
            }}
            asChild
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Mở bài làm ${item.studentId ?? ''}`}
            >
              <Card>
                <View style={styles.row}>
                  <Text style={[text.body, { flex: 1 }]}>
                    {[item.studentId, item.studentName]
                      .filter(Boolean)
                      .join(' · ') || 'Chưa rõ sinh viên'}
                  </Text>
                  <Badge
                    label={ESSAY_SCRIPT_STATUS_LABEL[item.status]}
                    tone={SCRIPT_TONE[item.status]}
                  />
                </View>
                <Text style={text.muted}>
                  {item.pagesReceived}/{exam.pageCount} trang
                  {item.grade10 !== null
                    ? ` · ${formatPoints(item.grade10)} điểm`
                    : ''}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  actions: { gap: space.sm },
});
