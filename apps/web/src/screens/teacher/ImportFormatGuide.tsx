'use client';

import { useState } from 'react';
import { Copy, Download } from 'lucide-react';
import {
  QUESTION_IMPORT_COLUMNS,
  QUESTION_IMPORT_FORMATS,
  QUESTION_IMPORT_LIMITS,
  QUESTION_LIMITS,
  QUESTION_TYPES,
  UNGRADED_QUESTION_TYPES,
  type QuestionImportFormat,
  type QuestionType,
} from '@classail/contracts';
import { TeacherShell } from '../../shells';
import { Button, Card, Tabs, toast } from '@classail/ui';
import { downloadFile, errorMessage } from '@classail/web-core/api';
import { tr, useT } from '@classail/web-core/i18n';
import { dImportFormat } from '../../lib/i18n/messages/d-import-format';
import { importTemplatePath } from './quizApi';
import { questionLabel } from './validate';
import {
  importCsv,
  importJson,
  importRows,
  importTsv,
  jsonFields,
} from './importFormat';

/** Thứ tự thẻ trên trang: CSV, Excel trước vì giảng viên dùng nhiều hơn JSON. */
const TAB_ORDER = [
  'csv',
  'xlsx',
  'json',
] as const satisfies readonly QuestionImportFormat[];
const TABS = TAB_ORDER.filter((f) => QUESTION_IMPORT_FORMATS.includes(f));

const OPTION_COLUMNS = QUESTION_IMPORT_COLUMNS.filter((c) =>
  c.startsWith('option'),
);
const MB = QUESTION_IMPORT_LIMITS.maxBytes / (1024 * 1024);

const codeStyle: React.CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: 13,
  lineHeight: '20px',
};

const preStyle: React.CSSProperties = {
  ...codeStyle,
  margin: 0,
  padding: 16,
  borderRadius: 10,
  background: 'var(--muted)',
  color: 'var(--ink)',
  overflow: 'auto',
  maxHeight: 420,
  whiteSpace: 'pre',
};

/** Tiêu đề dòng: cỡ chữ thân bảng, màu mực (th mặc định của .table là chữ nhỏ màu nhạt cho tiêu đề cột). */
const rowHeadStyle: React.CSSProperties = {
  fontSize: 14,
  lineHeight: '20px',
  fontWeight: 600,
  color: 'var(--ink)',
};

const sectionStyle: React.CSSProperties = {
  padding: 24,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
};

/**
 * Bảng rộng cuộn ngang trong khung riêng, trang không bị cuộn ngang trên điện thoại. Khung nhận focus và có tên để
 * người dùng bàn phím cuộn được bằng phím mũi tên (axe: scrollable-region-focusable).
 */
function TableScroll({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      style={{ overflowX: 'auto', margin: '0 -8px' }}
    >
      {children}
    </div>
  );
}

const Code = ({ children }: { children: React.ReactNode }) => (
  <code style={codeStyle}>{children}</code>
);

/**
 * Trang mẫu định dạng tệp nhập câu hỏi (F9, RB-61): cột, cách ghi đáp án từng dạng câu, ví dụ đủ 8 dạng cho CSV,
 * Excel, JSON. Mở từ hộp "Nhập câu hỏi từ tệp" ở thẻ mới. Tên cột, dạng câu, giới hạn lấy từ @classail/contracts.
 */
