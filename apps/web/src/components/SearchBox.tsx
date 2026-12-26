'use client';

import { Search } from 'lucide-react';
import { Ic } from '@classail/ui';

/** Ô tìm một dòng không có nhãn hiện trên màn, có kính lúp ở đầu ô; `label` cho trình đọc màn hình. */
export function SearchBox({
  value,
  onChange,
  label,
  placeholder = label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
}) {
  return (
    <span className="search-box">
      <Ic i={Search} size={18} />
      <input
        className="input"
        type="search"
        enterKeyHint="search"
        placeholder={placeholder}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}
