import type { GradebookActivityType } from '@aquora/contracts';
import { tr } from '@aquora/web-core/i18n';
import { aUi } from '@aquora/web-core/i18n/messages/a-ui';

const TYPES: GradebookActivityType[] = [
  'ASSIGNMENT',
  'LIVE',
  'PAPER_EXAM',
  'ESSAY_EXAM',
];

/** Nhãn loại hoạt động trong bảng điểm; dịch lúc đọc theo ngôn ngữ hiện tại (getter), nên đọc trong lúc vẽ. */
export const activityLabel = Object.defineProperties(
  {},
  Object.fromEntries(
    TYPES.map((type) => [
      type,
      { enumerable: true, get: () => tr(aUi, `activity.${type}`) },
    ]),
  ),
) as Readonly<Record<GradebookActivityType, string>>;
