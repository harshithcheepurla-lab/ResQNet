import { useState } from 'react';
import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { formatLocation, SUGGESTED_LOCATIONS, type AppLocation } from './location';

type GeoResult={city:string;state:string;country:string;latitude:number;longitude:number;label:string};
export default function LocationSelector({location,onSelect}:{location:AppLocation;onSelect:(location:AppLocation)=>void}){
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[results,setResults]=useState<GeoResult[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function search(e?:React.FormEvent){e?.preventDefault();const q=query.trim();if(q.length<2){setError('Enter a city name to search.');return}setBusy(true);setError('');setResults([]);try{const response=await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);const data=await response.json();if(!response.ok)throw new Error(data.error||'City search is temporarily unavailable.');setResults(data.results||[]);if(!data.results?.length)setError('No Indian city matched that search. Try adding the state name.')}catch(err){setError(err instanceof Error?err.message:'City search failed. Try again.')}finally{setBusy(false)}}
  async function currentLocation(){setError('');if(!navigator.geolocation){setError('Location permission is not available in this browser.');return}navigator.geolocation.getCurrentPosition(async pos=>{setBusy(true);try{const response=await fetch(`/api/geocode?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`);const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not identify an Indian city at this location.');setResults([data.result]);setQuery('');}catch(err){setError(err instanceof Error?err.message:'Could not resolve this location.')}finally{setBusy(false)}},()=>setError('Location permission was not granted. You can search for a city instead.'),{enableHighAccuracy:false,timeout:10000,maximumAge:300000})}
  const choose=(item:AppLocation)=>{onSelect(item);setOpen(false);setQuery('');setResults([]);setError('')};
  return <div className="location-selector">
    <button className={`location-trigger ${open?'expanded':''}`} onClick={()=>setOpen(!open)} aria-expanded={open} aria-label={`Selected location: ${formatLocation(location)}`}><MapPin size={16}/><span><small>LOCATION</small><b>{location.city}, {location.state}</b></span><span className="location-caret">⌄</span></button>
    {open&&<><button className="location-dismiss" aria-label="Close location selector" onClick={()=>setOpen(false)}></button><section className="location-popover"><div className="location-popover-head"><div><h2>Select a city</h2><p>ResQNet shows records for the selected location.</p></div><button className="location-close" onClick={()=>setOpen(false)} aria-label="Close"><X size={16}/></button></div>
      <form className="location-search" onSubmit={search}><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search a city in India" aria-label="Search city in India"/><button disabled={busy}>{busy?'Searching':'Search'}</button></form>
      <button className="location-current" onClick={currentLocation} disabled={busy}><LocateFixed size={15}/> Use my current location <span>Requires permission</span></button><button className="location-reset" onClick={()=>choose(SUGGESTED_LOCATIONS[0])}>Clear selection · reset to Vijayawada</button>
      {error&&<p className="location-error" role="status">{error}</p>}
      {results.length>0&&<div className="location-results"><small>SEARCH RESULTS</small>{results.map((r,i)=><button key={`${r.city}-${r.latitude}-${i}`} onClick={()=>choose({...r,source:'geocoded'})}><MapPin size={14}/><span><b>{r.city}</b><small>{r.state}, {r.country}</small></span></button>)}</div>}
      <div className="suggested-cities"><small>SUGGESTED CITIES</small>{SUGGESTED_LOCATIONS.map(item=><button key={item.city} className={item.city===location.city?'selected':''} onClick={()=>choose(item)}><span>{item.city}</span><small>{item.state}</small></button>)}</div>
      <p className="location-attribution">City search uses OpenStreetMap Nominatim. Results are cached and limited to India.</p>
    </section></>}
  </div>;
}
