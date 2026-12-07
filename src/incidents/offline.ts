import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { IncidentReport } from './types';
import { supabase } from '../lib/supabase';

interface ResQNetOfflineDB extends DBSchema {
  reports: { key: string; value: IncidentReport };
  attachments: { key: string; value: { id: string; blob: Blob; name: string; type: string; savedAt: string } };
}
let database: Promise<IDBPDatabase<ResQNetOfflineDB>> | undefined;
export function incidentDb() {
  database ||= openDB<ResQNetOfflineDB>('resqnet-offline', 2, { upgrade(db) {
    if (!db.objectStoreNames.contains('reports')) db.createObjectStore('reports', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('attachments')) db.createObjectStore('attachments', { keyPath: 'id' });
  } });
  return database;
}
export async function queueReport(report: IncidentReport, evidence?: File) {
  const db = await incidentDb();
  const tx = db.transaction(['reports', 'attachments'], 'readwrite');
  const current = await tx.objectStore('reports').get(report.id);
  if (!current) await tx.objectStore('reports').put({ ...report, syncStatus: 'Queued on device' });
  if (evidence && !(await tx.objectStore('attachments').get(report.id))) {
    await tx.objectStore('attachments').put({ id: report.id, blob: evidence, name: evidence.name, type: evidence.type, savedAt: new Date().toISOString() });
  }
  await tx.done;
  window.dispatchEvent(new Event('queue-change'));
}
export async function storeEvidence(reportId: string, evidence: File) {
  const db = await incidentDb();
  await db.put('attachments', { id: reportId, blob: evidence, name: evidence.name, type: evidence.type, savedAt: new Date().toISOString() });
}
export async function getEvidenceUrl(reportId: string): Promise<string | null> {
  const item = await (await incidentDb()).get('attachments', reportId);
  if (item) return URL.createObjectURL(item.blob);
  if (!supabase) return null;
  const { data, error } = await supabase.storage.from('incident-evidence').createSignedUrl(reportId, 300);
  return error ? null : data.signedUrl;
}
export async function getQueuedEvidence(reportId: string): Promise<File | undefined> {
  const item = await (await incidentDb()).get('attachments', reportId);
  return item ? new File([item.blob], item.name, { type: item.type }) : undefined;
}
export async function removeQueuedReport(reportId: string) {
  const db = await incidentDb();
  const tx = db.transaction(['reports', 'attachments'], 'readwrite');
  await tx.objectStore('reports').delete(reportId);
  await tx.objectStore('attachments').delete(reportId);
  await tx.done;
  window.dispatchEvent(new Event('queue-change'));
}
export async function pendingReportCount() { return (await incidentDb()).count('reports'); }
export async function listQueuedReports() { return (await incidentDb()).getAll('reports'); }
