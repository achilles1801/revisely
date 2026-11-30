// Throwaway.
export interface AuditStep { name: string; tab: string; screen?: string; params?: object }
export const AUDIT_STEPS: AuditStep[] = [
  {"name": "gaps", "tab": "ActivityTab", "screen": "ActivitySection", "params": {"section": "gaps"}},
];
