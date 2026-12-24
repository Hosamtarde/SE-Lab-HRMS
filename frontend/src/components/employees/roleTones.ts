import type { Role } from '../../auth/AuthContext';
import type { BadgeTone } from '../ui';

export const ROLE_TONES: Record<Role, BadgeTone> = {
  Employee: 'neutral',
  Manager: 'info',
  'HR Admin': 'brand',
};
