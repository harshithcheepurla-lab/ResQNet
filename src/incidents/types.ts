export type VerificationStatus = 'Pending Review' | 'Under Verification' | 'Verified' | 'Rejected' | 'Duplicate';
export type VerificationEvent = { status: VerificationStatus; reviewer: string; reviewedAt: string; note: string };
export type IncidentReport = {
  id: string; title: string; category: string; description: string; severity: string;
  location: string; lat: number; lng: number; city: string; state: string; country: string;
  status: VerificationStatus; source: string; reporterContact?: string; created: string; submittedAt: string; occurredAt?: string; updated: string;
  evidenceId?: string; evidenceName?: string; evidenceType?: string; assignedReviewer?: string;
  verificationNotes?: string; verificationHistory: VerificationEvent[]; lastVerifiedAt?: string;
  supportingReportIds: string[]; syncStatus: 'Local demo' | 'Queued on device' | 'Awaiting backend' | 'Connected backend'; duplicateOf?: string;
};

const statusMap: Record<string, VerificationStatus> = {
  'Unverified': 'Pending Review', 'Pending Review': 'Pending Review',
  'Under Review': 'Under Verification', 'Under Verification': 'Under Verification',
  'Verified': 'Verified', 'Rejected': 'Rejected', 'Duplicate': 'Duplicate', 'Outdated': 'Pending Review',
};
export function normalizeIncident(input: Partial<IncidentReport> & Record<string, unknown>): IncidentReport {
  const created = typeof input.created === 'string' ? input.created : new Date().toISOString();
  const status = statusMap[String(input.status || 'Pending Review')] || 'Pending Review';
  return {
    ...(input as IncidentReport), status, created, submittedAt: typeof input.submittedAt === 'string' ? input.submittedAt : created,
    updated: typeof input.updated === 'string' ? input.updated : created,
    verificationHistory: Array.isArray(input.verificationHistory) ? input.verificationHistory as VerificationEvent[] : [],
    supportingReportIds: Array.isArray(input.supportingReportIds) ? input.supportingReportIds as string[] : [],
    syncStatus: input.syncStatus === 'Queued on device' || input.syncStatus === 'Awaiting backend' || input.syncStatus === 'Connected backend' ? input.syncStatus : 'Local demo',
  };
}
export function newIncidentId(): string {
  const token = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 10) : Math.random().toString(36).slice(2, 12);
  return `RQ-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${token.toUpperCase()}`;
}
export const isAwaitingReview = (status: string) => status === 'Pending Review' || status === 'Under Verification';
