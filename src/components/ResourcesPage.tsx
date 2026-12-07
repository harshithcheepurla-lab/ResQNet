import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { AlertTriangle, ArrowUpRight, Building2, CheckCircle2, Clock3, Compass, Home, MapPin, Search, ShieldCheck } from 'lucide-react';
import { coordinatesAreValid, directionsUrl, emergencyResources, openStreetMapUrl, resourcesNearLocation, type EmergencyResource } from '../data/resources';
import { formatLocation, type AppLocation } from '../location/location';
import 'leaflet/dist/leaflet.css';

const marker = (category: EmergencyResource['category']) => L.divIcon({
  className: 'resource-marker-shell',
  html: `<span class="resource-marker ${category === 'Hospital' ? 'hospital' : 'shelter'}"><span></span></span>`,
  iconSize: [30, 36], iconAnchor: [15, 34], popupAnchor: [0, -31],
});

function FocusMap({ resource }: { resource: EmergencyResource | null }) {
  const map = useMap();
  useEffect(() => {
    if (resource && coordinatesAreValid(resource)) map.flyTo([resource.latitude, resource.longitude], 16, { duration: 0.65 });
  }, [map, resource]);
  return null;
}

export default function ResourcesPage({location}:{location:AppLocation}) {
  const [category, setCategory] = useState<'All' | 'Hospital' | 'Shelter'>('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<EmergencyResource | null>(null);
  const [cityFocus, setCityFocus] = useState(0);
  const cityResources=useMemo(()=>resourcesNearLocation(emergencyResources,location),[location]);
  const resources = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const normalized = q.replace(/\bemergency\s+shelters?\b/g, 'shelter').replace(/\bhospitals?\b/g, 'hospital').replace(/\bin\b/g, ' ').replace(/\bemergency\b/g, ' ');
    const terms = normalized.split(/[\s,]+/).filter(Boolean);
    return cityResources.filter(item => {
      const categoryMatch = category === 'All' || item.category === category;
      const fields = [item.name, item.category, item.address, item.city, item.state, item.country, ...item.services].join(' ').toLocaleLowerCase();
      return categoryMatch && terms.every(term => fields.includes(term));
    });
  }, [category, query, cityResources]);

  useEffect(() => { setSelected(null); setQuery(''); }, [location.city]);

  const focus = (item: EmergencyResource) => { setSelected(item); setCityFocus(n => n + 1); };
  const returnToCity = () => { setSelected(null); setCityFocus(n => n + 1); };

  return <div className="resource-page">
    <div className="resource-page-head">
      <div><h2>Hospitals &amp; shelters</h2><p>Showing saved directory entries near {location.city}. Facility availability is not monitored.</p></div>
      <span className="city-context"><MapPin size={15}/> {location.state}, {location.country}</span>
    </div>
    <div className="resource-tools">
      <label className="resource-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, city, state, or service" aria-label="Search emergency resources"/><kbd>⌘ K</kbd></label>
      <div className="resource-filter" role="group" aria-label="Resource category">
        {(['All', 'Hospital', 'Shelter'] as const).map(value => <button key={value} className={category === value ? 'active' : ''} onClick={() => setCategory(value)}>{value === 'Hospital' ? <Building2 size={15}/> : value === 'Shelter' ? <Home size={15}/> : <Compass size={15}/>} {value === 'All' ? 'All resources' : `${value}s`}</button>)}
      </div>
      <button className="secondary-btn city-return" onClick={returnToCity}><Compass size={15}/> {location.city} center</button>
    </div>
    <div className="resource-count-row"><span><b>{resources.length}</b> resources shown</span><span className="source-note"><ShieldCheck size={14}/> Real locations are source-attributed; demo locations are labeled</span></div>
    <div className="resource-workspace">
      <section className="resource-map-panel" aria-label="Interactive resource map">
        <MapContainer key={`${location.city}-${cityFocus}`} center={selected ? [selected.latitude, selected.longitude] : [location.latitude,location.longitude]} zoom={selected ? 16 : 12} scrollWheelZoom className="resource-leaflet-map">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
          <FocusMap resource={selected}/>
          {resources.filter(coordinatesAreValid).map(item => <Marker key={item.id} position={[item.latitude,item.longitude]} icon={marker(item.category)} eventHandlers={{click:()=>setSelected(item)}}>
            <Popup><div className="resource-popup"><b>{item.name}</b><span>{item.address}</span><small>{item.category} · {item.verificationStatus}</small></div></Popup>
          </Marker>)}
        </MapContainer>
        <div className="resource-map-caption"><span><i className="resource-legend hospital"/> Hospitals</span><span><i className="resource-legend shelter"/> Shelters</span><span className="map-caption-city">Map centered on {location.city} · zoom 12</span></div>
      </section>
      <section className="resource-results" aria-label="Emergency resources">
        {resources.length === 0 ? <div className="resource-empty"><Search/><b>No directory entries near {location.city}</b><span>There are no currently stored resources for this location. No other city’s entries are shown.</span></div> : resources.map(item => {
          const canNavigate = coordinatesAreValid(item) && item.verificationStatus === 'Verified location';
          const active = selected?.id === item.id;
          return <article key={item.id} className={`resource-directory-card ${active ? 'focused' : ''}`} onClick={() => focus(item)}>
            <div className={`resource-kind ${item.category === 'Hospital' ? 'hospital' : 'shelter'}`}>{item.category === 'Hospital' ? <Building2 size={19}/> : <Home size={19}/>}</div>
            <div className="resource-card-main">
              <div className="resource-title-line"><h3>{item.name}</h3><span className={`resource-status ${item.demo ? 'demo' : 'verified'}`}>{item.demo ? <AlertTriangle size={12}/> : <CheckCircle2 size={12}/>} {item.verificationStatus}</span></div>
              <p className="resource-address"><MapPin size={14}/>{item.address}, {item.country}</p>
              <div className="resource-service-tags">{item.services.map(service => <span key={service}>{service}</span>)}</div>
              <div className="resource-detail-row"><span>{item.city}, {item.state}, {item.country}</span><span><Clock3 size={12}/> {item.lastVerifiedAt ? `Location checked ${new Date(item.lastVerifiedAt).toLocaleDateString()}` : 'No verification timestamp'}</span></div>
              <div className="resource-card-actions">
                <button className="primary-btn small" onClick={e => { e.stopPropagation(); focus(item); }}><MapPin size={14}/> View on ResQNet map</button>
                {canNavigate ? <><a className="secondary-btn small" onClick={e=>e.stopPropagation()} href={openStreetMapUrl(item)} target="_blank" rel="noreferrer">Open map <ArrowUpRight size={13}/></a><a className="directions-link" onClick={e=>e.stopPropagation()} href={directionsUrl(item)} target="_blank" rel="noreferrer">Directions</a></> : <span className="disabled-map-explain" title="This simulated or unverified location cannot be sent to an external map.">External map disabled: location unverified</span>}
              </div>
              <small className="resource-source">Location source: {item.source}</small>
            </div>
          </article>;
        })}
      </section>
    </div>
    <div className="resource-safety-note"><AlertTriangle size={16}/><span>Directory entries do not confirm a facility is open, reachable, accepting patients, or has available beds. Check directly before travel. Demo shelter coordinates are simulated and are not real service locations.</span></div>
  </div>;
}

