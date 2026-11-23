'use client';

import { useEffect, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { KeyRound, LogOut } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  ErrorState,
  Notice,
  Radio,
  Skel,
  TextField,
  toast,
} from '../../ui';
import {
  ACCOUNT_LIMITS,
  type InvitationView,
  type MeResponse,
  type OrgRole,
} from '@aquora/contracts';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { useApiQuery } from '../../lib/query';
import { useMe, useSession } from '../../lib/session';
import { P } from '../../routes';
import { LearnerShell, TeacherShell } from '../../shells';

const SUB = 'Hồ sơ, tổ chức và đăng nhập';

const ORG_ROLE_LABEL: Record<OrgRole, string> = {
  ADMIN: 'Quản trị',
  TEACHER: 'Giảng viên',
  LEARNER: 'Người học',
};

/** C-07 Tài khoản: hồ sơ, tổ chức đang làm việc, đăng xuất. Khung theo giao diện đang dùng (Giáo viên / Người học). */
export function AccountPage() {
  const mode = useSession((s) => s.mode);
  const status = useSession((s) => s.status);
  const load = useSession((s) => s.load);
  const me = useMe();
  const loading = !me && status !== 'error';
  const body = me ? (
    <AccountBody me={me} />
  ) : status === 'error' ? (
    <div style={{ maxWidth: 760 }}>
      <ErrorState
        title="Không tải được tài khoản"
        text="Máy chủ không phản hồi. Kiểm tra mạng rồi bấm Thử lại."
        onRetry={() => void load()}
      />
    </div>
  ) : (
    <LoadingCard />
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
      sub={loading ? 'Đang tải' : SUB}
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

function AccountBody({ me }: { me: MeResponse }) {
  const nav = useNavigate();
  const setActiveOrg = useSession((s) => s.setActiveOrg);
  const signOut = useSession((s) => s.signOut);
  const [name, setName] = useState(me.name);
  const [nameError, setNameError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [pick, setPick] = useState<string>(me.activeOrgId ?? '');
  useEffect(() => setName(me.name), [me.name]);
  // Lời mời đang chờ gửi tới tài khoản này (GET /me/invitations), mở I-01 để chấp nhận hay từ chối.
  const invitations = useApiQuery(
    ['me-invitations', me.id],
    () => api<InvitationView[]>('/me/invitations'),
    { isEmpty: (d) => d.length === 0 },
  );

  const myOrgs = me.memberships;

  const save = async () => {
    const t = name.trim();
    if (!t || t.length > ACCOUNT_LIMITS.nameMaxLength) {
      setNameError(
        `Nhập tên hiển thị, tối đa ${ACCOUNT_LIMITS.nameMaxLength} ký tự.`,
      );
      setSaveFailed(true);
      return;
    }
    setNameError('');
    setSaving(true);
    try {
      const updated = await api<MeResponse>('/me', {
        method: 'PATCH',
        body: { name: t },
      });
      useSession.setState({ me: updated });
      setSaveFailed(false);
      toast('Đã lưu thay đổi');
    } catch (e) {
      const fe = fieldErrors(e);
      setNameError(fe.name ?? '');
      setSaveFailed(true);
      if (!fe.name) toast(errorMessage(e, 'Chưa lưu được hồ sơ.'), 'danger');
    } finally {
      setSaving(false);
    }
  };

  const switchTo = async (orgId: string) => {
    if (switching) return;
    setSwitching(true);
    try {
      await setActiveOrg(orgId || null);
      const o = myOrgs.find((x) => x.orgId === orgId);
      toast(
        o
          ? `Đã chuyển sang ${o.orgName} (${ORG_ROLE_LABEL[o.role]})`
          : 'Đã chuyển sang tài khoản cá nhân',
      );
    } catch (e) {
      toast(errorMessage(e, 'Chưa chuyển được tổ chức.'), 'danger');
    } finally {
      setSwitching(false);
    }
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
      {saveFailed && (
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
          <Button disabled={saving} onClick={() => void save()}>
            Lưu thay đổi
          </Button>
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
            {myOrgs.map(({ orgId, orgName, role }) => (
              <li
                key={orgId}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  padding: '12px 0',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="md" style={{ display: 'block' }}>
                    {orgName}
                  </span>
                  <span className="sm muted">
                    Vai trò: {ORG_ROLE_LABEL[role]}
                  </span>
                </span>
                {me.activeOrgId === orgId ? (
                  <Badge bg="var(--success-bg)">Đang làm việc</Badge>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={switching}
                    onClick={() => void switchTo(orgId)}
                  >
                    Chuyển sang
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {invitations.state === 'ready' && invitations.data && (
          <>
            <h3 className="md" style={{ marginTop: 8 }}>
              Lời mời đang chờ
            </h3>
            <ul>
              {invitations.data.map((inv) => (
                <li
                  key={inv.memberId}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'center',
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="md" style={{ display: 'block' }}>
                      {inv.orgName}
                    </span>
                    <span className="sm muted">
                      Vai trò: {ORG_ROLE_LABEL[inv.role]} · {inv.invitedBy} mời
                    </span>
                  </span>
                  {inv.expired ? (
                    <Badge>Hết hạn</Badge>
                  ) : (
                    <Button size="sm" to={P.invitation(inv.memberId)}>
                      Xem lời mời
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        {invitations.state === 'error' && (
          <p
            className="sm muted"
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'center',
              flexWrap: 'wrap',
              padding: '8px 0',
            }}
          >
            Không tải được lời mời đang chờ.
            <Button variant="ghost" size="sm" onClick={invitations.retry}>
              Thử lại
            </Button>
          </p>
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
        <h2 className="h3">Giao diện</h2>
        <ThemeSwitch />
        <p className="cap muted">
          Theo máy đổi theo chế độ sáng, tối của thiết bị. Màn live và màn chiếu
          luôn dùng nền tối Sân khấu.
        </p>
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
            onClick={() => void signOut().then(() => nav(P.login()))}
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
                disabled={switching}
                onClick={() => {
                  setDialog(false);
                  void switchTo(pick);
                }}
              >
                Chuyển
              </Button>
            </>
          }
        >
          <div className="field">
            {myOrgs.map(({ orgId, orgName, role }) => (
              <Radio
                key={orgId}
                name="org"
                label={orgName}
                sub={ORG_ROLE_LABEL[role]}
                checked={pick === orgId}
                onChange={() => setPick(orgId)}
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
