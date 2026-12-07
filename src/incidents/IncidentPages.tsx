import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { AlertTriangle, Check, CheckCircle2, Clock3, FileText, Layers, MapPin, MessageSquareWarning, Plus, ShieldCheck, Siren, Users, X } from 'lucide-react';
import { coordinatesAreValid, emergencyResources, resourcesNearLocation } from '../data/resources';
import { SUGGESTED_LOCATIONS, type AppLocation } from '../location/location';
import { inspectReport } from './analysis';
import { getEvidenceUrl, queueReport, storeEvidence } from './offline';
import { isAwaitingReview, newIncidentId, type IncidentReport, type VerificationStatus } from './types';
import 'leaflet/dist/leaflet.css';

export type Report = IncidentReport & { photo?: string };
export type IncidentPageProps = {
  reports: Report[];
  allReports: Report[];
  location: AppLocation;
  setLocation: (location: AppLocation) => void;
  role: string;
  online: boolean;
  backendConnected: boolean;
  queued: number;
  addReport: (report: Report, evidence?: File) => Promise<void>;
  verify: (id: string, status: VerificationStatus, note?: string, duplicateOf?: string) => void;
  saveReviewNote: (id: string, status: VerificationStatus, note: string) => void;
  supportReport: (id: string, supportId: string, checked: boolean) => void;
  setToast: (message: string) => void;
};

const time = (value: string) => new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const ago = (value: string) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 60 ? minutes + 'm ago' : Math.floor(minutes / 60) + 'h ago';
};
const localDateTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const markerIcon = (kind: string) => L.divIcon({
  className: 'pin-wrap',
  html: '<span class="map-pin ' + kind.toLowerCase().replace(/\s+/g, '-') + '"></span>',
  iconSize: [24, 24], iconAnchor: [12, 12],
});
function StatusBadge({ children }: { children: string }) {
  return <span className={'badge ' + children.toLowerCase().replace(/\s+/g, '-')}>{children}</span>;
}
function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><FileText/><b>{title}</b><p>{detail}</p></div>;
}

export function ReportsPage({ reports, location, backendConnected }: IncidentPageProps) {
  const sorted = reports.slice().sort((a, b) => new Date(b.created).getTime() - new Date(a.created).getTime());
  return <section className="panel">
    <div className="panel-head"><div><h2>Incident reports</h2><p>Showing {location.city}. Source, timestamp, coordinates and verification status stay visible.</p></div><Link className="primary-btn small" to="/report"><Plus size={16}/> New report</Link></div>
    {sorted.length ? <div className="report-cards">{sorted.map(report => <ReportCard key={report.id} report={report}/>)}</div> : <EmptyState title={'No reports for ' + location.city} detail="There are no stored reports for this selected city. Submit one to start its local incident feed."/>}
    <div className="notice"><AlertTriangle size={16}/>{backendConnected?'Connected reports are read from the configured Supabase project. Offline queue entries remain on this device until server confirmation.':'Demo records are stored in this browser only. They are not sent to responders or shared with other devices.'}</div>
  </section>;
}

function ReportCard({ report }: { report: Report }) {
  const stale = Date.now() - new Date(report.updated).getTime() > 6 * 3600000;
  return <article className="report-card">
    <div className="report-top"><div className="category-icon"><Siren size={18}/></div><div className="report-title"><b>{report.title}</b><small>{report.id} · {report.category} · {report.city}, {report.state}</small></div><StatusBadge>{report.status}</StatusBadge></div>
    <p className="report-description">{report.description}</p>
    <div className="report-meta"><span><MapPin/>{report.location} · {report.lat.toFixed(5)}, {report.lng.toFixed(5)}</span><span><Users/>{report.source}</span><span><Clock3/>Submitted {time(report.created)}</span><StatusBadge>{report.severity}</StatusBadge></div>
    <div className="reliability-strip"><span><ShieldCheck size={14}/>{report.status}</span><span><Users size={14}/>{(report.supportingReportIds || []).length} independent supporting reports</span><span><FileText size={14}/>{report.evidenceId || report.photo ? 'Evidence attached' : 'No evidence attached'}</span><span><Clock3 size={14}/>{report.lastVerifiedAt ? 'Last verified ' + time(report.lastVerifiedAt) : 'Not yet verified'}</span><span>{report.syncStatus === 'Queued on device' ? 'Offline queue · on this device' : report.syncStatus === 'Connected backend' ? 'Supabase · server saved' : 'Browser demo · local only'}</span>{stale && <span className="stale-indicator"><AlertTriangle size={13}/>Potentially outdated</span>}</div>
    {report.verificationNotes && <p className="report-note"><b>Reviewer note:</b> {report.verificationNotes}</p>}
    {report.duplicateOf && <p className="report-note"><b>Marked duplicate of:</b> {report.duplicateOf}</p>}
    {(report.evidenceId || report.photo) && <EvidenceView report={report}/>}
  </article>;
}

