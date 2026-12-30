import { act, fireEvent, render, screen } from '@testing-library/react';
import type { QuestionImageOwnerView } from '@classail/contracts';
import { ApiError } from '@classail/web-core/api';
import { toast } from '@classail/ui';
import {
  QuestionImageField,
  imageAt,
  useQuestionImages,
  withImage,
  type EditableQuestion,
  type ImageSlot,
} from './QuestionImageField';
import { quizApi, toQuestionInput } from './quizApi';
import { isBlankQuestion, questionIssues } from './validate';
import { exportWarnings } from './quizExport';
import { photoToUpload } from '../../lib/photo';

jest.mock('./quizApi', () => ({
  ...jest.requireActual('./quizApi'),
  quizApi: { uploadImage: jest.fn() },
}));
jest.mock('../../lib/photo', () => ({
  ...jest.requireActual('../../lib/photo'),
  photoToUpload: jest.fn(async (file: File) => file),
}));
jest.mock('@classail/ui', () => ({
  ...jest.requireActual('@classail/ui'),
  toast: jest.fn(),
}));

const uploadImage = jest.mocked(quizApi.uploadImage);
const stored = (n: number, alt = ''): QuestionImageOwnerView => ({
  imageId: `anh-${n}`,
  url: `https://kho.test/${n}.webp?sig=1`,
  urlExpiresAt: '2099-01-01T00:00:00.000Z',
  width: 400,
  height: 220,
  alt,
});
const choice = (over: Partial<EditableQuestion> = {}): EditableQuestion =>
  ({
    type: 'SINGLE_CHOICE',
    text: 'Hình nào là cây nhị phân tìm kiếm?',
    options: ['', '', '', ''],
    correctIndex: 1,
    ...over,
  }) as EditableQuestion;
const png = () => new File(['x'], 'cay.png', { type: 'image/png' });

const setImage = jest.fn();
function Field({ slot = 'question' as ImageSlot }) {
  const images = useQuestionImages('quiz-1', setImage);
  return (
    <>
      <output>{String(images.uploading)}</output>
      <QuestionImageField
        n={1}
        image={null}
        state={images.stateOf('k1', slot)}
        readOnly={false}
        onPick={(file) => void images.upload('k1', slot, file)}
        onAlt={jest.fn()}
        onRemove={jest.fn()}
      />
    </>
  );
}
const pick = async (file: File) => {
  const input = document.querySelector('input[type=file]') as HTMLInputElement;
  await act(
    async () => void fireEvent.change(input, { target: { files: [file] } }),
  );
};

describe('Tải ảnh cho câu hỏi (BR-52, RB-155)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('tải xong thì gắn ảnh theo khoá của câu; đang tải thì chưa cho xuất bản', async () => {
    let done: (image: QuestionImageOwnerView) => void = () => undefined;
    uploadImage.mockReturnValue(new Promise((resolve) => (done = resolve)));
    render(<Field />);
    await pick(png());
    expect(
      screen.getByRole('button', { name: 'Đang tải ảnh lên' }),
    ).toBeDisabled();
    expect(screen.getByText('true')).toBeInTheDocument();
    await act(async () => done(stored(1)));
    expect(setImage).toHaveBeenCalledWith('k1', 'question', stored(1));
    expect(screen.getByText('false')).toBeInTheDocument();
  });

  it('API chưa có đường tải ảnh: báo đang phát triển, câu giữ nguyên', async () => {
    uploadImage.mockRejectedValue(
      new ApiError(404, 'NOT_FOUND', 'Cannot POST'),
    );
    render(<Field />);
    await pick(png());
    expect(toast).toHaveBeenCalledWith(
      'Tính năng đang được phát triển',
      'info',
    );
    expect(setImage).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tệp sai loại thì báo ngay, không gọi API, đổi nút thành Chọn ảnh khác', async () => {
    render(<Field />);
    await pick(new File(['x'], 'cay.gif', { type: 'image/gif' }));
    expect(screen.getByRole('alert')).toHaveTextContent('GIF');
    expect(screen.getByRole('button', { name: 'Chọn ảnh khác' })).toBeEnabled();
    expect(photoToUpload).not.toHaveBeenCalled();
    expect(uploadImage).not.toHaveBeenCalled();
  });
});

describe('Ảnh trong câu đang soạn', () => {
  it('đặt, gỡ ảnh lựa chọn; gỡ hết thì không còn danh sách ảnh', () => {
    const one = withImage(choice(), 2, stored(3));
    expect(one.optionImages).toEqual([null, null, stored(3), null]);
    expect(imageAt(one, 2)).toEqual(stored(3));
    expect(withImage(one, 2, null).optionImages).toBeNull();
    // Câu đã đổi dạng trong lúc ảnh đang lên.
    const poll = { type: 'POLL', text: '', options: ['', ''] } as never;
    expect(withImage(poll, 0, stored(1))).toBe(poll);
  });

  it('khi lưu chỉ gửi id và mô tả; câu không có ảnh thì không có trường ảnh', () => {
    const q = withImage(
      withImage(choice(), 'question', stored(1, 'Cây AVL')),
      0,
      stored(2),
    );
    expect(toQuestionInput(q)).toMatchObject({
      image: { imageId: 'anh-1', alt: 'Cây AVL' },
      optionImages: [{ imageId: 'anh-2', alt: '' }, null, null, null],
    });
    expect(Object.keys(toQuestionInput(q).image ?? {})).toEqual([
      'imageId',
      'alt',
    ]);
    const plain = toQuestionInput(choice({ image: null, optionImages: null }));
    expect(plain).not.toHaveProperty('image');
    expect(plain).not.toHaveProperty('optionImages');
  });

  it('lựa chọn có ảnh được để trống chữ; câu có ảnh không còn là câu trống', () => {
    const all = choice({ optionImages: [1, 2, 3, 4].map((n) => stored(n)) });
    expect(questionIssues(all)).toEqual([]);
    expect(
      questionIssues({ ...all, optionImages: [stored(1), null, null, null] }),
    ).toHaveLength(1);
    const blank = choice({ text: '', correctIndex: null } as never);
    expect(isBlankQuestion(blank)).toBe(true);
    expect(isBlankQuestion({ ...blank, image: stored(1) })).toBe(false);
  });

  it('xuất ra tệp thì báo trước là ảnh không đi theo', () => {
    expect(
      exportWarnings([
        choice({ image: stored(1), options: ['a', 'b', 'c', 'd'] } as never),
      ]),
    ).toEqual([{ kind: 'images', question: 1, row: 2 }]);
  });

  it('lựa chọn chỉ có ảnh: tệp xuất để trống ô nên báo cả lỗi khi nhập lại', () => {
    const all = choice({ optionImages: [1, 2, 3, 4].map((n) => stored(n)) });
    expect(questionIssues(all)).toEqual([]);
    expect(exportWarnings([all]).map((w) => w.kind)).toEqual([
      'incomplete',
      'images',
    ]);
  });
});
