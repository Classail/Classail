import type { ClassSummary, Paginated } from '@classail/contracts';
import { Link, Redirect, Stack } from 'expo-router';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button, Card, StateView, text } from '../components/ui';
import { QueueNotices } from '../components/queue-notices';
import { api } from '../lib/api';
import { appVersionLabel } from '../lib/app-info';
import { classMeta } from '../lib/format';
import { useSession } from '../lib/session';
import { useApi } from '../lib/use-api';
import { useScanQueue } from '../scan/queue-context';
import { colors, space } from '../theme';

export default function ClassesScreen() {
  const { status, me, offline, signOut } = useSession();
  const { items: waiting } = useScanQueue();
  const classes = useApi(
    () => api<Paginated<ClassSummary>>('/classes?archived=false&pageSize=100'),
    [status],
    { cacheKey: me ? `classes-${me.id}` : undefined },
  );

  // Đăng xuất khi còn ảnh chưa gửi: ảnh được giữ cho tài khoản này, gửi khi đăng nhập lại (tối đa 7 ngày).
  const confirmSignOut = () => {
    if (!waiting.length) return void signOut();
    Alert.alert(
      'Còn ảnh chưa gửi',
      `${waiting.length} ảnh của bạn chưa gửi lên máy chủ. Ảnh được giữ trên máy và chỉ gửi khi bạn đăng nhập lại (tối đa 7 ngày); tài khoản khác đăng nhập trên máy này sẽ không gửi các ảnh đó.`,
      [
        { text: 'Ở lại', style: 'cancel' },
        {
          text: 'Vẫn đăng xuất',
          style: 'destructive',
          onPress: () => void signOut(),
        },
      ],
    );
  };

  if (status === 'loading')
    return <StateView kind="loading" title="Đang mở…" />;
  if (status === 'signedOut') return <Redirect href="/login" />;

  const header = (
    <Stack.Screen
      options={{
        headerRight: () => (
          <Button label="Đăng xuất" variant="ghost" onPress={confirmSignOut} />
        ),
      }}
    />
  );

  if (classes.loading)
    return (
      <>
        {header}
        <StateView kind="loading" title="Đang tải lớp…" />
      </>
    );
  if (classes.error && !classes.data)
    return (
      <>
        {header}
        <StateView
          kind="error"
          title="Không tải được danh sách lớp"
          text={classes.error.message}
          actionLabel="Thử lại"
          onAction={classes.reload}
        />
      </>
    );

  const items = classes.data?.data ?? [];
  return (
    <>
      {header}
      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={classes.refreshing}
            onRefresh={classes.reload}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: space.sm, marginBottom: space.sm }}>
            {offline || classes.stale ? (
              <Text style={styles.offline}>
                Đang mất mạng: hiện danh sách lần cuối tải được. Vẫn chụp phiếu
                được, ảnh tự gửi khi có mạng.
              </Text>
            ) : null}
            <QueueNotices />
            <Text style={text.muted}>
              {me?.name} · {items.length} lớp đang hoạt động
            </Text>
          </View>
        }
        ListFooterComponent={
          <Text
            style={[text.muted, styles.version]}
            accessibilityLabel={`Phiên bản ${appVersionLabel()}`}
          >
            Classail Giảng viên {appVersionLabel()}
          </Text>
        }
        ListEmptyComponent={
          <StateView
            kind="empty"
            title="Chưa có lớp nào"
            text="Tạo lớp và nhập danh sách sinh viên trên trang web Classail, rồi kéo xuống để tải lại."
          />
        }
        renderItem={({ item }) => (
          <Link
            href={{
              pathname: '/classes/[classId]',
              params: {
                classId: item.id,
                name: item.name,
                memberCount: String(item.memberCount),
              },
            }}
            asChild
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Mở lớp ${item.name}`}
            >
              <Card>
                <Text style={text.h3}>{item.name}</Text>
                <View style={styles.row}>
                  <Text style={text.muted}>
                    {classMeta(item) || 'Chưa phân loại'}
                  </Text>
                  <Text style={text.muted}>{item.memberCount} sinh viên</Text>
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
  offline: {
    color: colors.warning,
    backgroundColor: colors.warningBg,
    padding: space.md,
    borderRadius: 12,
    fontSize: 14,
  },
  version: { textAlign: 'center', fontSize: 12, marginTop: space.lg },
  list: {
    padding: space.lg,
    gap: space.md,
    flexGrow: 1,
    backgroundColor: colors.bg,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
});