function EvidenceView({ report }: { report: Report }) {
  const [url, setUrl] = useState(report.photo || '');
  useEffect(() => {
    let active = true;
    if (!report.photo && report.evidenceId) getEvidenceUrl(report.evidenceId).then(value => { if (active && value) setUrl(value); }).catch(() => {});
    return () => { active = false; if (url && url.startsWith('blob:')) URL.revokeObjectURL(url); };
  }, [report.evidenceId, report.photo]);
  if (!url) return <p className="muted">Evidence reference saved; preview is unavailable on this device.</p>;
  return report.evidenceType?.startsWith('video/') ? <video className="report-evidence" src={url} controls aria-label="Submitted video evidence"/> : <img className="report-photo" src={url} alt="User submitted incident evidence"/>;
}

function ReportPin({ point, onPick }: { point: [number, number]; onPick: (point: [number, number]) => void }) {
  const map = useMapEvents({ click(event) { onPick([event.latlng.lat, event.latlng.lng]); } });
  useEffect(() => { map.setView(point, 14); }, [map, point[0], point[1]]);
  return <Marker position={point} icon={markerIcon('Pending Review')}/>;
}

function RecenterMap({ location }: { location: [number, number] }) {
  const map = useMap();
  useEffect(() => { map.setView(location, 12); }, [map, location[0], location[1]]);
  useEffect(() => {
    const center = (event: Event) => map.setView((event as CustomEvent<[number, number]>).detail, 14);
    window.addEventListener('center-map', center);
    return () => window.removeEventListener('center-map', center);
  }, [map]);
  return null;
}

