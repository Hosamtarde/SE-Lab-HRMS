import type { Role } from '../../auth/AuthContext';
import type { BadgeTone } from '../ui';

// The badge tone of each role in the employee screens.
export const ROLE_TONES: Record<Role, BadgeTone> = {
  Employee: 'neutral',
  Manager: 'info',
  'HR Admin': 'brand',
};
