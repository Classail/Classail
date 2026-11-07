'use client';

import { useEffect, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { KeyRound, LogOut } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Notice,
  Radio,
  Skel,
  TextField,
  toast,
} from '../../ui';
import { useDemo, useMockQuery } from '../../mock/demo';
import { useMe, useStore } from '../../mock/store';
import { ORG_ROLE_LABEL } from '../../mock/types';
import { P } from '../../routes';
import { LearnerShell, TeacherShell } from '../../shells';

const SUB = 'Hồ sơ, tổ chức và đăng nhập';

/** C-07 Tài khoản: hồ sơ, tổ chức đang làm việc, đăng xuất. Khung theo giao diện đang dùng (Giáo viên / Người học). */
export function AccountPage() {
  const mode = useStore((s) => s.mode);
  const me = useMe();
  const q = useMockQuery(me);
  const body =
    q.state === 'loading' || !me ? (
      <LoadingCard />
    ) : (
      <AccountBody notice={q.state === 'error'} />
    );
  if (mode === 'learner')
    return (
      <LearnerShell title="Tài khoản" active="Tài khoản">
        {body}
      </LearnerShell>
    );
  return (
    <TeacherShell
      title="Tài khoản"
      sub={q.state === 'loading' ? 'Đang tải' : SUB}
      active="Tài khoản"
    >
      {body}
    </TeacherShell>
  );
}

function LoadingCard() {
  return (
    <Card
      style={{
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        maxWidth: 760,
      }}
    >
      <div
        aria-busy="true"
        aria-label="Đang tải"
        style={{ display: 'contents' }}
      >
        <Skel w={200} />
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="skel skel-pulse"
            style={{ height: 46, borderRadius: 16 }}
          />
        ))}
      </div>
    </Card>
  );
}

function AccountBody({ notice }: { notice: boolean }) {
  const nav = useNavigate();
  const me = useMe();
  const orgs = useStore((s) => s.orgs);
  const updateName = useStore((s) => s.updateName);
  const setActiveOrg = useStore((s) => s.setActiveOrg);
  const logout = useStore((s) => s.logout);
  const offline = useDemo((s) => s.offline);
  const [name, setName] = useState(me?.name ?? '');
  const [nameError, setNameError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [pick, setPick] = useState<string>(me?.activeOrgId ?? '');
  useEffect(() => setName(me?.name ?? ''), [me?.name]);
  if (!me) return null;

  const myOrgs = me.memberships
    .map((m) => ({ org: orgs.find((o) => o.id === m.orgId), role: m.role }))
    .filter(
      (x): x is { org: (typeof orgs)[number]; role: typeof x.role } => !!x.org,
    );
  const showNotice = notice || saveFailed;

  const save = () => {
    const t = name.trim();
    if (!t || t.length > 40) {
      setNameError('Nhập tên hiển thị, tối đa 40 ký tự.');
      setSaveFailed(true);
      return;
    }
    setNameError('');
    if (offline) {
      setSaveFailed(true);
      return;
    }
    updateName(t);
    setSaveFailed(false);
    toast('Đã lưu thay đổi');
  };

  const switchTo = (orgId: string) => {
    if (orgId) setActiveOrg(orgId);
    else
      useStore.setState((s) => ({
        accounts: s.accounts.map((a) =>
          a.id === s.currentId ? { ...a, activeOrgId: null } : a,
        ),
      }));
    const o = myOrgs.find((x) => x.org.id === orgId);
    toast(
      o
        ? `Đã chuyển sang ${o.org.name} (${ORG_ROLE_LABEL[o.role]})`
        : 'Đã chuyển sang tài khoản cá nhân',
    );
  };

  return (
    <div
      style={{
        maxWidth: 760,
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      {showNotice && (
        <Notice tone="warning" title="Chưa lưu được hồ sơ">
          Mất kết nối hoặc tên chưa hợp lệ. Sửa tên rồi bấm Lưu thay đổi; các
          thay đổi khác không bị mất.
        </Notice>
      )}
      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h2 className="h3">Hồ sơ</h2>
        <TextField
          label="Tên hiển thị"
          hint="Tên hiện với lớp, người học và bảng xếp hạng."
          value={name}
          error={nameError}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="Email"
          hint="Email dùng để đăng nhập, không đổi ở đây."
          value={me.email}
          readOnly
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button onClick={save}>Lưu thay đổi</Button>
        </div>
      </Card>

      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <h2 className="h3">Tổ chức</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPick(me.activeOrgId ?? '');
              setDialog(true);
            }}
          >
            Đổi
          </Button>
        </div>
        <p className="sm muted">
          Một tài khoản có thể thuộc nhiều tổ chức, mỗi tổ chức một vai trò.
          Chọn tổ chức đang làm việc để xem thành viên và lời mời của tổ chức
          đó.
        </p>
        {myOrgs.length === 0 ? (
          <p className="sm" style={{ padding: '12px 0' }}>
            Bạn chưa thuộc tổ chức nào. Tài khoản cá nhân vẫn soạn quiz, tổ chức
            live và giao bài.
          </p>
        ) : (
          <ul>
            {myOrgs.map(({ org, role }) => (
              <li
                key={org.id}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  padding: '12px 0',
                  borderBottom: '2px solid var(--border)',
                }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="md" style={{ display: 'block' }}>
                    {org.name}
                  </span>
                  <span className="sm muted">
                    Vai trò: {ORG_ROLE_LABEL[role]}
                  </span>
                </span>
                {me.activeOrgId === org.id ? (
                  <Badge bg="var(--success-bg)">Đang làm việc</Badge>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => switchTo(org.id)}
                  >
                    Chuyển sang
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <h2 className="h3">Đăng nhập</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Button variant="secondary" icon={KeyRound} to={P.forgot}>
            Đổi mật khẩu
          </Button>
          <Button
            variant="secondary"
            icon={LogOut}
            onClick={() => {
              logout();
              nav(P.login());
            }}
          >
            Đăng xuất
          </Button>
        </div>
        <p className="cap muted">
          Đăng xuất khỏi thiết bị này. Bài đang làm dở vẫn được lưu và tiếp tục
          được ở thiết bị khác.
        </p>
      </Card>

      {dialog && (
        <Dialog
          title="Chuyển tổ chức đang làm việc"
          width={480}
          onClose={() => setDialog(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(false)}>
                Huỷ
              </Button>
              <Button
                onClick={() => {
                  switchTo(pick);
                  setDialog(false);
                }}
              >
                Chuyển
              </Button>
            </>
          }
        >
          <div className="field">
            {myOrgs.map(({ org, role }) => (
              <Radio
                key={org.id}
                name="org"
                label={org.name}
                sub={ORG_ROLE_LABEL[role]}
                checked={pick === org.id}
                onChange={() => setPick(org.id)}
              />
            ))}
            <Radio
              name="org"
              label="Tài khoản cá nhân"
              sub="Không thuộc tổ chức nào; vẫn soạn quiz, tổ chức live và giao bài."
              checked={pick === ''}
              onChange={() => setPick('')}
            />
          </div>
        </Dialog>
      )}
    </div>
  );
}
