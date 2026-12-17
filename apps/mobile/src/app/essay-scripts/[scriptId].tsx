import {
  ESSAY_LIMITS,
  incompleteScoreRows,
  manualLabel,
  scoreEventSummary,
  type EssayExamDetail,
  type EssayScriptDetail,
} from '@classail/contracts';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Badge, Button, Card, StateView, text } from '../../components/ui';
import { ApiError, api } from '../../lib/api';
import { formatPoints } from '../../lib/format';
import { useSession } from '../../lib/session';
import { useApi } from '../../lib/use-api';
import { ESSAY_SCRIPT_STATUS_LABEL } from '../../scan/labels';
import { colors, radius, space } from '../../theme';

interface Draft {
  scores: string[];
  comment: string;
  dirty: boolean;
}

function draftsOf(s: EssayScriptDetail, e: EssayExamDetail): Draft[] {
  return e.questions.map((q) => {
    const a = s.answers.find((x) => x.questionIndex === q.index);
    const base =
      a?.finalScores ?? (a && !a.needsManual ? a.aiScores : null) ?? [];
    return {
      scores: q.rubric.map((_, i) => {
        const v = base.find((x) => x.criterion === i);
        return v ? String(v.points) : '';
      }),
      comment: a?.finalComment ?? a?.aiComment ?? '',
      dirty: false,
    };
  });
}

/** Số nhập kiểu Việt Nam (1,5) hay kiểu máy (1.5) đều nhận. */
const toNumber = (v: string) => Number(v.replace(',', '.'));

/**
 * Duyệt một bài làm tự luận trên app (F30, RB-78, RB-79, RB-82): ảnh câu trả lời, chữ AI chép, điểm gợi ý; sửa điểm
 * từng tiêu chí, nhận xét, rồi duyệt. Duyệt xong mở bài chờ duyệt tiếp theo.
 */
