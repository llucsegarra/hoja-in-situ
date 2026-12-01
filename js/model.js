import * as C from './config.js';
export const uid=()=>crypto.randomUUID();
export const now=()=>new Date().toISOString();
export const localDate=()=>new Date().toLocaleDateString('sv-SE');
export const localTime=()=>new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
export const dateES=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?s.split('-').reverse().join('/'):String(s||'');
export function defaults(){return{id:'config',tecnico:'',equipment:Object.fromEntries(C.EQUIPMENT.map(([id])=>[id,''])),referencia:'',tiempo:'',activities:structuredClone(C.DEFAULT_ACTIVITIES)}}
export function createVisit(settings,general={}){const g={codigo:'AC26',fecha:localDate(),hora:localTime(),tecnico:settings.tecnico,...general};return{schema:C.SCHEMA,id:uid(),status:'en curso',deleted:false,general:g,equipment:Object.fromEntries(C.EQUIPMENT.map(([id])=>[id,{value:settings.equipment[id]||''}])),coverage:{},verification:{referencia:settings.referencia||''},meteo:{},activity:{periodo:period(g.hora)},building:{},premuestreo:[],sources:[],trials:[],sketches:[],photos:[],declaration:{fechaLicencia:localDate()},signatures:{},history:[],deliveries:[],edition:1,revision:0,createdAt:now(),updatedAt:now()}}
export const period=time=>{const h=Number((time||'').split(':')[0]);return h>=8&&h<22?'Día':'Noche'};
export function createTrial(type,settings=defaults()){const noise=['V','E'].includes(type);return{id:uid(),type,fields:noise?{fuentes:[]}:{norma:'EN-ISO-16283-'+(type==='I'?2:type==='FA'?3:1),procedimiento:'por defecto'},emisor:{},receptor:{},measures:noise?[createMeasure(0,settings)]:[],deviations:{},records:noise?{}:Object.fromEntries(Object.entries(C.RECORD_GROUPS).map(([group,names])=>[group,names.map(nombre=>({nombre,registro:''}))]))}}
export const createMeasure=(i,settings)=>({tipo:i===0?'Ruido de fondo':'Nivel recibido',tiempo:settings.tiempo||'',registro:'',eventos:''});
export const createSource=nombre=>({id:uid(),fields:{nombre:nombre||'',regimen:''}});
export function trialNames(v){const counts={};return Object.fromEntries(v.trials.map(t=>[t.id,t.type+(counts[t.type]=(counts[t.type]||0)+1)]))}
export const isNoise=t=>['V','E'].includes(t.type);
export const hasIsolation=v=>v.trials.some(t=>!isNoise(t));
export const equipmentFor=v=>C.EQUIPMENT.filter(([id])=>!['fuente','impacto'].includes(id)||hasIsolation(v));
export const at=(obj,path)=>path.split('.').reduce((o,k)=>o?.[k],obj);
export function setAt(object,path,value){const keys=path.split('.');if(keys.some(k=>['__proto__','constructor','prototype'].includes(k)))throw Error('Campo no admitido');const last=keys.pop();let o=object;for(let i=0;i<keys.length;i++)o=o[keys[i]]??=(/^\d+$/.test(keys[i+1])?[]:{});o[last]=value;}
export const present=x=>x!==undefined&&x!==null&&x!==''&&x!==false&&(!Array.isArray(x)||x.length>0);
export const paper=(v,category)=>v.photos.some(p=>p.category===category);
export function declarationSources(v){return C.OPCIONES.fuenteNoEvaluada?v.sources.filter(s=>s.fields.noEvaluada).map(s=>s.fields.nombre).filter(Boolean).join(', '):''}
export function review(v){const missing=[];const need=(ok,label)=>{if(!ok)missing.push(label)};
 need(v.general.codigo,'Código de referencia');need(v.general.tecnico,'Técnico en Ajustes');need(v.trials.length,'Añade un ensayo');
 for(const side of ['Antes','Despues'])need(present(v.verification[side.toLowerCase()])&&present(v.verification['registro'+side]),'Verificación '+(side==='Antes'?'antes':'después')+': nivel y registro');
 need(C.METEO.every(f=>present(v.meteo[f.id])),'Completa la meteorología');
 const names=trialNames(v);for(const t of v.trials){const rows=isNoise(t)?t.measures:Object.values(t.records).flat();const absent=rows.filter(r=>!r.registro).length;need(rows.length&&!absent,names[t.id]+': '+(absent||'sin')+' números de registro pendientes')}
 need(paper(v,'Fachada'),'Foto de fachada');need(v.sketches.some(s=>s.previewId)||paper(v,'Croquis en papel'),'Croquis o foto del croquis');
 need(paper(v,'Declaración firmada')||(v.declaration.nombre&&v.declaration.apellidos&&v.declaration.dni&&v.signatures.titular),'Declaración responsable o foto firmada');need(v.signatures.tecnico,'Firma del técnico');return{missing};
}
export const photoSection=(v,p)=>p.category;
export function blockStates(v){const state=(values,done)=>done?'hecho':values.some(present)?'a medias':'vacío';return{
 equipos:state(Object.values(v.verification),['antes','despues','registroAntes','registroDespues'].every(k=>present(v.verification[k]))&&equipmentFor(v).every(([k])=>v.equipment[k].value)),
 meteo:state(Object.values(v.meteo),C.METEO.every(f=>present(v.meteo[f.id]))),
 actividad:state([v.activity.actividad,v.activity.vivienda,...v.sources.map(s=>s.fields.nombre)],v.activity.actividad&&v.activity.vivienda&&v.activity.estancia&&v.sources.length&&v.sources.every(s=>s.fields.nombre&&s.fields.regimen)),
 ensayos:state(v.trials.map(t=>t.id),v.trials.length&&v.trials.every(t=>{const r=isNoise(t)?t.measures:Object.values(t.records).flat();return r.length&&r.every(x=>x.registro)})),
 fotos:state(v.photos.map(p=>p.id),paper(v,'Fachada')),
 croquis:state(v.sketches.map(s=>s.id),v.sketches.some(s=>s.previewId)||paper(v,'Croquis en papel')),
 declaracion:state([v.declaration.nombre,v.signatures.titular],paper(v,'Declaración firmada')||(v.declaration.nombre&&v.declaration.apellidos&&v.declaration.dni&&v.signatures.titular)),
 cierre:state([v.signatures.tecnico,v.lastPDF],!!v.lastPDF)
}}
