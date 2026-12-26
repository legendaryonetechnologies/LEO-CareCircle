import type { RoleKey } from '@/types/domain';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'archive'
  | 'export'
  | 'settings';

export type ModuleKey =
  | 'dashboard'
  | 'participants'
  | 'programmes'
  | 'support'
  | 'attendance'
  | 'observations'
  | 'fees'
  | 'reports'
  | 'settings';

export interface RoleDefinition {
  key: RoleKey;
  label: string;
  shortLabel: string;
  description: string;
  demoUserName: string;
  accentColor: string;
  permissions: Record<ModuleKey, PermissionAction[]>;
}

const ALL: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'archive', 'export', 'settings'];

export const ROLE_DEFINITIONS: Record<RoleKey, RoleDefinition> = {
  director: {
    key: 'director',
    label: 'Centre Director',
    shortLabel: 'Director',
    description: 'Full demonstration access across all modules, approvals, reports, and configuration.',
    demoUserName: 'Meenakshi Sundaram',
    accentColor: 'bg-navy-800 text-white',
    permissions: {
      dashboard: ['view', 'export'],
      participants: ALL,
      programmes: ALL,
      support: ALL,
      attendance: ALL,
      observations: ALL,
      fees: ALL,
      reports: ['view', 'export'],
      settings: ALL,
    },
  },
  coordinator: {
    key: 'coordinator',
    label: 'Coordinator',
    shortLabel: 'Coordinator',
    description: 'Manages schedules, rosters, capacity checks, support record reviews, and reports.',
    demoUserName: 'Karthik Narayanan',
    accentColor: 'bg-teal-600 text-white',
    permissions: {
      dashboard: ['view', 'export'],
      participants: ['view', 'create', 'edit', 'archive', 'export'],
      programmes: ['view', 'create', 'edit', 'approve', 'export'],
      support: ['view', 'create', 'edit', 'approve', 'export'],
      attendance: ['view', 'create', 'edit', 'approve', 'export'],
      observations: ['view', 'create', 'edit', 'approve', 'export'],
      fees: ['view', 'create', 'edit', 'export'],
      reports: ['view', 'export'],
      settings: ['view'],
    },
  },
  support_worker: {
    key: 'support_worker',
    label: 'Support Worker',
    shortLabel: 'Support Worker',
    description: 'Records daily attendance, handover notes, and draft activity observations.',
    demoUserName: 'Divya Bharathi',
    accentColor: 'bg-peach-500 text-white',
    permissions: {
      dashboard: ['view'],
      participants: ['view'],
      programmes: ['view'],
      support: ['view', 'create', 'edit'],
      attendance: ['view', 'create', 'edit'],
      observations: ['view', 'create', 'edit'],
      fees: [],
      reports: ['view'],
      settings: [],
    },
  },
  facilitator: {
    key: 'facilitator',
    label: 'Programme Facilitator',
    shortLabel: 'Facilitator',
    description: 'Configures activity plans, session schedules, attendance marks, and participation notes.',
    demoUserName: 'Senthil Kumar',
    accentColor: 'bg-navy-600 text-white',
    permissions: {
      dashboard: ['view'],
      participants: ['view'],
      programmes: ['view', 'create', 'edit', 'export'],
      support: ['view', 'edit'],
      attendance: ['view', 'create', 'edit'],
      observations: ['view', 'create', 'edit'],
      fees: [],
      reports: ['view', 'export'],
      settings: [],
    },
  },
  family_liaison: {
    key: 'family_liaison',
    label: 'Family Liaison',
    shortLabel: 'Family Liaison',
    description: 'Reviews family draft updates, manages consent notes, and shares demo fee statements.',
    demoUserName: 'Lakshmi Priya',
    accentColor: 'bg-teal-700 text-white',
    permissions: {
      dashboard: ['view'],
      participants: ['view', 'edit', 'export'],
      programmes: ['view'],
      support: ['view'],
      attendance: ['view'],
      observations: ['view', 'create', 'edit', 'approve', 'export'],
      fees: ['view', 'export'],
      reports: ['view', 'export'],
      settings: [],
    },
  },
};

export function hasPermission(
  role: RoleKey,
  module: ModuleKey,
  action: PermissionAction
): boolean {
  const def = ROLE_DEFINITIONS[role];
  if (!def) return false;
  return def.permissions[module]?.includes(action) ?? false;
}

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLE_DEFINITIONS);
