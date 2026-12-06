export type StaffUser = { userId: string; employeeId: string; displayName: string; role: 'super_admin' | 'employee' };

// Fallback until the first snapshot brings the live clinic list (snapshot.clinics).
export const demoLocations = ['Laguna Niguel', 'Dana Point', 'Mission Viejo', 'Fort Fitness - Laguna Hills'];
export const demoLeadTypes = ['Physical Therapy', 'Rx Massage', 'Pelvic Health PT', 'StretchFix', 'Wellness Program', 'Chiropractic Services', 'General inquiry', 'Other'] as const;

/** Records of the local demo store use this id prefix; every other lead id is a live Rausch lead. */
export const DEMO_ID_PREFIX = '00000000-0000-4000-8000-';
export const isDemoRecordId = (id: string) => id.startsWith(DEMO_ID_PREFIX);
