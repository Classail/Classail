import type {
  PaperSheetDetail,
  UpdatePaperSheetRequest,
} from '@classail/contracts';
import { PAPER_LIMITS } from '@classail/contracts';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Badge,
  Button,
  Card,
  StateView,
  TextField,
  text,
} from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';
import { useApi } from '../../lib/use-api';
import {
  ISSUE_LABEL,
  SHEET_STATUS_LABEL,
  sheetSummary,
} from '../../scan/labels';
import { colors, radius, space } from '../../theme';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

// Xem lại một phiếu (RB-50, RB-74): ảnh phiếu, sửa MSSV, mã đề, ô tô theo vị trí in rồi xác nhận hoặc loại.

export default function SheetScreen() {
  const { status } = useSession();
  const { sheetId } = useLocalSearchParams<{ sheetId: string }>();
  const router = useRouter();
  const sheet = useApi(
    () => api<PaperSheetDetail>(`/paper-sheets/${encodeURIComponent(sheetId)}`),
    [sheetId],
  );
  const [studentId, setStudentId] = useState('');
  const [versionCode, setVersionCode] = useState('');
  const [marks, setMarks] = useState<number[][]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sheet.data) return;
    setStudentId(sheet.data.studentId ?? '');
    setVersionCode(sheet.data.versionCode ?? '');
    setMarks(sheet.data.marks.map((row) => [...row]));
  }, [sheet.data]);

  if (status === 'signedOut') return <Redirect href="/login" />;
  if (sheet.loading)
    return <StateView kind="loading" title="Đang tải phiếu…" />;
  if (sheet.error && !sheet.data)
    return (
      <StateView
        kind="error"
        title="Không tải được phiếu"
        text={sheet.error.message}
        actionLabel="Thử lại"
        onAction={sheet.reload}
      />
    );
  const s = sheet.data;
  if (!s) return null;
  const editable = s.status === 'NEEDS_REVIEW' || s.status === 'CONFIRMED';

  const toggle = (q: number, j: number) =>
    setMarks((prev) =>
      prev.map((row, i) =>
        i !== q
          ? row
          : row.includes(j)
            ? row.filter((x) => x !== j)
            : [...row, j].sort(),
      ),
    );

  const save = async (status: 'CONFIRMED' | 'REJECTED') => {
    setError(null);
    if (
      status === 'CONFIRMED' &&
      !new RegExp(`^\\d{${PAPER_LIMITS.studentIdDigits}}$`).test(studentId)
    ) {
      setError(`MSSV gồm ${PAPER_LIMITS.studentIdDigits} chữ số.`);
      return;
    }
    const body: UpdatePaperSheetRequest =
      status === 'REJECTED'
        ? { status }
        : { studentId, versionCode, marks, status };
    setSaving(true);
    try {
      await api(`/paper-sheets/${encodeURIComponent(sheetId)}`, {
        method: 'PATCH',
        body,
      });
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không lưu được phiếu.');
    } finally {
      setSaving(false);
    }
  };

  const reject = () =>
    Alert.alert(
      'Loại phiếu này?',
      'Phiếu bị loại không tính điểm. Bạn vẫn xem lại được trong danh sách phiếu.',
      [
        { text: 'Huỷ', style: 'cancel' },
        {
          text: 'Loại phiếu',
          style: 'destructive',
          onPress: () => void save('REJECTED'),
        },
      ],
    );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Phiếu' }} />
      <Card>
        <View style={styles.row}>
          <Text style={[text.h3, { flex: 1 }]}>{sheetSummary(s)}</Text>
          <Badge
            label={SHEET_STATUS_LABEL[s.status]}
            tone={
              s.status === 'CONFIRMED'
                ? 'success'
                : s.status === 'REJECTED'
                  ? 'draft'
                  : 'warning'
            }
          />
        </View>
        {s.issues.length ? (
          <Text style={{ color: colors.warning }}>
            {s.issues.map((i) => ISSUE_LABEL[i]).join(' · ')}
          </Text>
        ) : null}
      </Card>
      {s.imageUrl ? (
        <Image
          source={{ uri: s.imageUrl }}
          style={styles.image}
          resizeMode="contain"
          accessibilityLabel="Ảnh phiếu trả lời"
        />
      ) : (
        <Card>
          <Text style={text.muted}>
            Ảnh phiếu đã được xoá 30 ngày sau khi công bố điểm; kết quả chấm giữ
            nguyên.
          </Text>
        </Card>
      )}
      {editable ? (
        <Card>
          <TextField
            label="MSSV"
            value={studentId}
            onChangeText={setStudentId}
            keyboardType="number-pad"
            maxLength={PAPER_LIMITS.studentIdDigits}
          />
          <TextField
            label="Mã đề"
            value={versionCode}
            onChangeText={setVersionCode}
            keyboardType="number-pad"
            maxLength={PAPER_LIMITS.versionCodeDigits}
          />
          <Text style={text.h3}>Ô đã tô (theo thứ tự in trên phiếu)</Text>
          {marks.map((row, q) => (
            <View key={q} style={styles.markRow}>
              <Text style={styles.qLabel}>{q + 1}</Text>
              {LETTERS.map((letter, j) => {
                const on = row.includes(j);
                return (
                  <Pressable
                    key={letter}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`Câu ${q + 1} ô ${letter}`}
                    onPress={() => toggle(q, j)}
                    style={[styles.bubble, on && styles.bubbleOn]}
                  >
                    <Text style={[styles.bubbleText, on && { color: '#fff' }]}>
                      {letter}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label="Xác nhận phiếu"
            onPress={() => void save('CONFIRMED')}
            loading={saving}
          />
          <Button
            label="Loại phiếu"
            variant="ghost"
            onPress={reject}
            disabled={saving}
          />
        </Card>
      ) : (
        <Text style={text.muted}>
          Phiếu đã loại. Mở trên trang web nếu cần khôi phục.
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  image: {
    width: '100%',
    aspectRatio: 210 / 297,
    borderRadius: radius.md,
    backgroundColor: colors.muted,
  },
  markRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  qLabel: {
    width: 28,
    textAlign: 'right',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  bubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#B9B5CF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  bubbleOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  bubbleText: { fontWeight: '600', color: colors.ink },
  error: { color: colors.danger, fontWeight: '500' },
});
