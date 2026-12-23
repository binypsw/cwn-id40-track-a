// one compose project, five independent copies of the unchanged stack (suffix -1..-5)
import fs from 'node:fs';
const W='/tmp/hw40fix', base=JSON.parse(fs.readFileSync(W+'/base.json'));
const out={name:'hw40fix',services:{},volumes:{},networks:base.networks};
delete out.networks?.default?.name;
for(let n=1;n<=5;n++){
  fs.mkdirSync(`${W}/logs-${n}`,{recursive:true});
  for(const [name,svc] of Object.entries(structuredClone(base.services))){
    if(svc.network_mode) svc.network_mode=`service:nginx-${n}`;
    if(svc.depends_on) svc.depends_on=Object.fromEntries(Object.entries(svc.depends_on).map(([k,v])=>[`${k}-${n}`,v]));
    if(name==='web'){ delete svc.build; svc.image='hw40fix-web'; svc.pull_policy='never';
      svc.ports[0].published=String(13430+n);
      svc.environment.DATABASE_URL=svc.environment.DATABASE_URL.replace('@db:',`@db-${n}:`);
      svc.environment.AI_BASE_URL=svc.environment.AI_BASE_URL.replace('//nginx:',`//nginx-${n}:`); }
    if(name==='nginx'){ svc.ports[0].published=String(18080+n); svc.volumes[0].source=`${W}/logs-${n}`; }
    if(name==='db') svc.volumes[0].source=`dbdata-${n}`;
    out.services[`${name}-${n}`]=svc;
  }
  out.volumes[`dbdata-${n}`]={};
}
fs.writeFileSync(W+'/compose.json',JSON.stringify(out,null,1));
