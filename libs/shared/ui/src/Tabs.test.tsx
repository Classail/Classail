import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Segmented, Tabs } from './Layout';

type Group = 'teacher' | 'learner' | 'account';

function HelpTabs() {
  const [group, setGroup] = useState<Group>('teacher');
  return (
    <Tabs<Group>
      label="Nhóm hướng dẫn"
      value={group}
      onChange={setGroup}
      tabs={[
        { id: 'teacher', label: 'Giảng viên' },
        { id: 'learner', label: 'Sinh viên' },
        { id: 'account', label: 'Tài khoản' },
      ]}
    >
      <p>Nội dung {group}</p>
      <button type="button">Mở hướng dẫn</button>
    </Tabs>
  );
}

const focused = () => document.activeElement;

describe('Tabs (React Aria)', () => {
  it('giữ hình .tabs, .tab, .tab-active; tab đang chọn nối với nội dung bằng aria-controls', () => {
    render(<HelpTabs />);
    const list = screen.getByRole('tablist', { name: 'Nhóm hướng dẫn' });
    expect(list).toHaveClass('tabs');
    const tab = screen.getByRole('tab', { name: 'Giảng viên' });
    expect(tab).toHaveClass('tab', 'tab-active');
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Sinh viên' })).not.toHaveClass(
      'tab-active',
    );

    const panel = screen.getByRole('tabpanel', { name: 'Giảng viên' });
    expect(panel).toHaveClass('tab-panel');
    expect(tab).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveTextContent('Nội dung teacher');
  });

  it('variant="line": hình .gtabs, nhãn nhận cả phần kèm theo', () => {
    render(
      <Tabs
        variant="line"
        label="Các mục của nhóm"
        value="work"
        onChange={() => undefined}
        tabs={[
          { id: 'work', label: 'Bài tập' },
          {
            id: 'grades',
            label: (
              <>
                Bảng điểm <span>Pro</span>
              </>
            ),
          },
        ]}
      >
        <p>Nội dung</p>
      </Tabs>,
    );
    expect(screen.getByRole('tablist')).toHaveClass('gtabs');
    expect(screen.getByRole('tab', { name: 'Bài tập' })).toHaveClass(
      'gtab',
      'gtab-on',
    );
    expect(screen.getByRole('tab', { name: 'Bảng điểm Pro' })).not.toHaveClass(
      'gtab-on',
    );
  });

  it('mũi tên trái, phải chuyển và chọn tab, Home, End về đầu, cuối; Tab đi vào nội dung', async () => {
    const user = userEvent.setup();
    render(<HelpTabs />);
    await user.tab();
    expect(focused()).toBe(screen.getByRole('tab', { name: 'Giảng viên' }));

    await user.keyboard('{ArrowRight}');
    const learner = screen.getByRole('tab', { name: 'Sinh viên' });
    expect(focused()).toBe(learner);
    expect(learner).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Nội dung learner');

    await user.keyboard('{End}');
    expect(focused()).toBe(screen.getByRole('tab', { name: 'Tài khoản' }));
    await user.keyboard('{Home}');
    expect(focused()).toBe(screen.getByRole('tab', { name: 'Giảng viên' }));
    await user.keyboard('{ArrowLeft}');
    expect(focused()).toBe(screen.getByRole('tab', { name: 'Tài khoản' }));

    await user.tab();
    expect(focused()).toBe(
      screen.getByRole('button', { name: 'Mở hướng dẫn' }),
    );
  });

  it('aside nằm cùng hàng với dải tab; scroll bọc dải tab trong khung cuộn ngang', () => {
    render(
      <Tabs<'a' | 'b'>
        label="Báo cáo"
        value="a"
        onChange={() => undefined}
        tabs={[
          { id: 'a', label: 'Tổng quan' },
          { id: 'b', label: 'Từng câu' },
        ]}
        aside={<button type="button">Tải PDF</button>}
        scroll
      >
        <p>Nội dung</p>
      </Tabs>,
    );
    const list = screen.getByRole('tablist', { name: 'Báo cáo' });
    const aside = screen.getByRole('button', { name: 'Tải PDF' });
    const scroller = list.parentElement as HTMLElement;
    expect(scroller.style.overflowX).toBe('auto');
    // Khung cuộn và aside là anh em trong cùng hàng, hàng nằm trong gốc Tabs.
    const row = scroller.parentElement as HTMLElement;
    expect(row).toContainElement(aside);
    expect(row.style.display).toBe('flex');
    expect(row.parentElement).toHaveClass('tabs-root');
    expect(screen.getByRole('tabpanel')).not.toContainElement(aside);
  });

  it('bấm chuột chọn tab', async () => {
    const user = userEvent.setup();
    render(<HelpTabs />);
    await user.click(screen.getByRole('tab', { name: 'Tài khoản' }));
    expect(screen.getByRole('tabpanel', { name: 'Tài khoản' })).toBeVisible();
  });
});

describe('Segmented (React Aria)', () => {
  function Split() {
    const [by, setBy] = useState<'count' | 'size'>('count');
    return (
      <Segmented
        label="Cách chia nhóm"
        value={by}
        onChange={setBy}
        options={[
          { id: 'count', label: 'Theo số nhóm' },
          { id: 'size', label: 'Theo số người' },
        ]}
      />
    );
  }

  it('là nhóm chọn một cùng hình ray pill; mũi tên chuyển, Space chọn', async () => {
    const user = userEvent.setup();
    render(<Split />);
    const group = screen.getByRole('radiogroup', { name: 'Cách chia nhóm' });
    expect(group).toHaveClass('tabs');
    const count = screen.getByRole('radio', { name: 'Theo số nhóm' });
    const size = screen.getByRole('radio', { name: 'Theo số người' });
    expect(count).toHaveClass('tab', 'tab-active');
    expect(count).toHaveAttribute('aria-checked', 'true');

    await user.tab();
    expect(focused()).toBe(count);
    await user.keyboard('{ArrowRight}');
    expect(focused()).toBe(size);
    await user.keyboard(' ');
    expect(size).toHaveAttribute('aria-checked', 'true');
    expect(size).toHaveClass('tab-active');
    expect(count).toHaveAttribute('aria-checked', 'false');
  });
});
