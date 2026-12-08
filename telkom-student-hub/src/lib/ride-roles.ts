import type { Profile } from '@/types/database';

export function canDrive(user: Profile | null) {
  return Boolean(user && !user.is_admin && (!user.account_role || user.account_role === 'member' || user.account_role === 'driver'));
}

export function canRequest(user: Profile | null) {
  return Boolean(user && !user.is_admin && (!user.account_role || user.account_role === 'member' || user.account_role === 'passenger'));
}
