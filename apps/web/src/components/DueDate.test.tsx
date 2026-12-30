import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { tr } from '@classail/web-core/i18n';
import { NO_DUE, parseDue, type DueDraft } from '../lib/dueDate';
import { eDue } from '../lib/i18n/messages/e-due';
import { DueDateField } from './DueDate';

let latest: DueDraft;
function Host() {
  const [value, setValue] = useState(NO_DUE);
  latest = value;
  return <DueDateField value={value} onChange={setValue} />;
}

const day = `${new Date().getFullYear() + 1}-06-15`;
const field = (name: 'date' | 'time') => screen.getByLabelText(tr(eDue, name));
/** jsdom không có ô ngày, giờ gõ dở: giả `badInput` như trình duyệt báo. */
const typing = (el: HTMLElement, badInput: boolean) =>
  Object.defineProperty(el, 'validity', {
    configurable: true,
    value: { badInput },
  });

describe('DueDateField (RB-153)', () => {
  it('giờ gõ dở thì báo thiếu, không âm thầm thành 23:59', () => {
    render(<Host />);
    fireEvent.change(field('date'), { target: { value: day } });
    typing(field('time'), true);
    fireEvent.change(field('time'), { target: { value: '' } });
    fireEvent.blur(field('time'));
    expect(parseDue(latest)).toEqual({ error: 'incomplete' });
    expect(screen.getByText(tr(eDue, 'error.incomplete'))).toBeInTheDocument();

    typing(field('time'), false);
    fireEvent.change(field('time'), { target: { value: '08:00' } });
    expect(latest).toMatchObject({ date: day, time: '08:00' });
    expect(parseDue(latest)).toHaveProperty('dueAt');
  });

  it('xoá ngày bằng nút của lịch thì bỏ luôn giờ tự điền', () => {
    render(<Host />);
    fireEvent.change(field('date'), { target: { value: day } });
    expect(field('time')).toHaveValue('23:59');
    fireEvent.change(field('date'), { target: { value: '' } });
    expect(parseDue(latest)).toEqual({ dueAt: null });
    expect(field('time')).toHaveValue('');
  });

  it('Bỏ hạn dựng lại hai ô để xoá phần đang gõ dở', () => {
    render(<Host />);
    const before = field('date');
    typing(before, true);
    fireEvent.blur(before);
    expect(parseDue(latest)).toEqual({ error: 'incomplete' });
    fireEvent.click(screen.getByRole('button', { name: tr(eDue, 'clear') }));
    expect(field('date')).not.toBe(before);
    expect(parseDue(latest)).toEqual({ dueAt: null });
  });
});
