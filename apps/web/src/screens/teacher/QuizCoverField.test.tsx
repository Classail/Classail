import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { tr } from '@classail/web-core/i18n';
import type { QuizDetail } from '@classail/contracts';
import { dQuizEditor } from '../../lib/i18n/messages/d-quiz-editor';
import { COVER_PRESETS, coverPresetFile } from './coverPresets';
import { quizApi } from './quizApi';
import { QuizCoverField } from './QuizCoverField';
import { photoToUpload } from '../../lib/photo';

jest.mock('./quizApi', () => ({
  quizApi: { putCover: jest.fn(), removeCover: jest.fn() },
}));
// jsdom không có canvas: phần dựng SVG thành PNG kiểm ở apps/web-e2e/src/quiz-editor.spec.ts.
jest.mock('./coverPresets', () => ({
  ...jest.requireActual('./coverPresets'),
  coverPresetFile: jest.fn(),
}));

// Đổi, thu nhỏ ảnh thật kiểm ở lib/photo.test.ts và apps/web-e2e/src/photo-upload.spec.ts.
jest.mock('../../lib/photo', () => ({
  ...jest.requireActual('../../lib/photo'),
  photoToUpload: jest.fn(),
}));

const putCover = jest.mocked(quizApi.putCover);
const presetFile = jest.mocked(coverPresetFile);
const quiz = (over: Partial<QuizDetail> = {}) =>
  ({
    id: 'q1',
    title: 'Ôn tập CSC10002',
    coverImageUrl: null,
    revisionOfId: null,
    ...over,
  }) as QuizDetail;
const t = (key: Parameters<typeof tr<typeof dQuizEditor>>[1]) =>
  tr(dQuizEditor, key);
const open = () =>
  fireEvent.click(
    screen.getByRole('button', { name: t('cover.presets.open') }),
  );

describe('Nền mẫu ảnh bìa quiz (BR-22, RB-101)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('mỗi nền mẫu có một tệp SVG 16:9, màu phẳng, không gọi tài nguyên ngoài', () => {
    for (const preset of COVER_PRESETS) {
      const file = join(__dirname, `../../../public/quiz-covers/${preset}.svg`);
      expect(existsSync(file)).toBe(true);
      const svg = readFileSync(file, 'utf8');
      // Firefox cần width, height mới vẽ được SVG lên canvas.
      expect(svg).toContain('width="1600" height="900" viewBox="0 0 1600 900"');
      expect(svg).not.toMatch(/gradient|filter|href|<script|<image/i);
    }
  });

  it('chọn một nền thì tải lên như ảnh bìa rồi đóng hộp', async () => {
    const file = new File(['x'], 'dunes.png', { type: 'image/png' });
    const saved = quiz({ coverImageUrl: 'https://kho/anh.webp' });
    presetFile.mockResolvedValue(file);
    let finish: (detail: QuizDetail) => void = () => undefined;
    putCover.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const onChange = jest.fn();
    render(<QuizCoverField quiz={quiz()} onChange={onChange} />);
    open();
    expect(screen.getByRole('dialog').querySelectorAll('li')).toHaveLength(
      COVER_PRESETS.length,
    );

    const name = t('cover.presets.names.dunes');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }));
    });
    expect(presetFile).toHaveBeenCalledWith('dunes');
    expect(putCover).toHaveBeenCalledWith('q1', file);
    // Đang lưu thì bấm nền khác không gửi thêm lần nữa.
    fireEvent.click(
      screen.getByRole('button', { name: t('cover.presets.names.sail') }),
    );
    expect(presetFile).toHaveBeenCalledTimes(1);

    await act(async () => finish(saved));
    expect(onChange).toHaveBeenCalledWith(saved);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lưu hỏng thì hộp còn mở, báo lỗi trong hộp và chọn lại được', async () => {
    presetFile.mockRejectedValueOnce(new Error('hỏng'));
    const onChange = jest.fn();
    render(<QuizCoverField quiz={quiz()} onChange={onChange} />);
    open();
    const name = t('cover.presets.names.tiles');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }));
    });
    expect(screen.getByRole('dialog')).toContainElement(
      screen.getByRole('alert'),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('cover.uploadFailed'),
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });

  it('đang có ảnh bìa thì nhắc nền mẫu sẽ thay ảnh; bản sửa không có nút chọn', () => {
    const { rerender } = render(
      <QuizCoverField
        quiz={quiz({ coverImageUrl: 'https://kho/anh.webp' })}
        onChange={jest.fn()}
      />,
    );
    open();
    expect(screen.getByText(t('cover.presets.replaces'))).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    rerender(
      <QuizCoverField
        quiz={quiz({ revisionOfId: 'q0' })}
        onChange={jest.fn()}
      />,
    );
    expect(
      screen.queryByRole('button', { name: t('cover.presets.open') }),
    ).not.toBeInTheDocument();
  });
});

describe('Tải ảnh bìa từ máy (RB-101)', () => {
  beforeEach(() => jest.clearAllMocks());
  const pick = async (container: HTMLElement, file: File) => {
    const input = container.querySelector('input[type=file]') as Element;
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
  };
  const heic = new File(['x'], 'IMG_1.HEIC', { type: '' });

  it('ảnh HEIC đổi xong mới gửi', async () => {
    const ready = new File(['j'], 'photo.jpg', { type: 'image/jpeg' });
    jest.mocked(photoToUpload).mockResolvedValue(ready);
    putCover.mockResolvedValue(quiz());
    const { container } = render(
      <QuizCoverField quiz={quiz()} onChange={jest.fn()} />,
    );
    await pick(container, heic);
    expect(photoToUpload).toHaveBeenCalledWith(heic, {
      maxBytes: 2 * 1024 * 1024,
      maxEdge: 1600,
    });
    expect(putCover).toHaveBeenCalledWith('q1', ready);
  });

  it('sai loại hay ảnh hỏng thì báo rõ, không gửi và chọn lại được', async () => {
    const { container } = render(
      <QuizCoverField quiz={quiz()} onChange={jest.fn()} />,
    );
    await pick(container, new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(screen.getByRole('alert')).toHaveTextContent('chưa nhận ảnh GIF');
    expect(photoToUpload).not.toHaveBeenCalled();
    jest.mocked(photoToUpload).mockRejectedValue(new Error('hỏng'));
    await pick(container, heic);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Không đọc được ảnh này',
    );
    expect(putCover).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: t('cover.upload') }),
    ).toBeEnabled();
  });
});