export function ReportPage(p: IncidentPageProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Flood');
  const [severity, setSeverity] = useState('Medium');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<[number, number]>([p.location.latitude, p.location.longitude]);
  const [pinConfirmed, setPinConfirmed] = useState(false);
  const [reportCity, setReportCity] = useState(p.location);
  const [eventTime, setEventTime] = useState(localDateTime);
  const [contact, setContact] = useState('');
  const [evidence, setEvidence] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Report | null>(null);

  useEffect(() => {
    setReportCity(p.location);
    setCoords([p.location.latitude, p.location.longitude]);
    setPinConfirmed(false);
  }, [p.location.city, p.location.state, p.location.latitude, p.location.longitude]);

  const setPoint = (point: [number, number]) => {
    setCoords(point);
    setPinConfirmed(true);
    if (!address) setAddress(point[0].toFixed(5) + ', ' + point[1].toFixed(5));
  };

  const useGps = () => navigator.geolocation?.getCurrentPosition(async position => {
    const point: [number, number] = [position.coords.latitude, position.coords.longitude];
    try {
      const response = await fetch('/api/geocode?lat=' + point[0] + '&lon=' + point[1]);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'City lookup failed');
      setCoords(point);
      setReportCity({ ...reportCity, city: data.result.city, state: data.result.state, source: 'geocoded' });
      setPinConfirmed(true);
      if (!address) setAddress(data.result.city + ', ' + data.result.state + ' · ' + point[0].toFixed(5) + ', ' + point[1].toFixed(5));
    } catch {
      p.setToast('Could not confirm this GPS point as an Indian city. Pin the map and enter its city/state manually.');
    }
  }, () => p.setToast('Location permission was not granted. You can select a map location manually.'), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });

  const chooseEvidence = (file?: File) => {
    if (!file) { setEvidence(null); return; }
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) { p.setToast('Choose a photo or video file.'); return; }
    if (file.size > 5_000_000) { p.setToast('Evidence must be smaller than 5 MB in this browser demo.'); return; }
    setEvidence(file);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!pinConfirmed || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1]) || coords[0] < 6 || coords[0] > 38 || coords[1] < 67 || coords[1] > 98) {
      p.setToast('Set the incident pin on the map or use GPS before submitting.');
      return;
    }
    setBusy(true);
    const now = new Date().toISOString();
    const id = newIncidentId();
    const report: Report = {
      id, title: title.trim(), category, description: description.trim(), severity, location: address.trim(),
      lat: coords[0], lng: coords[1], city: reportCity.city.trim(), state: reportCity.state.trim(), country: 'India',
      status: 'Pending Review', source: p.role + ' reporter', reporterContact: contact.trim() || undefined,
      created: now, submittedAt: now, occurredAt: new Date(eventTime).toISOString(), updated: now, evidenceId: evidence ? id : undefined,
      evidenceName: evidence?.name, evidenceType: evidence?.type, verificationHistory: [], supportingReportIds: [],
      syncStatus: p.online ? p.backendConnected ? 'Connected backend' : 'Local demo' : 'Queued on device',
    };
    try {
      if (evidence && !p.online) await queueReport(report, evidence);
      else {
        if (evidence) await storeEvidence(id, evidence);
        if (!p.online) await queueReport(report);
      }
      await p.addReport(report, evidence || undefined);
      setDone(report);
    } catch {
      p.setToast('Could not save the report or evidence. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (done) return <div className="success-card"><div className="success-check"><CheckCircle2 size={32}/></div><h2>Report saved · {done.id}</h2>
    <p>{done.syncStatus === 'Queued on device' ? 'Saved in the offline queue on this device. It has not reached authorities.' : done.syncStatus === 'Connected backend' ? 'Saved to the configured ResQNet database and awaiting human review.' : 'Saved to this browser demo. It has not been delivered to authorities.'}</p>
    <div className="report-success-meta"><StatusBadge>{done.status}</StatusBadge><span><MapPin size={14}/>{done.city}, {done.state} · {done.lat.toFixed(5)}, {done.lng.toFixed(5)}</span><span><Clock3 size={14}/>{time(done.created)}</span>{done.evidenceName && <span><FileText size={14}/>{done.evidenceName}</span>}</div>
    <div className="notice"><AlertTriangle size={16}/>Offline reports do not guarantee SOS delivery. Contact local emergency services for immediate danger.</div>
    <div className="form-actions"><Link to="/reports" className="secondary-btn">View incident reports</Link><button className="primary-btn" onClick={() => { setDone(null); setTitle(''); setDescription(''); setAddress(''); setContact(''); setEvidence(null); setPinConfirmed(false); setEventTime(localDateTime()); }}>Submit another</button></div>
  </div>;

  return <div className="form-layout incident-report-layout"><form className="panel form-panel" onSubmit={submit}>
    <div className="panel-head"><div><h2>Submit an emergency report</h2><p>Reporting in {reportCity.city}, {reportCity.state}. New reports start as Pending Review.</p></div><span className="required-note">* Required</span></div>
    <div className="report-demo-mode"><AlertTriangle size={15}/>{!p.online ? 'Offline mode · reports are queued on this device only.' : p.backendConnected ? 'Connected mode · reports are saved to the configured ResQNet database.' : 'Browser demo mode · this report stays on this device.'}{!p.backendConnected||!p.online?' They are not sent to responders.':''}</div>
    <label>Incident title *<input required minLength={5} maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Flooding across the south entrance"/></label>
    <div className="form-row"><label>Emergency category *<select required value={category} onChange={e => setCategory(e.target.value)}>{['Flood','Fire','Road Accident','Medical Emergency','Blocked Road','Infrastructure Damage','Missing Person','Other'].map(value => <option key={value}>{value}</option>)}</select></label><label>Severity *<select required value={severity} onChange={e => setSeverity(e.target.value)}>{['Low','Medium','High','Critical'].map(value => <option key={value}>{value}</option>)}</select></label></div>
    <label>Detailed description *<textarea required minLength={12} maxLength={1200} rows={4} value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe what you observed, when it began, and what people should know."/><small>Use direct observations. Avoid sharing private details about other people.</small></label>
    <div className="form-row"><label>City *<input required minLength={2} maxLength={80} value={reportCity.city} onChange={e => setReportCity({ ...reportCity, city: e.target.value })}/></label><label>State *<input required minLength={2} maxLength={80} value={reportCity.state} onChange={e => setReportCity({ ...reportCity, state: e.target.value })}/></label></div>
    <label>Exact incident location *<input required minLength={4} maxLength={180} value={address} onChange={e => setAddress(e.target.value)} placeholder="Street, neighborhood, building, or landmark"/></label>
    <div className="report-location-toolbar"><div><b>Pin the incident location *</b><small>{pinConfirmed ? 'Selected point' : 'The city center is only a starting view. Move the pin to the incident.'}</small></div><button type="button" className="secondary-btn small" onClick={useGps}><MapPin size={14}/> Use my location</button></div>
    <div className="report-map-picker"><MapContainer key={reportCity.city + '-report'} center={coords} zoom={13} scrollWheelZoom className="report-picker-map"><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><ReportPin point={coords} onPick={setPoint}/></MapContainer></div>
    <div className="form-row coord-fields"><label>Latitude *<input required type="number" step="any" min="6" max="38" value={coords[0]} onChange={e => { setCoords([Number(e.target.value), coords[1]]); setPinConfirmed(true); }}/></label><label>Longitude *<input required type="number" step="any" min="67" max="98" value={coords[1]} onChange={e => { setCoords([coords[0], Number(e.target.value)]); setPinConfirmed(true); }}/></label></div>
    <label>Date and time observed *<input required type="datetime-local" value={eventTime} onChange={e => setEventTime(e.target.value)}/></label>
    <label>Photo or video evidence <span className="optional">Optional · max 5 MB</span><input type="file" accept="image/*,video/*" onChange={e => chooseEvidence(e.target.files?.[0])}/><small>{evidence ? evidence.name : 'Evidence stays in this browser demo.'}</small></label>
    <label>Contact information <span className="optional">Optional</span><input type="tel" maxLength={40} value={contact} onChange={e => setContact(e.target.value)} placeholder="Phone or other safe contact method"/><small>Stored locally in demo mode.</small></label>
    <div className="notice"><ShieldCheck size={16}/>Every submission starts as <b>Pending Review</b>. A human Authority reviewer must make all verification decisions.</div>
    <button className="primary-btn submit-btn" disabled={busy || !pinConfirmed}>{busy ? 'Saving…' : <><Plus size={17}/> Submit report</>}</button>
  </form><aside className="side-info"><div className="panel"><div className="info-icon"><ShieldCheck/></div><h3>Report details support review</h3><p>Each report preserves its source, observed and submission times, coordinates, evidence reference, and reviewer history.</p><ul><li>Use a precise map pin or GPS</li><li>Include landmarks and observations</li><li>Reports remain unverified until review</li><li>Offline reports remain on this device</li></ul></div><div className="sos-note"><Siren/><div><b>Need immediate help?</b><p>Contact local emergency services. This demo cannot dispatch help.</p></div></div></aside></div>;
}

export function VerifyPage(p: IncidentPageProps) {
  const pending = p.reports.filter(report => isAwaitingReview(report.status));
  const reviewed = p.reports.filter(report => !isAwaitingReview(report.status)).sort((a,b) => new Date(b.updated).getTime() - new Date(a.updated).getTime()).slice(0,8);
  return <div className="verify-layout"><section className="panel">
    <div className="panel-head"><div><h2>Human verification center</h2><p>Review incident details, coordinates, evidence and potential duplicates. Only a human can change status.</p></div><span className="queue-count">{pending.length} awaiting review</span></div>
    {p.role !== 'Authority' && <div className="notice"><ShieldCheck size={15}/>{p.backendConnected?'Read-only for your account. An administrator role is required for review actions.':'Read-only for this role. Choose Authority in the demo role selector for reviewer controls.'}</div>}
    {pending.length ? pending.map(report => <ReviewCard key={report.id} report={report} reports={p.reports} role={p.role} onVerify={p.verify} onSaveNote={p.saveReviewNote} onSupport={p.supportReport}/>) : <EmptyState title="Review queue is clear" detail="New reports will appear here as Pending Review."/>}
  </section><aside className="panel guidance"><div className="info-icon"><MessageSquareWarning/></div><h3>Review guidance</h3><p>Verification is a human decision. Rule-based signals prioritize attention; they are not probabilities or confirmations.</p>
    <div className="verification-queue-summary"><b>{pending.filter(report => report.severity === 'Critical').length}</b><span>Critical reports awaiting review</span><b>{pending.filter(report => report.evidenceId || report.photo).length}</b><span>Pending reports with evidence</span></div>
    <h3>Recent review history</h3>{reviewed.length ? reviewed.map(report => <div className="verification-history-row" key={report.id}><b>{report.id} · {report.status}</b><small>{report.assignedReviewer || 'Reviewer unavailable'} · {time(report.lastVerifiedAt || report.updated)}</small>{report.verificationNotes && <p>{report.verificationNotes}</p>}</div>) : <p className="muted">No reviewed incidents in this city yet.</p>}
    <div className="notice"><AlertTriangle size={15}/>{p.backendConnected?'Review actions are checked by the Supabase database policy and administrator-only review function.':'Demo role switching is not secure authorization. A configured backend must enforce reviewer permissions server-side.'}</div>
  </aside></div>;
}

function ReviewCard({ report, reports, role, onVerify, onSaveNote, onSupport }: {
  report: Report; reports: Report[]; role: string;
  onVerify: IncidentPageProps['verify']; onSaveNote: IncidentPageProps['saveReviewNote']; onSupport: IncidentPageProps['supportReport'];
}) {
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState(report.verificationNotes || '');
  const [duplicateOf, setDuplicateOf] = useState('');
  const authorized = role === 'Authority';
  const signals = inspectReport(report, reports.filter(other => other.id !== report.id));
  const history = report.verificationHistory || [];
  return <article className="review-card">
    <div className="review-top"><div className="severity-mark"><span className={'severity-dot ' + report.severity.toLowerCase()}/></div><div className="report-title"><b>{report.title}</b><small>{report.id} · {report.category} · submitted {ago(report.created)}</small></div><StatusBadge>{report.severity}</StatusBadge></div>
    <p>{report.description}</p><div className="review-meta"><span><MapPin/>{report.location} · {report.city}, {report.state}</span><span><Users/>{report.source}</span><span><Clock3/>{ago(report.updated)}</span></div>
    <div className="reliability-strip"><span><ShieldCheck size={14}/>{report.status}</span><span><Users size={14}/>{(report.supportingReportIds || []).length} independent supports</span><span><FileText size={14}/>{report.evidenceId || report.photo ? 'Evidence attached' : 'No evidence'}</span><span><Clock3 size={14}/>{report.lastVerifiedAt ? time(report.lastVerifiedAt) : 'Not verified'}</span></div>
    <button className="expand-btn" onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide incident details' : 'Open incident details'} <span aria-hidden="true">⌄</span></button>
    {expanded && <div className="verification-details">
      <div className="verification-coordinate"><b>Incident coordinates</b><span>{report.lat.toFixed(6)}, {report.lng.toFixed(6)}</span><a href={'https://www.openstreetmap.org/?mlat=' + report.lat + '&mlon=' + report.lng + '#map=16/' + report.lat + '/' + report.lng} target="_blank" rel="noreferrer">Open coordinates in OpenStreetMap ↗</a></div>
      <div className="verification-coordinate"><b>Source and timing</b><span>{report.source} · observed {time(report.occurredAt || report.created)}</span><span>Submitted {time(report.submittedAt || report.created)} · updated {time(report.updated)}</span><span>Contact: {report.reporterContact || 'Not provided'}</span></div>
      {(report.evidenceId || report.photo) && <EvidenceView report={report}/>}
      <div className="verification-signals"><b>Rule-based review signals</b>{signals.flags.length ? signals.flags.map(flag => <span key={flag}><AlertTriangle size={14}/>{flag}</span>) : <span><CheckCircle2 size={14}/>No automatic flags found. This does not verify the report.</span>}<span>Completeness indicator {signals.completeness}/100 · not a calibrated confidence score</span>{signals.similar.map(other => <span key={other.id}>Potential duplicate: {other.id} · {other.title}</span>)}</div>
      {signals.similar.length > 0 && <div className="supporting-reports"><b>Potentially supporting reports · reviewer assessed</b>{signals.similar.map(other => <label key={other.id}><input type="checkbox" checked={(report.supportingReportIds || []).includes(other.id)} disabled={!authorized} onChange={event => onSupport(report.id, other.id, event.target.checked)}/>{other.id} · {other.source} · {other.location}</label>)}</div>}
      <div className="verification-history"><b>Verification history</b>{history.length ? history.slice().reverse().map((event, index) => <p key={index}><StatusBadge>{event.status}</StatusBadge> {event.reviewer} · {time(event.reviewedAt)}{event.note && <small>{event.note}</small>}</p>) : <p>No human review action recorded yet.</p>}</div>
    </div>}
    <label className="review-note-field">Reviewer notes<textarea value={note} onChange={event => setNote(event.target.value)} disabled={!authorized} rows={2} placeholder="Record the sources and checks used for your decision."/></label>
    {authorized && <div className="review-actions"><button className="secondary-btn" onClick={() => onVerify(report.id, 'Under Verification', note)}>Assign to me · review</button><button className="reject-btn" onClick={() => onVerify(report.id, 'Rejected', note)}><X size={15}/> Reject</button><button className="secondary-btn" onClick={() => onSaveNote(report.id, report.status, note)}>Save note</button><select aria-label="Duplicate of report" value={duplicateOf} onChange={event => setDuplicateOf(event.target.value)}><option value="">Select matching report</option>{signals.similar.map(other => <option key={other.id} value={other.id}>{other.id} · {other.title}</option>)}</select><button className="reject-btn" disabled={!duplicateOf} onClick={() => onVerify(report.id, 'Duplicate', note, duplicateOf)}><Layers size={15}/> Duplicate</button><button className="verify-btn" onClick={() => onVerify(report.id, 'Verified', note)}><Check size={15}/> Verify report</button></div>}
    <small className="human-only"><ShieldCheck size={13}/>{report.assignedReviewer ? 'Assigned reviewer: ' + report.assignedReviewer : 'Pending reviewer assignment'} · human action required</small>
  </article>;
}

export function MapPage(p: IncidentPageProps) {
  const [category, setCategory] = useState('All');
  const [severity, setSeverity] = useState('All');
  const [status, setStatus] = useState('All');
  const [view, setView] = useState('Map');
  const [query, setQuery] = useState('');
  const cities = [p.location, ...SUGGESTED_LOCATIONS].filter((item, index, list) => list.findIndex(other => other.city === item.city && other.state === item.state) === index);
  const filtered = p.reports.filter(report => (category === 'All' || report.category === category) && (severity === 'All' || report.severity === severity) && (status === 'All' || report.status === status) && (report.title + ' ' + report.location).toLowerCase().includes(query.toLowerCase()));
  const cityResources = resourcesNearLocation(emergencyResources, p.location);
  const center: [number, number] = [p.location.latitude, p.location.longitude];
  return <><div className="map-toolbar incident-map-filters"><div className="map-search"><MapPin size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search incidents or areas"/></div>
    <select aria-label="Filter category" value={category} onChange={event => setCategory(event.target.value)}><option>All</option>{['Flood','Fire','Road Accident','Medical Emergency','Blocked Road','Infrastructure Damage','Missing Person','Other'].map(value => <option key={value}>{value}</option>)}</select>
    <select aria-label="Filter severity" value={severity} onChange={event => setSeverity(event.target.value)}><option>All</option>{['Critical','High','Medium','Low'].map(value => <option key={value}>{value}</option>)}</select>
    <select aria-label="Filter verification status" value={status} onChange={event => setStatus(event.target.value)}><option>All</option>{['Pending Review','Under Verification','Verified','Rejected','Duplicate'].map(value => <option key={value}>{value}</option>)}</select>
    <select aria-label="Filter city" value={p.location.city} onChange={event => { const selected = cities.find(item => item.city === event.target.value); if (selected) p.setLocation(selected); }}>{cities.map(item => <option key={item.city + '-' + item.state} value={item.city}>{item.city}, {item.state}</option>)}</select>
    <div className="segmented"><button className={view === 'Map' ? 'active' : ''} onClick={() => setView('Map')}><MapPin size={14}/> Map</button><button className={view === 'List' ? 'active' : ''} onClick={() => setView('List')}><FileText size={14}/> List</button></div><button className="secondary-btn" onClick={() => window.dispatchEvent(new CustomEvent('center-map', { detail: center }))}><MapPin size={15}/> {p.location.city} center</button>
  </div><div className="map-legend"><span><i className="legend-dot amber"/>Pending review</span><span><i className="legend-dot orange"/>Under verification</span><span><i className="legend-dot green"/>Verified</span><span><i className="legend-dot red"/>Rejected</span><span><i className="legend-dot dark"/>Duplicate</span><span><i className="legend-dot blue"/>Hospitals {cityResources.filter(item => item.category === 'Hospital').length}</span><span><i className="legend-dot shelter"/>Shelters {cityResources.filter(item => item.category === 'Shelter').length}</span><span className="legend-demo">{p.location.city} · {p.backendConnected?"incident data connected":"demo resources and incidents"}</span></div>
    {view === 'Map' ? <div className="map-layout"><MapContainer key={p.location.city} center={center} zoom={12} scrollWheelZoom className="leaflet-map"><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><RecenterMap location={center}/>
      {cityResources.filter(coordinatesAreValid).map(resource => <Marker key={'resource-' + resource.id} position={[resource.latitude, resource.longitude]} icon={markerIcon(resource.category)}><Popup><div className="popup"><b>{resource.name}</b><span>{resource.address}</span><span>{resource.category} · {resource.verificationStatus}</span></div></Popup></Marker>)}
      {filtered.map(report => <Marker key={report.id} position={[report.lat, report.lng]} icon={markerIcon(report.status)}><Popup><div className="popup"><b>{report.title}</b><span>{report.source} · submitted {time(report.created)}</span><span>{report.location} · {report.city}, {report.state}</span><span>{report.category} · {report.severity} · {report.status}</span><span>{report.evidenceId || report.photo ? 'Evidence attached' : 'No evidence'} · {(report.supportingReportIds || []).length} supporting report(s)</span></div></Popup></Marker>)}
    </MapContainer><aside className="map-side panel"><div className="panel-head"><div><h3>Visible reports · {p.location.city}</h3><p>{filtered.length} match the current filters</p></div></div>{filtered.length ? filtered.map(report => <button onClick={() => window.dispatchEvent(new CustomEvent('center-map', { detail: [report.lat, report.lng] }))} className="map-result" key={report.id}><span className={'severity-dot ' + report.status.toLowerCase().replace(/\s+/g, '-')}/><div><b>{report.title}</b><small><MapPin size={12}/>{report.location} · {ago(report.updated)}</small><StatusBadge>{report.status}</StatusBadge></div></button>) : <p className="muted">No reports match these filters for {p.location.city}.</p>}<div className="map-safety"><AlertTriangle size={15}/>Unverified reports are community submissions, not confirmed emergency facts.</div></aside></div> : <div className="panel report-cards">{filtered.length ? filtered.map(report => <ReportCard key={report.id} report={report}/>) : <EmptyState title={'No reports for ' + p.location.city} detail="No incident records match the selected category, severity, and verification filters."/>}</div>}
  </>;
}
