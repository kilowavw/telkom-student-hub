import type { ReportStatus } from '@/types/database';

export const REPORT_REASONS = [
  'Perilaku tidak sesuai',
  'Informasi palsu',
  'Penipuan',
  'Pelecehan',
  'Pengemudi berbahaya',
  'Lainnya',
];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: 'Baru', reviewed: 'Ditinjau', resolved: 'Selesai', dismissed: 'Ditutup',
};
