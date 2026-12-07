import type { Session } from '@supabase/supabase-js';
import type { Report } from '../incidents/IncidentPages';
import type { VerificationStatus } from '../incidents/types';
import { supabase } from './supabase';

type DbIncident = {
  id: string; report_code: string; reporter_id: string; title: string; category: string; description: string;
  severity: string; location: string; city: string; state: string; country: string; latitude: number; longitude: number;
  status: VerificationStatus; source_label: string | null; reporter_contact: string | null; occurred_at: string;
  created_at: string; updated_at: string; assigned_reviewer_id: string | null; verification_notes: string | null;
  last_verified_at: string | null; duplicate_of: string | null;
  report_attachments?: Array<{ storage_path: string; file_name: string; mime_type: string }>;
  reporter_private_info?: { reporter_contact: string } | Array<{ reporter_contact: string }> | null;
};

function fromRow(row: DbIncident): Report {
  const attachment = row.report_attachments?.[0];
  const privateInfo = Array.isArray(row.reporter_private_info) ? row.reporter_private_info[0] : row.reporter_private_info;
  return {
    id: row.report_code, title: row.title, category: row.category, description: row.description, severity: row.severity,
    location: row.location, city: row.city, state: row.state, country: row.country,
    lat: Number(row.latitude), lng: Number(row.longitude), status: row.status,
    source: row.source_label || 'Authenticated community report', reporterContact: privateInfo?.reporter_contact || undefined,
    created: row.created_at, submittedAt: row.created_at, occurredAt: row.occurred_at, updated: row.updated_at,
    assignedReviewer: row.assigned_reviewer_id || undefined, verificationNotes: row.verification_notes || undefined,
    lastVerifiedAt: row.last_verified_at || undefined, duplicateOf: row.duplicate_of || undefined,
    evidenceId: attachment?.storage_path, evidenceName: attachment?.file_name, evidenceType: attachment?.mime_type,
    verificationHistory: [], supportingReportIds: [], syncStatus: 'Connected backend',
  };
}

export async function loadIncidents(city: string, state: string): Promise<Report[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('emergency_reports').select('*,report_attachments(storage_path,file_name,mime_type),reporter_private_info(reporter_contact)').ilike('city', city).ilike('state', state).order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  const rows=data as DbIncident[];
  if(!rows.length)return [];
  const ids=rows.map(row=>row.id);
  const historyResult=await supabase.from('report_verification_history').select('report_id,reviewer_id,status,note,created_at').in('report_id',ids).order('created_at',{ascending:true});
  if(historyResult.error)throw historyResult.error;
  const historyByReport=new Map<string,Report['verificationHistory']>();
  for(const event of historyResult.data||[]){const items=historyByReport.get(event.report_id)||[];items.push({status:event.status as VerificationStatus,reviewer:`Reviewer ${String(event.reviewer_id).slice(0,8)}`,reviewedAt:event.created_at,note:event.note||''});historyByReport.set(event.report_id,items)}
  const supportResult=await supabase.from('report_support').select('report_id,supporting_report_id').in('report_id',ids);
  if(supportResult.error)throw supportResult.error;
  const supportIds=Array.from(new Set((supportResult.data||[]).map(item=>item.supporting_report_id)));
  const supportingCodes=new Map<string,string>();
  if(supportIds.length){const result=await supabase.from('emergency_reports').select('id,report_code').in('id',supportIds);if(result.error)throw result.error;for(const row of result.data||[])supportingCodes.set(row.id,row.report_code)}
  const duplicateIds=Array.from(new Set(rows.map(row=>row.duplicate_of).filter((id):id is string=>Boolean(id))));
  const duplicateCodes=new Map<string,string>();
  if(duplicateIds.length){const result=await supabase.from('emergency_reports').select('id,report_code').in('id',duplicateIds);if(result.error)throw result.error;for(const row of result.data||[])duplicateCodes.set(row.id,row.report_code)}
  const supportsByReport=new Map<string,string[]>();
  for(const item of supportResult.data||[]){const code=supportingCodes.get(item.supporting_report_id);if(code)supportsByReport.set(item.report_id,[...(supportsByReport.get(item.report_id)||[]),code])}
  return rows.map(row=>({...fromRow(row),duplicateOf:row.duplicate_of?duplicateCodes.get(row.duplicate_of):undefined,verificationHistory:historyByReport.get(row.id)||[],supportingReportIds:supportsByReport.get(row.id)||[]}));
}

export async function createIncident(report: Report, session: Session, evidence?: File): Promise<Report> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const existing = await supabase.from('emergency_reports').select('*').eq('report_code', report.id).eq('reporter_id', session.user.id).maybeSingle();
  if (existing.error) throw existing.error;
  let row = existing.data as DbIncident | null;
  if (!row) {
    const result = await supabase.from('emergency_reports').insert({
      report_code: report.id, reporter_id: session.user.id, title: report.title, category: report.category,
      description: report.description, severity: report.severity, location: report.location, city: report.city,
      state: report.state, country: report.country, latitude: report.lat, longitude: report.lng,
      occurred_at: report.occurredAt,
      source_label: report.source, status: 'Pending Review',
    }).select('*').single();
    if (result.error) throw result.error;
    row = result.data as DbIncident;
  }
  if(report.reporterContact){const privateResult=await supabase.from('reporter_private_info').upsert({report_id:row.id,reporter_id:session.user.id,reporter_contact:report.reporterContact},{onConflict:'report_id'});if(privateResult.error)throw privateResult.error}
  const saved = fromRow(row);
  if (evidence) return { ...saved, evidenceId: await uploadEvidence(saved, session, evidence), evidenceName: evidence.name, evidenceType: evidence.type };
  return saved;
}

async function uploadEvidence(report: Report, session: Session, file: File): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const path = `${session.user.id}/${report.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const uploaded = await supabase.storage.from('incident-evidence').upload(path, file, { contentType: file.type, upsert: false });
  if (uploaded.error) throw uploaded.error;
  const attachment = await supabase.from('report_attachments').insert({ report_id: await reportIdFromCode(report.id), storage_path: path, file_name: file.name, mime_type: file.type, byte_size: file.size });
  if (attachment.error) throw attachment.error;
  return path;
}

async function reportIdFromCode(code: string): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('emergency_reports').select('id').eq('report_code', code).single();
  if (error) throw error;
  return data.id as string;
}

export async function reviewIncident(code: string, status: VerificationStatus, note: string, duplicateOf?: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.rpc('review_emergency_report', {
    p_report_code: code, p_status: status, p_note: note, p_duplicate_code: duplicateOf || null,
  });
  if (error) throw error;
}

export async function supportIncident(code: string, supportCode: string, checked: boolean) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.rpc('set_report_support', { p_report_code: code, p_support_code: supportCode, p_checked: checked });
  if (error) throw error;
}
