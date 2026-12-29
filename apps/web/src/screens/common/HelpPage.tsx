'use client';

import { useState } from 'react';
import { ChevronDown, Mail, MessageSquare } from 'lucide-react';
import { PublicShell } from '@/shells/PublicShell';
import {
  Button,
  Card,
  IllModeAssign,
  IllModeAuthor,
  IllModeLive,
  Notice,
  Tabs,
} from '@classail/ui';
import { Ic } from '@classail/ui';
import { useSearchParams } from '@classail/web-core/router';
import { useT, type MessageKey } from '@classail/web-core/i18n';
import { feedbackChannel, openFeedback } from '../../lib/feedback';
import { SUPPORT_EMAIL } from '../../lib/support';
import { gFeedback } from '@/lib/i18n/messages/g-feedback';
import { gHelp } from '@/lib/i18n/messages/g-help';
import { useIsMobile } from '@/lib/useIsMobile';
import styles from './help.module.css';

type HelpKey = MessageKey<typeof gHelp.vi>;
type Group = 'teacher' | 'learner' | 'account';

/** Một mục hướng dẫn: tiêu đề, các bước đánh số và ghi chú (nếu có), tất cả là khoá trong gHelp. */
interface Section {
  id: string;
  title: HelpKey;
  steps: HelpKey[];
  tip?: HelpKey;
}

const TEACHER: Section[] = [
  {
    id: 'quiz',
    title: 'teacher.quiz.title',
    steps: [
      'teacher.quiz.s1',
      'teacher.quiz.s2',
      'teacher.quiz.s3',
      'teacher.quiz.s4',
    ],
    tip: 'teacher.quiz.tip',
  },
  {
    id: 'subject',
    title: 'teacher.subject.title',
    steps: [
      'teacher.subject.s1',
      'teacher.subject.s2',
      'teacher.subject.s3',
      'teacher.subject.s4',
    ],
    tip: 'teacher.subject.tip',
  },
  {
    id: 'students',
    title: 'teacher.students.title',
    steps: [
      'teacher.students.s1',
      'teacher.students.s2',
      'teacher.students.s3',
      'teacher.students.s4',
      'teacher.students.s5',
    ],
  },
  {
    id: 'live',
    title: 'teacher.live.title',
    steps: [
      'teacher.live.s1',
      'teacher.live.s2',
      'teacher.live.s3',
      'teacher.live.s4',
      'teacher.live.s5',
    ],
    tip: 'teacher.live.tip',
  },
  {
    id: 'homework',
    title: 'teacher.homework.title',
    steps: [
      'teacher.homework.s1',
      'teacher.homework.s2',
      'teacher.homework.s3',
      'teacher.homework.s4',
      'teacher.homework.s5',
    ],
    tip: 'teacher.homework.tip',
  },
];

const LEARNER: Section[] = [
  {
    id: 'activate',
    title: 'learner.activate.title',
    steps: [
      'learner.activate.s1',
      'learner.activate.s2',
      'learner.activate.s3',
    ],
    tip: 'learner.activate.tip',
  },
  {
    id: 'join-class',
    title: 'learner.joinClass.title',
    steps: [
      'learner.joinClass.s1',
      'learner.joinClass.s2',
      'learner.joinClass.s3',
    ],
  },
  {
    id: 'homework',
    title: 'learner.homework.title',
    steps: [
      'learner.homework.s1',
      'learner.homework.s2',
      'learner.homework.s3',
    ],
    tip: 'learner.homework.tip',
  },
  {
    id: 'live',
    title: 'learner.live.title',
    steps: ['learner.live.s1', 'learner.live.s2', 'learner.live.s3'],
  },
  {
    id: 'grades',
    title: 'learner.grades.title',
    steps: ['learner.grades.s1', 'learner.grades.s2', 'learner.grades.s3'],
  },
];

const ACCOUNT: Section[] = [
  {
    id: 'settings',
    title: 'account.settings.title',
    steps: [
      'account.settings.s1',
      'account.settings.s2',
      'account.settings.s3',
      'account.settings.s4',
    ],
  },
  {
    id: 'report',
    title: 'account.report.title',
    steps: ['account.report.s1', 'account.report.s2'],
  },
];

function isGroup(v: string | null): v is Group {
  return v === 'teacher' || v === 'learner' || v === 'account';
}

/** Minh hoạ ba chế độ chính (soạn quiz, live, giao bài) cạnh tiêu đề hướng dẫn. */
const SECTION_ART: Record<string, React.ReactNode> = {
  quiz: <IllModeAuthor size={64} />,
  live: <IllModeLive size={64} />,
  homework: <IllModeAssign size={64} />,
};

