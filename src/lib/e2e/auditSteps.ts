// Throwaway.
export interface AuditStep { name: string; tab: string; screen?: string; params?: object }
export const AUDIT_STEPS: AuditStep[] = [
  {"name": "activity", "tab": "ActivityTab"},
  {"name": "month", "tab": "ActivityTab", "screen": "ActivityMonth"},
  {"name": "day", "tab": "ActivityTab", "screen": "ActivityDay", "params": {"date": "2026-11-03"}},
  {"name": "all", "tab": "ActivityTab", "screen": "ActivityAll", "params": {}},
  {"name": "weak", "tab": "ActivityTab", "screen": "ActivitySection", "params": {"section": "weak"}},
  {"name": "last", "tab": "ActivityTab", "screen": "LastRevised", "params": {}},
  {"name": "plan", "tab": "Home", "screen": "PlanEdit"},
  {"name": "quota", "tab": "Home", "screen": "PlanEdit"},
  {"name": "calc", "tab": "Home", "screen": "PrayerCalculation"},
  {"name": "audio", "tab": "Read", "screen": "QuranReader", "params": {"pageNumber": 379}},
];