export default function ImportFormatGuide() {
  const t = useT(dImportFormat);
  const [format, setFormat] = useState<QuestionImportFormat>(TABS[0]);

  const download = () => {
    void downloadFile(
      importTemplatePath(format),
      t('templateFile', { format }),
    ).catch((e) =>
      toast(errorMessage(e, tr(dImportFormat, 'downloadFailed')), 'danger'),
    );
  };
  const copy = async () => {
    const text =
      format === 'csv'
        ? importCsv()
        : format === 'xlsx'
          ? importTsv()
          : importJson();
    try {
      await navigator.clipboard.writeText(text);
      toast(tr(dImportFormat, 'copied'));
    } catch {
      toast(tr(dImportFormat, 'copyFailed'), 'danger');
    }
  };

  const optionsRule = (type: QuestionType) => {
    switch (type) {
      case 'SINGLE_CHOICE':
      case 'MULTIPLE_CHOICE':
        return t('types.optionsRule.choice', {
          count: QUESTION_LIMITS.choiceOptionCount,
        });
      case 'ORDERING':
        return t('types.optionsRule.ordering', QUESTION_LIMITS.orderingItems);
      case 'MATCHING':
        return t('types.optionsRule.matching', QUESTION_LIMITS.matchingPairs);
      case 'POLL':
        return t('types.optionsRule.poll', QUESTION_LIMITS.pollOptions);
      default:
        return t('types.empty');
    }
  };
  const answerRule = (type: QuestionType) => {
    switch (type) {
      case 'SINGLE_CHOICE':
      case 'MULTIPLE_CHOICE':
      case 'TRUE_FALSE':
        return t(`types.answerRule.${type}`);
      case 'FILL_IN':
        return t('types.answerRule.FILL_IN', {
          max: QUESTION_LIMITS.fillInAnswers.max,
        });
      default:
        return UNGRADED_QUESTION_TYPES.includes(type)
          ? t('types.answerRule.ungraded')
          : t('types.empty');
    }
  };
  const jsonRule = (type: QuestionType) => {
    switch (type) {
      case 'SINGLE_CHOICE':
      case 'MULTIPLE_CHOICE':
        return t(`types.json.${type}`, {
          count: QUESTION_LIMITS.choiceOptionCount,
        });
      case 'FILL_IN':
        return t('types.json.FILL_IN', {
          max: QUESTION_LIMITS.fillInAnswers.max,
        });
      case 'ORDERING':
        return t('types.json.ORDERING', QUESTION_LIMITS.orderingItems);
      case 'MATCHING':
        return t('types.json.MATCHING', QUESTION_LIMITS.matchingPairs);
      case 'POLL':
        return t('types.json.POLL', QUESTION_LIMITS.pollOptions);
      case 'OPEN_ENDED':
        return t('types.json.OPEN_ENDED', {
          max: QUESTION_LIMITS.openEndedMaxLength.max,
          fallback: QUESTION_LIMITS.openEndedMaxLength.default,
        });
      default:
        return t('types.json.TRUE_FALSE');
    }
  };

  const tabular = format !== 'json';
  const rows = importRows();
  const columnMeaning = (column: string) =>
    column === 'type'
      ? t('columns.type', { fallback: QUESTION_TYPES[0] })
      : column === 'text'
        ? t('columns.text', { max: QUESTION_LIMITS.textMaxLength })
        : column === 'answer'
          ? t('columns.answer')
          : t('columns.options', { max: QUESTION_LIMITS.optionMaxLength });

  return (
    <TeacherShell active="quiz" title={t('title')} sub={t('sub')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <Card as="section" style={sectionStyle} aria-labelledby="import-rules">
          <h2 id="import-rules" className="h3">
            {t('rules.title')}
          </h2>
          <ul
            className="sm"
            style={{
              margin: 0,
              paddingLeft: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              listStyle: 'disc',
            }}
          >
            <li>{t('rules.formats')}</li>
            <li>
              {t('rules.limits', {
                mb: MB,
                count: QUESTION_IMPORT_LIMITS.maxQuestions,
              })}
            </li>
            <li>
              <strong>{t('rules.reject')}</strong>
            </li>
            <li>{t('rules.after')}</li>
          </ul>
        </Card>

        <Tabs
          label={t('tabsLabel')}
          tabs={TABS.map((id) => ({ id, label: t(`tab.${id}`) }))}
          value={format}
          onChange={setFormat}
          gap={24}
        >
          <Card style={sectionStyle}>
            <p className="sm">{t(`intro.${format}`)}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="secondary" icon={Download} onClick={download}>
                {t('download', { format })}
              </Button>
              <Button variant="soft" icon={Copy} onClick={() => void copy()}>
                {t(`copy.${format}`)}
              </Button>
            </div>
          </Card>

          {tabular && (
            <Card
              as="section"
              style={sectionStyle}
              aria-labelledby="import-columns"
            >
              <h2 id="import-columns" className="h3">
                {t('columns.title')}
              </h2>
              <TableScroll label={t('columns.caption')}>
                <table className="table">
                  <caption className="sr-only">{t('columns.caption')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('columns.column')}</th>
                      <th scope="col">{t('columns.meaning')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {QUESTION_IMPORT_COLUMNS.filter(
                      (c) => !c.startsWith('option') || c === OPTION_COLUMNS[0],
                    ).map((column) => (
                      <tr key={column}>
                        <th scope="row" style={rowHeadStyle}>
                          <Code>
                            {column === OPTION_COLUMNS[0]
                              ? `${OPTION_COLUMNS[0]} … ${OPTION_COLUMNS.at(-1)}`
                              : column}
                          </Code>
                        </th>
                        <td className="sm">{columnMeaning(column)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </Card>
          )}

          <Card
            as="section"
            style={sectionStyle}
            aria-labelledby="import-types"
          >
            <h2 id="import-types" className="h3">
              {t('types.title')}
            </h2>
            <TableScroll label={t('types.caption')}>
              <table className="table">
                <caption className="sr-only">{t('types.caption')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('types.kind')}</th>
                    <th scope="col">{t('types.code')}</th>
                    {tabular ? (
                      <>
                        <th scope="col">
                          <Code>{t('types.options')}</Code>
                        </th>
                        <th scope="col">
                          <Code>{t('types.answer')}</Code>
                        </th>
                      </>
                    ) : (
                      <>
                        <th scope="col">{t('types.fields')}</th>
                        <th scope="col">{t('types.meaning')}</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="sm">
                  {QUESTION_TYPES.map((type) => (
                    <tr key={type}>
                      <th scope="row" style={rowHeadStyle}>
                        {questionLabel(type)}
                      </th>
                      <td>
                        <Code>{type}</Code>
                      </td>
                      {tabular ? (
                        <>
                          <td style={{ minWidth: 180 }}>{optionsRule(type)}</td>
                          <td style={{ minWidth: 220 }}>{answerRule(type)}</td>
                        </>
                      ) : (
                        <>
                          <td>
                            <Code>{jsonFields(type).join(', ')}</Code>
                          </td>
                          <td style={{ minWidth: 260 }}>{jsonRule(type)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Card>

          <Card
            as="section"
            style={sectionStyle}
            aria-labelledby="import-example"
          >
            <h2 id="import-example" className="h3">
              {t('example.title', { count: QUESTION_TYPES.length })}
            </h2>
            <p className="sm muted">
              {format === 'xlsx'
                ? t('example.hintXlsx')
                : t('example.hint', { format })}
            </p>
            {tabular && (
              <TableScroll label={t('example.tableCaption')}>
                <table className="table">
                  <caption className="sr-only">
                    {t('example.tableCaption')}
                  </caption>
                  <thead>
                    <tr>
                      {rows[0].map((column) => (
                        <th key={column} scope="col">
                          <Code>{column}</Code>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="sm">
                    {rows.slice(1).map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) => (
                          <td
                            key={j}
                            style={{
                              whiteSpace: j === 1 ? 'normal' : 'nowrap',
                              minWidth: j === 1 ? 240 : undefined,
                            }}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}
            {format !== 'xlsx' && (
              <pre
                style={preStyle}
                tabIndex={0}
                aria-label={t('example.fileLabel', {
                  format: t(`tab.${format}`),
                })}
              >
                {format === 'csv' ? importCsv() : importJson()}
              </pre>
            )}
          </Card>
        </Tabs>
      </div>
    </TeacherShell>
  );
}
