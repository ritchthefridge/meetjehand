// Reads verified submissions securely; returns aggregate counts only (no names, photos or IDs).
const api = 'https://api.netlify.com/api/v1';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=0, s-maxage=30, stale-while-revalidate=30','access-control-allow-origin':'*'}});
export default async function handler(request){
 if(request.method!=='GET')return reply({error:'Methode niet toegestaan'},405);
 const token=Netlify.env.get('NETLIFY_API_TOKEN');
 const site=Netlify.env.get('NETLIFY_SITE_ID') || Netlify.env.get('SITE_ID');
 if(!token||!site)return reply({error:'Benchmark is nog niet geconfigureerd.'},503);
 const headers={authorization:`Bearer ${token}`,accept:'application/json'};
 const read=async(url)=>{const r=await fetch(url,{headers});if(!r.ok)throw Error(`Netlify API ${r.status}`);return r.json()};
 try{
  const forms=await read(`${api}/sites/${encodeURIComponent(site)}/forms`);
  const form=forms.find(f=>f.name==='handmeting');
  if(!form)return reply({error:'Formulier handmeting niet gevonden.'},503);
  const bins=new Map();let total=0,men=0,women=0,other=0,sum=0,min=Infinity,max=-Infinity;
  const seen=new Set();
  for(let page=1;page<=100;page++){
    const rows=await read(`${api}/forms/${encodeURIComponent(form.id)}/submissions?page=${page}&per_page=100`);
    if(!Array.isArray(rows))throw Error('Ongeldig API antwoord');
    for(const row of rows){
      const d=row.data||{},a=Number(d.oppervlak_cm2),g=String(d.geslacht||'');
      if(!Number.isFinite(a)||a<30||a>500)continue;
      // One submission per normalized name; latest entry wins (API usually newest first).
      const name=String(d.naam||'').trim().toLocaleLowerCase('nl').replace(/\s+/g,' ');
      if(name&&seen.has(name))continue;
      if(name)seen.add(name);
      total++;sum+=a;min=Math.min(min,a);max=Math.max(max,a);
      if(g==='Man'||g==='Vrouw'){
        const start=Math.floor(a/5)*5,b=bins.get(start)||{start,man:0,vrouw:0};
        if(g==='Man'){b.man++;men++}else{b.vrouw++;women++}bins.set(start,b);
      }else other++;
    }
    if(rows.length<100)break;
  }
  return reply({bins:[...bins.values()].sort((a,b)=>a.start-b.start),summary:{total,men,women,other,average:total?Math.round(sum/total):null,min:total?Math.round(min):null,max:total?Math.round(max):null}});
 }catch(error){console.error('Benchmark fout:',error.message);return reply({error:'Groepsresultaten tijdelijk niet beschikbaar.'},502)}
}
