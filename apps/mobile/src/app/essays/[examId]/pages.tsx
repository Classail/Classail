import type { EssayPageIssue, EssayPageView } from '@classail/contracts';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Button,
  Card,
  StateView,
  TextField,
  text,
} from '../../../components/ui';
import { ApiError, api } from '../../../lib/api';
import { useSession } from '../../../lib/session';
import { useApi } from '../../../lib/use-api';
import { colors, radius, space } from '../../../theme';

/** Nhãn từng lý do trang chờ xử lý; thiếu lý do nào thì typecheck báo. */
const ISSUE: Record<EssayPageIssue, string> = {
  QR_UNREADABLE: 'Không đọc được mã QR',
  WRONG_EXAM: 'Trang của bài khác',
  STUDENT_ID_UNREADABLE: 'Không đọc được MSSV',
  LOW_CONFIDENCE: 'Ô MSSV tô mờ',
  NOT_IN_ROSTER: 'MSSV không có trong danh sách lớp',
  SCRIPT_APPROVED: 'Bài làm của MSSV này đã duyệt',
};

/** Trang chờ xử lý (F30, RB-77): gán MSSV và số trang để gom vào bài làm, hoặc bỏ trang chụp nhầm. */
export default function EssayPagesScreen() {
  const { status } = useSession();
  const { examId } = useLocalSearchParams<{ examId: string }>();
  const pages = useApi(
    () =>
      api<EssayPageView[]>(
        `/essay-exams/${encodeURIComponent(examId)}/pages?status=NEEDS_REVIEW`,
      ),
    [examId],
  );

  if (status === 'signedOut') return <Redirect href="/login" />;
  const title = <Stack.Screen options={{ title: 'Trang chờ xử lý' }} />;
  if (pages.loading)
    return (
      <>
        {title}
        <StateView kind="loading" title="Đang tải trang chờ…" />
      </>
    );
  if (pages.error && !pages.data)
    return (
      <>
        {title}
        <StateView
          kind="error"
          title="Không tải được trang chờ"
          text={pages.error.message}
          actionLabel="Thử lại"
          onAction={pages.reload}
        />
      </>
    );

  return (
    <>
      {title}
      <FlatList
        data={pages.data ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={pages.refreshing}
            onRefresh={pages.reload}
          />
        }
        ListEmptyComponent={
          <StateView
            kind="empty"
            title="Không còn trang chờ"
            text="Mọi trang đã gom vào bài làm hoặc đã bỏ."
          />
        }
        renderItem={({ item }) => (
          <PageCard page={item} onDone={pages.reload} />
        )}
      />
    </>
  );
}

function PageCard({
  page,
  onDone,
}: {
  page: EssayPageView;
  onDone: () => void;
}) {
  const [studentId, setStudentId] = useState(page.studentId ?? '');
  const [pageNo, setPageNo] = useState(String(page.page ?? 1));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (reject: boolean) => {
    setBusy(true);
    setErrors({});
    try {
      await api(`/essay-pages/${encodeURIComponent(page.id)}`, {
        method: 'PATCH',
        body: reject
          ? { reject: true }
          : { studentId: studentId.trim(), page: Number(pageNo) },
      });
      onDone();
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(
          Object.fromEntries(e.fieldErrors.map((f) => [f.field, f.message])),
        );
        Alert.alert('Chưa xử lý được trang', e.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      {page.imageUrl ? (
        <Image
          source={{ uri: page.imageUrl }}
          style={styles.image}
          resizeMode="contain"
          accessibilityLabel="Ảnh trang chờ xử lý"
        />
      ) : (
        <Text style={text.muted}>Ảnh đã xoá</Text>
      )}
      <Text style={text.body}>
        {page.issues.map((i) => ISSUE[i] ?? i).join(' · ') || 'Chưa gom được'}
      </Text>
      <TextField
        label="MSSV"
        value={studentId}
        onChangeText={setStudentId}
        keyboardType="number-pad"
        error={errors.studentId}
      />
      <TextField
        label="Trang số"
        value={pageNo}
        onChangeText={setPageNo}
        keyboardType="number-pad"
        error={errors.page}
      />
      <View style={styles.actions}>
        <Button
          label="Gom vào bài làm"
          disabled={busy}
          onPress={() => void submit(false)}
        />
        <Button
          label="Bỏ trang"
          variant="ghost"
          disabled={busy}
          onPress={() => void submit(true)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: space.lg,
    gap: space.md,
    flexGrow: 1,
    backgroundColor: colors.bg,
  },
  image: {
    width: '100%',
    aspectRatio: 210 / 297,
    borderRadius: radius.sm,
    backgroundColor: colors.muted,
  },
  actions: { gap: space.sm },
});
