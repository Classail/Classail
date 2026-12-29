'use client';

import { useState } from 'react';
import { Button, Tabs } from '@classail/ui';
import { useSearchParams } from '@classail/web-core/router';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { PageShell } from '../../shells';
import { SearchBox } from '../../components/SearchBox';
import { FEATURES } from '../../lib/features';
import { useIsMobile } from '../../lib/useIsMobile';
import { bPublic } from '../../lib/i18n/messages/b-public';
import { dQuizLibrary } from '../../lib/i18n/messages/d-quiz-library';
import { P } from '../../routes';
import { PublicQuizList, usePublicQuizList } from '../common/PublicQuizzes';
import { MyQuizzes, QuizCreateActions } from './MyQuizzes';

type QuizTab = 'mine' | 'library';

/**
 * Quiz, cho mọi tài khoản thường (RB-46, RB-149): tab Của tôi (NH-16) và Thư viện quiz công khai (NH-15,
 * `?tab=library`). Mỗi tab giữ từ khoá tìm riêng.
 */
export default function QuizLibrary() {
  const t = useT(dQuizLibrary);
  const tp = useT(bPublic);
  const phone = useIsMobile(768);
  const [params, setParams] = useSearchParams();
  const tab: QuizTab = params.get('tab') === 'library' ? 'library' : 'mine';
  const [terms, setTerms] = useState({ mine: '', library: '' });
  const ts = useT(aShell);
  const mine = tab === 'mine';
  const search = (
    <SearchBox
      key={tab}
      value={terms[tab]}
      onChange={(value) => setTerms({ ...terms, [tab]: value })}
      label={t(mine ? 'searchMine' : 'searchLibrary')}
      placeholder={mine ? t('searchMine') : tp('quizzes.searchPlaceholder')}
    />
  );
  return (
    <PageShell
      title={t('page')}
      sub={t(mine ? 'lead' : 'libraryLead')}
      actions={
        <>
          {FEATURES.games && (
            <Button to={P.games} variant="ghost">
              {ts('pageParent.games')}
            </Button>
          )}
          <QuizCreateActions />
        </>
      }
    >
      <Tabs
        label={t('page')}
        tabs={[
          { id: 'mine', label: t('tabMine') },
          { id: 'library', label: t('tabLibrary') },
        ]}
        value={tab}
        onChange={(next: QuizTab) =>
          setParams(next === 'library' ? { tab: next } : {}, { replace: true })
        }
        aside={phone ? undefined : search}
        gap={20}
      >
        {phone && search}
        {mine ? (
          <MyQuizzes term={terms.mine} />
        ) : (
          <Library term={terms.library} />
        )}
      </Tabs>
    </PageShell>
  );
}

/** Tách riêng để chỉ gọi GET /public-quizzes khi mở tab Thư viện. */
function Library({ term }: { term: string }) {
  return <PublicQuizList list={usePublicQuizList(term)} />;
}
