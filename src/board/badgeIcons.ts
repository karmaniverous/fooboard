/**
 * The lucide icon drawn for each status-set badge icon (0.4.0, Decision
 * 130.4): on the board's chips, in the legend and in the Statuses
 * editor.
 *
 * @module
 */
import {
  Bug,
  CircleAlert,
  CircleSlash,
  Clock,
  Flag,
  Info,
  type LucideIcon,
  OctagonAlert,
  ShieldOff,
} from 'lucide-react';

import type { BadgeIcon } from '@/domain/config/statusSets';

export const BADGE_ICON: Record<BadgeIcon, LucideIcon> = {
  flag: Flag,
  'octagon-alert': OctagonAlert,
  'circle-alert': CircleAlert,
  info: Info,
  'shield-off': ShieldOff,
  clock: Clock,
  'circle-slash': CircleSlash,
  bug: Bug,
};
