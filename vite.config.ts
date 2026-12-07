import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { reverseIndianCity, searchIndianCities } from './src/server/geocode';
function geocodingApi():Plugin{return {name:'resqnet-geocode-api',configureServer(server){server.middlewares.use('/api/geocode',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
  if(req.method!=='GET'){res.statusCode=405;res.end(JSON.stringify({error:'Use GET for city search.'}));return}
  try{const url=new URL(req.url||'/','http://localhost');const lat=url.searchParams.get('lat'),lon=url.searchParams.get('lon');
    if(lat!==null&&lon!==null){res.end(JSON.stringify({result:await reverseIndianCity(Number(lat),Number(lon))}));return}
    res.end(JSON.stringify({results:await searchIndianCities(url.searchParams.get('q')||'')}));
  }catch(error){res.statusCode=400;res.end(JSON.stringify({error:error instanceof Error?error.message:'City search failed.'}))}
})}}}
export default defineConfig({plugins:[react(),geocodingApi()],server:{host:'0.0.0.0',port:5173}});