export default function EssayScriptScreen() {
  const { status } = useSession();
  const router = useRouter();
  const { scriptId } = useLocalSearchParams<{ scriptId: string }>();
  const data = useApi(async () => {
    const script = await api<EssayScriptDetail>(
      `/essay-scripts/${encodeURIComponent(scriptId)}`,
    );
    const exam = await api<EssayExamDetail>(
      `/essay-exams/${encodeURIComponent(script.examId)}`,
    );
    return { script, exam };
  }, [scriptId]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  /** Câu đang mở lịch sử điểm (RB-82). */
  const [historyOpen, setHistoryOpen] = useState<number | null>(null);

  useEffect(() => {
    if (data.data) setDrafts(draftsOf(data.data.script, data.data.exam));
  }, [data.data]);

  if (status === 'signedOut') return <Redirect href="/login" />;
  if (data.loading || (data.data && drafts.length === 0))
    return <StateView kind="loading" title="Đang tải bài làm…" />;
  if (data.error || !data.data)
    return (
      <StateView
        kind="error"
        title="Không tải được bài làm"
        text={data.error?.message}
        actionLabel="Thử lại"
        onAction={data.reload}
      />
    );

  const { script: s, exam: e } = data.data;
  const locked = e.status === 'PUBLISHED' || s.status === 'AI_PENDING';

  const change = (i: number, patch: Partial<Draft>) =>
    setDrafts((prev) =>
      prev.map((d, j) => (j === i ? { ...d, ...patch, dirty: true } : d)),
    );

  const submit = async (approve: boolean) => {
    const blank = incompleteScoreRows(drafts);
    if (blank.length) {
      Alert.alert(
        'Còn ô điểm trống',
        `Nhập đủ điểm các tiêu chí của câu ${blank.map((i) => e.questions[i].index + 1).join(', ')}.`,
      );
      return;
    }
    const answers = drafts.flatMap((d, i) =>
      d.dirty
        ? [
            {
              questionIndex: e.questions[i].index,
              scores: d.scores.map((v, c) => ({
                criterion: c,
                points: toNumber(v),
              })),
              comment: d.comment.trim(),
            },
          ]
        : [],
    );
    setBusy(true);
    try {
      await api<EssayScriptDetail>(
        `/essay-scripts/${encodeURIComponent(s.id)}`,
        { method: 'PATCH', body: { answers, approve } },
      );
      if (!approve) {
        data.reload();
        return;
      }
      const list = await api<{ id: string; status: string }[]>(
        `/essay-exams/${encodeURIComponent(e.id)}/scripts`,
      );
      const next = list.find(
        (x) => x.status === 'NEEDS_REVIEW' && x.id !== s.id,
      );
      if (next)
        router.replace({
          pathname: '/essay-scripts/[scriptId]',
          params: { scriptId: next.id },
        });
      else router.back();
    } catch (err) {
      Alert.alert(
        'Chưa lưu được điểm',
        err instanceof ApiError ? err.message : 'Có lỗi xảy ra. Thử lại sau.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Bài làm' }} />
      <ScrollView contentContainerStyle={styles.list}>
        <Card>
          <Text style={text.h3}>{s.studentName ?? 'Ngoài danh sách lớp'}</Text>
          <View style={styles.row}>
            <Badge label={ESSAY_SCRIPT_STATUS_LABEL[s.status]} />
            <Text style={text.muted}>
              {s.pagesReceived}/{e.pageCount} trang
              {s.grade10 !== null
                ? ` · đã duyệt ${formatPoints(s.grade10)} điểm`
                : ''}
            </Text>
          </View>
          {s.status === 'AI_PENDING' ? (
            <Text style={text.muted}>
              AI đang gợi ý điểm; kéo xuống để tải lại sau ít phút.
            </Text>
          ) : null}
        </Card>

        {e.questions.map((q, i) => {
          const a = s.answers.find((x) => x.questionIndex === q.index);
          const d = drafts[i];
          const image = s.answerImageUrls[i];
          return (
            <Card key={q.index}>
              <View style={styles.row}>
                <Text style={[text.h3, { flex: 1 }]}>
                  Câu {q.index + 1} · tối đa {formatPoints(q.maxPoints)}
                </Text>
                {a?.needsManual !== false ? (
                  <Badge
                    label={manualLabel(a?.manualReason ?? null)}
                    tone="warning"
                  />
                ) : a.aiConfidence !== null ? (
                  <Badge
                    label={`AI ${Math.round(a.aiConfidence * 100)}%`}
                    tone="info"
                  />
                ) : null}
              </View>
              {image ? (
                <Image
                  source={{ uri: image }}
                  style={styles.image}
                  resizeMode="contain"
                  accessibilityLabel={`Ảnh câu trả lời câu ${q.index + 1}`}
                />
              ) : (
                <Text style={text.muted}>Chưa có ảnh câu trả lời.</Text>
              )}
              {a?.transcript ? (
                <Text style={text.body}>AI chép: {a.transcript}</Text>
              ) : null}
              {q.rubric.map((c, ci) => {
                const ai = a?.aiScores?.find((x) => x.criterion === ci);
                return (
                  <View key={ci} style={styles.criterion}>
                    <Text style={[text.body, { flex: 1 }]}>
                      {c.description}
                      <Text style={text.muted}>
                        {' '}
                        (tối đa {formatPoints(c.points)}
                        {ai ? `, AI ${formatPoints(ai.points)}` : ''})
                      </Text>
                    </Text>
                    <TextInput
                      style={styles.score}
                      keyboardType="decimal-pad"
                      editable={!locked}
                      value={d.scores[ci]}
                      accessibilityLabel={`Điểm tiêu chí ${ci + 1} câu ${q.index + 1}`}
                      onChangeText={(v) =>
                        change(i, {
                          scores: d.scores.map((x, k) => (k === ci ? v : x)),
                        })
                      }
                    />
                  </View>
                );
              })}
              <TextInput
                style={styles.comment}
                multiline
                editable={!locked}
                maxLength={ESSAY_LIMITS.commentMaxLength}
                placeholder="Nhận xét cho sinh viên"
                placeholderTextColor="#8A86A6"
                value={d.comment}
                accessibilityLabel={`Nhận xét câu ${q.index + 1}`}
                onChangeText={(v) => change(i, { comment: v })}
              />
              {a && a.history.length > 0 ? (
                <View style={{ gap: space.xs }}>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => setHistoryOpen(historyOpen === i ? null : i)}
                  >
                    <Text style={styles.link}>
                      {historyOpen === i ? 'Ẩn' : 'Xem'} lịch sử điểm (
                      {a.history.length})
                    </Text>
                  </Pressable>
                  {historyOpen === i
                    ? a.history.map((e, k) => (
                        <Text key={k} style={text.muted}>
                          {new Date(e.at).toLocaleString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}{' '}
                          · {scoreEventSummary(e)}
                        </Text>
                      ))
                    : null}
                </View>
              ) : null}
            </Card>
          );
        })}

        {!locked ? (
          <View style={{ gap: space.sm }}>
            <Button
              label="Duyệt bài này"
              disabled={busy}
              onPress={() => void submit(true)}
            />
            <Button
              label="Lưu, chưa duyệt"
              variant="secondary"
              disabled={busy || !drafts.some((d) => d.dirty)}
              onPress={() => void submit(false)}
            />
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, gap: space.md, backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  image: {
    width: '100%',
    aspectRatio: 2.2,
    borderRadius: radius.sm,
    backgroundColor: colors.muted,
  },
  criterion: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  link: { color: colors.brand, fontSize: 15, fontWeight: '600' },
  score: {
    width: 72,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    textAlign: 'center',
    fontSize: 17,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  comment: {
    minHeight: 72,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: space.sm,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.surface,
    textAlignVertical: 'top',
  },
});
