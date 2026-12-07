export type AppLocation = {
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  source: 'suggested' | 'geocoded' | 'device';
};

export const LOCATION_STORAGE_KEY = 'rq-location-v1';
export const DEFAULT_LOCATION: AppLocation = {
  city: 'Vijayawada', state: 'Andhra Pradesh', country: 'India',
  latitude: 16.5062, longitude: 80.648, source: 'suggested',
};

export const SUGGESTED_LOCATIONS: AppLocation[] = [
  DEFAULT_LOCATION,
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', country: 'India', latitude: 17.6868, longitude: 83.2185, source: 'suggested' },
  { city: 'Guntur', state: 'Andhra Pradesh', country: 'India', latitude: 16.3067, longitude: 80.4365, source: 'suggested' },
  { city: 'Hyderabad', state: 'Telangana', country: 'India', latitude: 17.385, longitude: 78.4867, source: 'suggested' },
  { city: 'Chennai', state: 'Tamil Nadu', country: 'India', latitude: 13.0827, longitude: 80.2707, source: 'suggested' },
  { city: 'Bengaluru', state: 'Karnataka', country: 'India', latitude: 12.9716, longitude: 77.5946, source: 'suggested' },
  { city: 'Mumbai', state: 'Maharashtra', country: 'India', latitude: 19.076, longitude: 72.8777, source: 'suggested' },
  { city: 'Delhi', state: 'Delhi', country: 'India', latitude: 28.6139, longitude: 77.209, source: 'suggested' },
];

export const formatLocation = (location: AppLocation) => `${location.city}, ${location.state}, ${location.country}`;

export function readSavedLocation(): AppLocation {
  try {
    const value = JSON.parse(localStorage.getItem(LOCATION_STORAGE_KEY) || 'null') as Partial<AppLocation> | null;
    if (value && typeof value.city === 'string' && typeof value.state === 'string' && value.country === 'India' &&
      Number.isFinite(value.latitude) && Number.isFinite(value.longitude) &&
      Math.abs(value.latitude!) <= 90 && Math.abs(value.longitude!) <= 180) {
      return { city: value.city, state: value.state, country: 'India', latitude: value.latitude!, longitude: value.longitude!, source: value.source === 'device' || value.source === 'geocoded' ? value.source : 'suggested' };
    }
  } catch { /* Invalid or unavailable browser storage falls back to Vijayawada. */ }
  return DEFAULT_LOCATION;
}

export function distanceKm(aLat:number,aLon:number,bLat:number,bLon:number):number {
  const rad=(v:number)=>v*Math.PI/180;
  const dLat=rad(bLat-aLat), dLon=rad(bLon-aLon);
  const a=Math.sin(dLat/2)**2+Math.cos(rad(aLat))*Math.cos(rad(bLat))*Math.sin(dLon/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

export function isInSelectedCity(record:{city?:string;state?:string;country?:string;latitude?:number;longitude?:number;lat?:number;lng?:number}, selected:AppLocation, radiusKm=25):boolean {
  if (record.city) return record.city.toLocaleLowerCase() === selected.city.toLocaleLowerCase() && (!record.state || record.state.toLocaleLowerCase() === selected.state.toLocaleLowerCase()) && (!record.country || record.country.toLocaleLowerCase() === selected.country.toLocaleLowerCase());
  const lat=record.latitude ?? record.lat, lon=record.longitude ?? record.lng;
  return Number.isFinite(lat) && Number.isFinite(lon) && distanceKm(selected.latitude,selected.longitude,lat!,lon!)<=radiusKm;
}
