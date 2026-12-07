import { distanceKm } from '../location/location';
import type { IncidentReport } from './types';
export function inspectReport(report: IncidentReport, existing: IncidentReport[]) {
  const similar = existing.filter(other => other.id !== report.id && other.category === report.category &&
    distanceKm(report.lat, report.lng, other.lat, other.lng) <= 2 &&
    Math.abs(new Date(report.submittedAt).getTime() - new Date(other.submittedAt).getTime()) <= 24 * 60 * 60 * 1000 &&
    !['Rejected', 'Duplicate'].includes(other.status));
  const flags: string[] = [];
  if (report.description.trim().length < 30) flags.push('Short description: add observable details for review.');
  if (!report.evidenceId) flags.push('No photo or video evidence attached.');
  if (similar.length) flags.push(`${similar.length} potentially similar report(s) within 2 km and 24 hours; compare before deciding.`);
  if (Date.now() - new Date(report.submittedAt).getTime() > 6 * 60 * 60 * 1000) flags.push('Report is older than six hours; confirm that the situation is still current.');
  return { similar, flags, completeness: Math.max(0, Math.min(100, Math.round(35 + (report.description.length >= 30 ? 20 : 0) + (report.location ? 15 : 0) + (report.lat && report.lng ? 15 : 0) + (report.evidenceId ? 15 : 0)))) };
}
