type GeocodeRequest={method?:string;query:Record<string,string|string[]|undefined>};
type GeocodeResponse={setHeader(name:string,value:string):void;status(code:number):GeocodeResponse;json(body:unknown):GeocodeResponse};
import { reverseIndianCity, searchIndianCities } from '../src/server/geocode';
export default async function handler(req:GeocodeRequest,res:GeocodeResponse){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'Use GET for city search.'});
  try{
    if(req.query.lat!==undefined&&req.query.lon!==undefined){const result=await reverseIndianCity(Number(req.query.lat),Number(req.query.lon));return res.status(200).json({result})}
    const q=String(req.query.q||'');const results=await searchIndianCities(q);return res.status(200).json({results});
  }catch(error){return res.status(400).json({error:error instanceof Error?error.message:'City search failed.'})}
}
