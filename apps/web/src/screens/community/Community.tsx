'use client';

import { useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import type { ClassPrivacy, PublicClassSummary } from '@classail/contracts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IllNoClasses,
  Segmented,
  SkelCards,
} from '@classail/ui';
import { Link, useSearchParams } from '@classail/web-core/router';
import { isAdminAccount, useMe, useSession } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { PageShell } from '../../shells';
import { GroupFlag } from '../../components/GroupFlag';
import { LoadMore } from '../../components/LoadMore';
import { SearchBox } from '../../components/SearchBox';
import { useIsMobile } from '../../lib/useIsMobile';
import {
  useDebounced,
  usePagedQuery,
  type PagedQuery,
} from '@classail/web-core/paged-query';
import { eCommunity } from '../../lib/i18n/messages/e-community';
import { eGroups } from '../../lib/i18n/messages/e-groups';
import { P } from '../../routes';
import { PublicQuizzesPage } from '../common/PublicQuizzes';
import { PrivacyLabel } from '../groups/PrivacyLabel';
import { JoinAction } from './JoinAction';
import { fetchCommunity } from './data';

type Filter = 'ALL' | ClassPrivacy;
const FILTERS: Filter[] = ['ALL', 'PUBLIC', 'PRIVATE'];

/**
 * NH-02 Cộng đồng: tìm nhóm rồi tham gia hoặc xin vào (RB-144, RB-145); khách cũng xem được. Máy chủ chưa có danh sách
 * nhóm (404) thì trang giữ danh sách quiz công khai như trước.
 */
export default function Community() {
  const t = useT(eCommunity);
  const tg = useT(eGroups);
  const me = useMe();
  const signedOut = useSession((s) => s.status === 'anonymous');
  const phone = useIsMobile(768);
  const [params] = useSearchParams();
  const [term, setTerm] = useState(() => params.get('q') ?? '');
  const [filter, setFilter] = useState<Filter>('ALL');
  const search = useDebounced(term.trim());
  const list = usePagedQuery(['community', search, filter], (page) =>
    fetchCommunity({
      q: search || undefined,
      privacy: filter === 'ALL' ? undefined : filter,
      page,
    }),
  );
  if (list.error?.status === 404) return <PublicQuizzesPage community />;

  return (
    <PageShell
      title={t('title')}
      sub={phone ? undefined : t('lead')}
      actions={
        phone || isAdminAccount(me) ? undefined : (
          <>
            <Button to={P.joinClass()} variant="secondary" icon={KeyRound}>
              {tg('join')}
            </Button>
            <Button to={P.groupNew} icon={Plus}>
              {tg('create')}
            </Button>
          </>
        )
      }
    >
      <div className="gtools">
        <SearchBox
          value={term}
          onChange={setTerm}
          label={t('search')}
          placeholder={t(phone ? 'searchHintShort' : 'searchHint')}
        />
        <Segmented
          label={t('filter')}
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((id) => ({
            id,
            label: t(id === 'ALL' ? 'all' : id),
          }))}
        />
      </div>
      <Results list={list} filtered={!!search || filter !== 'ALL'} />
      {/* Điện thoại: lối đăng nhập trong ☰ không quay lại trang này, nên khách có thêm một lối ở cuối danh sách. */}
      {phone && signedOut && (
        <p className="sm muted" style={{ textAlign: 'center' }}>
          {t('haveAccount')}{' '}
          <Link to={P.login(P.explore)} className="tap-link">
            {t('signIn')}
          </Link>
          {', '}
          <Link to={P.registerFor(P.explore)} className="tap-link">
            {t('signUp')}
          </Link>
        </p>
      )}
    </PageShell>
  );
}

function Results({
  list,
  filtered,
}: {
  list: PagedQuery<PublicClassSummary>;
  filtered: boolean;
}) {
  const t = useT(eCommunity);
  if (list.state === 'loading') return <SkelCards n={3} />;
  if (list.state === 'error')
    return <ErrorState title={t('loadFailed')} onRetry={list.retry} />;
  if (list.items.length === 0)
    return (
      <Card>
        <EmptyState
          illustration={<IllNoClasses />}
          title={t(filtered ? 'noMatch' : 'none')}
          text={t(filtered ? 'noMatchText' : 'noneText')}
        />
      </Card>
    );
  return (
    <>
      <p className="sr-only" aria-live="polite">
        {t('found', { total: list.total })}
      </p>
      <ul className="group-grid">
        {list.items.map((group) => (
          <li key={group.id}>
            <CommunityCard
              group={group}
              onViewer={(viewer) =>
                list.patch((g) => (g.id === group.id ? { ...g, viewer } : g))
              }
              onFail={list.reload}
            />
          </li>
        ))}
      </ul>
      <LoadMore list={list} />
    </>
  );
}

/** Thẻ nhóm: bấm tên hay phần trống mở trang giới thiệu, nút ở góc là việc làm được ngay. */
function CommunityCard({
  group,
  onViewer,
  onFail,
}: {
  group: PublicClassSummary;
  onViewer: (viewer: PublicClassSummary['viewer']) => void;
  onFail: () => void;
}) {
  const tg = useT(eGroups);
  return (
    <article className="card group-card community-card">
      <div className="group-card-top">
        <GroupFlag id={group.id} size={52} />
        <div className="row-text">
          <h2 className="h3">
            <Link to={P.communityGroup(group.id)} className="card-link">
              {group.name}
            </Link>
          </h2>
          <span className="gmeta">
            <PrivacyLabel privacy={group.privacy} />
            <span>{tg('members', { count: group.memberCount })}</span>
          </span>
        </div>
      </div>
      {group.description && (
        <p className="community-desc">{group.description}</p>
      )}
      <div className="group-card-end">
        <span className="sm muted">{group.ownerName}</span>
        <JoinAction group={group} onChange={onViewer} onFail={onFail} />
      </div>
    </article>
  );
}
