// Throwaway.
export interface AuditStep { name: string; tab: string; screen?: string; params?: object }
export const AUDIT_STEPS: AuditStep[] = [
  { name: 'activity', tab: 'ActivityTab' },
];
