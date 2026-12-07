type NominatimAddress=Record<string,string|undefined>;
type NominatimRow={lat:string;lon:string;name?:string;display_name?:string;address?:NominatimAddress;type?:string;class?:string};
export type GeocodedCity={city:string;state:string;country:'India';latitude:number;longitude:number;label:string};
const cache=new Map<string,{expires:number;value:GeocodedCity[]}>();
let previousRequest=0;
let requestQueue:Promise<unknown>=Promise.resolve();
const TTL=24*60*60*1000;
const serverEnv=(globalThis as typeof globalThis & {process?:{env?:Record<string,string|undefined>}}).process?.env||{};
const clean=(s:string)=>s.trim().replace(/\s+/g,' ').slice(0,120);
function cityFrom(address:NominatimAddress,name?:string){return address.city||address.town||address.village||address.municipality||address.hamlet||name||''}
function normalize(row:NominatimRow):GeocodedCity|null{
  const address=row.address||{};
  if((address.country_code||'').toLowerCase()!=='in'||!/^india$/i.test(address.country||''))return null;
  const city=cityFrom(address,row.name).trim();
  const state=(address.state||address.region||'').trim();
  const latitude=Number(row.lat),longitude=Number(row.lon);
  if(!city||!state||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<6||latitude>38||longitude<67||longitude>98)return null;
  return {city,state,country:'India',latitude,longitude,label:`${city}, ${state}, India`};
}
async function requestNominatim(key:string,url:string):Promise<GeocodedCity[]>{
  const cached=cache.get(key);if(cached&&cached.expires>Date.now())return cached.value;
  const task=requestQueue.then(async()=>{
    const again=cache.get(key);if(again&&again.expires>Date.now())return again.value;
    const delay=Math.max(0,1100-(Date.now()-previousRequest));if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    previousRequest=Date.now();
    const contact=serverEnv.RESQNET_GEOCODER_CONTACT;
    const base=(serverEnv.RESQNET_NOMINATIM_URL||'https://nominatim.openstreetmap.org').replace(/\/$/,'');
    const endpoint=url.replace('https://nominatim.openstreetmap.org',base);
    const response=await fetch(endpoint,{headers:{'User-Agent':`ResQNet/1.0 (India city search; contact: ${contact||'configure RESQNET_GEOCODER_CONTACT'})`,'Accept':'application/json'},signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw new Error(`Location search provider returned ${response.status}.`);
    const json=await response.json();
    const normalized=(Array.isArray(json)?json:[json]).map((r:NominatimRow)=>normalize(r)).filter((r:GeocodedCity|null):r is GeocodedCity=>r!==null);
    cache.set(key,{expires:Date.now()+TTL,value:normalized});return normalized;
  });
  requestQueue=task.catch(()=>undefined);
  return task;
}
export async function searchIndianCities(query:string){
  const q=clean(query);if(q.length<2)throw new Error('Search for a city using at least two characters.');
  const key=`q:${q.toLocaleLowerCase()}`;const url=new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q',/\bindia\b/i.test(q)?q:`${q}, India`);url.searchParams.set('countrycodes','in');url.searchParams.set('addressdetails','1');url.searchParams.set('format','jsonv2');url.searchParams.set('limit','5');url.searchParams.set('featureType','settlement');url.searchParams.set('accept-language','en');
  return requestNominatim(key,url.toString());
}
export async function reverseIndianCity(latitude:number,longitude:number){
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<6||latitude>38||longitude<67||longitude>98)throw new Error('The device location is outside India.');
  const key=`r:${latitude.toFixed(3)},${longitude.toFixed(3)}`;const url=new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('lat',String(latitude));url.searchParams.set('lon',String(longitude));url.searchParams.set('zoom','10');url.searchParams.set('addressdetails','1');url.searchParams.set('format','jsonv2');url.searchParams.set('accept-language','en');
  const results=await requestNominatim(key,url.toString());if(!results.length)throw new Error('Could not resolve this device location to an Indian city.');return results[0];
}
