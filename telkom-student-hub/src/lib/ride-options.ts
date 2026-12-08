import type { Gender } from '@/types/database';

export const GENDER_OPTIONS = [
  { value: 'female', label: 'Perempuan' },
  { value: 'male', label: 'Laki-laki' },
  { value: 'other', label: 'Lainnya' },
] as const satisfies readonly { value: Gender; label: string }[];

export function genderLabel(gender?: Gender | null) {
  return GENDER_OPTIONS.find((option) => option.value === gender)?.label ?? 'Tidak dibagikan';
}

export const RIDE_CATEGORY_ID = '11111111-1111-1111-1111-111111111111';
export const BANDUNG_TIMEZONE = 'Asia/Jakarta';

export function bandungDate(date: string | Date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: BANDUNG_TIMEZONE }).format(new Date(date));
}
