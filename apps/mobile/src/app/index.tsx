import type { ClassSummary, Paginated } from '@aquora/contracts';
import { Link, Redirect, Stack } from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button, Card, StateView, text } from '../components/ui';
import { api } from '../lib/api';
import { appVersionLabel } from '../lib/app-info';
import { classMeta } from '../lib/format';
import { useSession } from '../lib/session';
import { useApi } from '../lib/use-api';
import { colors, space } from '../theme';

export default function ClassesScreen() {
  const { status, me, signOut } = useSession();
  const classes = useApi(
    () => api<Paginated<ClassSummary>>('/classes?archived=false&pageSize=100'),
    [status],
  );

  if (status === 'loading')
    return <StateView kind="loading" title="Đang mở…" />;
  if (status === 'signedOut') return <Redirect href="/login" />;

  const header = (
    <Stack.Screen
      options={{
        headerRight: () => (
          <Button
            label="Đăng xuất"
            variant="ghost"
            onPress={() => void signOut()}
          />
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
          <Text style={[text.muted, { marginBottom: space.sm }]}>
            {me?.name} · {items.length} lớp đang hoạt động
          </Text>
        }
        ListFooterComponent={
          <Text
            style={[text.muted, styles.version]}
            accessibilityLabel={`Phiên bản ${appVersionLabel()}`}
          >
            Aquora Giảng viên {appVersionLabel()}
          </Text>
        }
        ListEmptyComponent={
          <StateView
            kind="empty"
            title="Chưa có lớp nào"
            text="Tạo lớp và nhập danh sách sinh viên trên trang web Aquora, rồi kéo xuống để tải lại."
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
  version: { textAlign: 'center', fontSize: 12, marginTop: space.lg },
  list: {
    padding: space.lg,
    gap: space.md,
    flexGrow: 1,
    backgroundColor: colors.bg,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
});
