export type ResourceCategory = 'Hospital' | 'Shelter';
export type VerificationStatus = 'Verified location' | 'Demo data';
export type EmergencyResource = {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  category: ResourceCategory;
  services: string[];
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  source: string;
  demo: boolean;
};

// Real facility coordinates are taken from the linked official / published location sources.
// Shelter entries are deliberately fictional demo points and are never presented as real facilities.
export const emergencyResources: EmergencyResource[] = [
  {
    id: 'ggh-vijayawada', name: 'Government General Hospital',
    address: 'Hanumanpet, Vijayawada, Andhra Pradesh 520003', city: 'Vijayawada', state: 'Andhra Pradesh', country: 'India',
    latitude: 16.5130963, longitude: 80.6187886, category: 'Hospital',
    services: ['Hospital directory entry'], verificationStatus: 'Verified location', lastVerifiedAt: '2026-12-03T00:00:00Z',
    source: 'OpenGovernmentData location listing; address cross-checked with AP DME Citizen Charter', demo: false,
  },
  {
    id: 'aiims-mangalagiri', name: 'All India Institute of Medical Sciences, Mangalagiri',
    address: 'AIIMS MG Campus, Mangalagiri, Andhra Pradesh 522503', city: 'Mangalagiri', state: 'Andhra Pradesh', country: 'India',
    latitude: 16.444336, longitude: 80.580481, category: 'Hospital',
    services: ['Hospital directory entry'], verificationStatus: 'Verified location', lastVerifiedAt: '2026-12-03T00:00:00Z',
    source: 'AIIMS Mangalagiri official facility report (published GPS: 16°26′39.61″N, 80°34′49.73″E)', demo: false,
  },
  {
    id: 'demo-shelter-1', name: 'DEMO DATA — Relief Coordination Point A',
    address: 'Simulated location near Bhavanipuram, Vijayawada', city: 'Vijayawada', state: 'Andhra Pradesh', country: 'India',
    latitude: 16.535, longitude: 80.605, category: 'Shelter', services: ['Demonstration shelter point'],
    verificationStatus: 'Demo data', lastVerifiedAt: null, source: 'Fictional ResQNet scenario record', demo: true,
  },
  {
    id: 'demo-shelter-2', name: 'DEMO DATA — Community Support Point B',
    address: 'Simulated location near Moghalrajpuram, Vijayawada', city: 'Vijayawada', state: 'Andhra Pradesh', country: 'India',
    latitude: 16.51, longitude: 80.62, category: 'Shelter', services: ['Demonstration relief point'],
    verificationStatus: 'Demo data', lastVerifiedAt: null, source: 'Fictional ResQNet scenario record', demo: true,
  },
  {
    id: 'demo-shelter-3', name: 'DEMO DATA — Safe Gathering Point C',
    address: 'Simulated location near Gunadala, Vijayawada', city: 'Vijayawada', state: 'Andhra Pradesh', country: 'India',
    latitude: 16.53, longitude: 80.65, category: 'Shelter', services: ['Demonstration safe-zone point'],
    verificationStatus: 'Demo data', lastVerifiedAt: null, source: 'Fictional ResQNet scenario record', demo: true,
  },
];

export const coordinatesAreValid = (resource: EmergencyResource) =>
  Number.isFinite(resource.latitude) && Number.isFinite(resource.longitude) &&
  resource.latitude >= 6 && resource.latitude <= 38 && resource.longitude >= 67 && resource.longitude <= 98 && resource.country === 'India';

export const resourcesNearLocation = (resources:EmergencyResource[],location:AppLocation,radiusKm=25) =>
  resources.filter(resource=>coordinatesAreValid(resource)&&distanceKm(location.latitude,location.longitude,resource.latitude,resource.longitude)<=radiusKm);

export const openStreetMapUrl = (resource: EmergencyResource) => {
  const lat = resource.latitude;
  const lon = resource.longitude;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
};

export const directionsUrl = (resource: EmergencyResource) =>
  `https://www.openstreetmap.org/directions?to=${resource.latitude}%2C${resource.longitude}`;
import { distanceKm, type AppLocation } from '../location/location';