function SectionCard({
  section,
  t,
}: {
  section: Section;
  t: (key: HelpKey) => string;
}) {
  const headingId = `help-${section.id}`;
  return (
    <Card
      as="section"
      aria-labelledby={headingId}
      style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {SECTION_ART[section.id]}
        <h2 id={headingId} className="h3">
          {t(section.title)}
        </h2>
      </div>
      <ol
        style={{
          margin: 0,
          paddingLeft: 22,
          listStyle: 'decimal',
          display: 'grid',
          gap: 8,
        }}
      >
        {section.steps.map((step) => (
          <li key={step}>{t(step)}</li>
        ))}
      </ol>
      {section.tip && <p className="sm muted">{t(section.tip)}</p>}
    </Card>
  );
}

/**
 * Điện thoại (H-01 · 360, chốt 16/12/2026): các mục của một tab gộp trong một thẻ, mỗi mục mở/gập bằng
 * `<details>` (tiêu đề cao từ 44); mục đầu mở sẵn.
 */
function SectionAccordion({
  sections,
  t,
}: {
  sections: Section[];
  t: (key: HelpKey) => string;
}) {
  return (
    <Card className={styles.accordion}>
      {sections.map((section, index) => (
        <details
          key={section.id}
          className={styles.item}
          open={index === 0 || undefined}
        >
          <summary className={styles.summary}>
            <h2 className={styles.summaryTitle}>{t(section.title)}</h2>
            <span className={styles.chevron} aria-hidden="true">
              <Ic i={ChevronDown} size={20} />
            </span>
          </summary>
          <div className={styles.body}>
            <ol className={styles.steps}>
              {section.steps.map((step) => (
                <li key={step}>{t(step)}</li>
              ))}
            </ol>
            {section.tip && <p className="sm muted">{t(section.tip)}</p>}
          </div>
        </details>
      ))}
    </Card>
  );
}

/** Trang Trợ giúp (F24): hướng dẫn ngắn cho giảng viên, sinh viên và cách liên hệ hỗ trợ. Ai cũng xem được. */
export default function HelpPage() {
  const t = useT(gHelp);
  const [params] = useSearchParams();
  const asked = params.get('for');
  const [group, setGroup] = useState<Group>(isGroup(asked) ? asked : 'teacher');
  const sections =
    group === 'teacher' ? TEACHER : group === 'learner' ? LEARNER : ACCOUNT;
  const phone = useIsMobile(768);
  const tf = useT(gFeedback);
  const channel = feedbackChannel();

  return (
    <PublicShell width={900} top>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 className="h1">{t('title')}</h1>
        <p className="muted">{t('intro')}</p>
      </header>
      {/* Màn hẹp: hàng tab cuộn ngang thay vì tràn khỏi trang; điện thoại: ba tab chia đều hàng. */}
      <div className={styles.tabs}>
        <Tabs<Group>
          label={t('tabsLabel')}
          value={group}
          onChange={setGroup}
          scroll
          tabs={[
            { id: 'teacher', label: t('tab.teacher') },
            { id: 'learner', label: t('tab.learner') },
            {
              id: 'account',
              label: phone ? t('tab.accountShort') : t('tab.account'),
            },
          ]}
        >
          {group === 'teacher' && (
            <Notice tone="info" title={t('teacher.noteTitle')}>
              {t('teacher.note')}
            </Notice>
          )}
          {group === 'learner' && (
            <Notice tone="info" title={t('learner.noteTitle')}>
              {t('learner.note')}
            </Notice>
          )}
          {phone ? (
            <SectionAccordion key={group} sections={sections} t={t} />
          ) : (
            sections.map((section) => (
              <SectionCard key={section.id} section={section} t={t} />
            ))
          )}
          {group === 'account' && (
            <Card
              as="section"
              aria-labelledby="help-contact"
              style={{
                padding: 24,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <h2 id="help-contact" className="h3">
                {channel === 'form'
                  ? t('account.contact.feedbackTitle')
                  : t('account.contact.title')}
              </h2>
              {channel === 'form' ? (
                <>
                  <p>{t('account.contact.feedback')}</p>
                  <Button
                    variant="secondary"
                    icon={MessageSquare}
                    full={phone}
                    className={styles.feedback}
                    onClick={() => openFeedback()}
                  >
                    {tf('title')}
                  </Button>
                </>
              ) : SUPPORT_EMAIL ? (
                <p
                  style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}
                >
                  <Ic i={Mail} size={20} />
                  <span>
                    {t('account.contact.emailBefore')}{' '}
                    <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
                    {t('account.contact.emailAfter')}
                  </span>
                </p>
              ) : (
                <p>{t('account.contact.noEmail')}</p>
              )}
              <p className="sm muted">
                {channel === 'form' && SUPPORT_EMAIL && (
                  <>
                    {t('account.contact.private')}{' '}
                    <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
                    .{' '}
                  </>
                )}
                {t('account.contact.learner')}
              </p>
            </Card>
          )}
        </Tabs>
      </div>
    </PublicShell>
  );
}
