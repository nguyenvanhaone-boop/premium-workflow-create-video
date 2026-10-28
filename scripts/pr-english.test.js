import {describe, expect, it} from 'vitest';
import {findVietnamese} from './pr-english.mjs';

describe('PR English check', () => {
  it('accepts an English title and description', () => {
    expect(findVietnamese({title: 'Reject empty generation video output', body: '## What\n\nChecks the MP4 size.\n\n## How it was tested\n\n- [x] `npm test`'})).toEqual([]);
  });

  it('reports Vietnamese in the title and in each description line', () => {
    expect(findVietnamese({title: 'Sửa lỗi slug', body: 'Fix the slug.\nChuyển bước kiểm tra lên trước.'})).toEqual(['Tiêu đề: Sửa lỗi slug', 'Chuyển bước kiểm tra lên trước.']);
  });

  it('allows Vietnamese inside code, code blocks and HTML comments', () => {
    const body = 'Show `Đang chạy` while waiting.\n\n```\nn8n lỗi tại node "TTS"\n```\n<!-- Mô tả -->\nDone.';
    expect(findVietnamese({title: 'Show the running label', body})).toEqual([]);
  });

  it('catches Vietnamese without the letter đ or tone marks only', () => {
    expect(findVietnamese({title: 'Them nut', body: 'Thêm nút'})).toEqual(['Thêm nút']);
  });
});
