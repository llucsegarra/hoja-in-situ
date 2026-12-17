import * as C from './config.js';
import {sinConfirmar} from '../croquis/posiciones.js';
import {siglas} from './siglas.js';
export const uid=()=>crypto.randomUUID();
export const now=()=>new Date().toISOString();
export const localDate=()=>new Date().toLocaleDateString('sv-SE');
export const localTime=()=>new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
export const dateES=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?s.split('-').reverse().join('/'):String(s||'');
// Los ajustes guardados en el móvil no traen las actividades añadidas después.
export function completeSettings(s){for(const [name,sources] of Object.entries(C.DEFAULT_ACTIVITIES))if(!Object.hasOwn(s.activities,name))s.activities[name]=[...sources];return s}
export function defaults(){return{id:'config',tecnico:'',equipment:Object.fromEntries(C.EQUIPMENT.map(([id])=>[id,''])),referencia:'',tiempo:'',activities:structuredClone(C.DEFAULT_ACTIVITIES)}}
export function createVisit(settings,general={}){const g={codigo:'AC26',fecha:localDate(),hora:localTime(),tecnico:settings.tecnico,...general};return{schema:C.SCHEMA,id:uid(),status:'en curso',deleted:false,general:g,equipment:Object.fromEntries(C.EQUIPMENT.map(([id])=>[id,{value:settings.equipment[id]||''}])),coverage:{},verification:{referencia:settings.referencia||''},meteo:{},activity:{periodo:period(g.hora)},building:{},premuestreo:[],sources:[],trials:[],sketches:[],photos:[],declaration:{fechaLicencia:localDate()},signatures:{},history:[],deliveries:[],edition:1,revision:0,createdAt:now(),updatedAt:now()}}
export const period=time=>{const h=Number((time||'').split(':')[0]);return h>=8&&h<22?'Día':'Noche'};
export function createTrial(type,settings=defaults()){const noise=['V','E'].includes(type);return{id:uid(),type,fields:noise?{fuentes:[],...(type==='E'?{alturaMic:C.MIC_HEIGHT}:{})}:{norma:'EN-ISO-16283-'+(type==='I'?2:type==='FA'?3:1),procedimiento:'por defecto'},emisor:{},receptor:{},measures:noise?[createMeasure(0,settings)]:[],deviations:{},records:noise?{}:Object.fromEntries(Object.entries(C.RECORD_GROUPS).map(([group,names])=>[group,names.map(nombre=>({nombre,registro:''}))]))}}
export const createMeasure=(i,settings)=>({tipo:i===0?'Ruido de fondo':'Nivel recibido',tiempo:settings.tiempo||'',registro:'',eventos:''});
export const sourceCodes=v=>siglas(v.sources.map(s=>s.fields));
export const createSource=nombre=>({id:uid(),fields:{nombre:nombre||'',regimen:''}});
export function trialNames(v){const counts={};return Object.fromEntries(v.trials.map(t=>[t.id,t.type+(counts[t.type]=(counts[t.type]||0)+1)]))}
export const isNoise=t=>['V','E'].includes(t.type);
export const hasIsolation=v=>v.trials.some(t=>!isNoise(t));
export const equipmentFor=v=>C.EQUIPMENT.filter(([id])=>!['fuente','directiva','impacto'].includes(id)||hasIsolation(v));
// Las visitas anteriores a la 0.3.0 no tienen todos los equipos: se leen como vacíos. Con una de las dos fuentes basta.
export const equipmentValue=(v,id)=>v.equipment[id]?.value||'';
export const equipmentMissing=v=>equipmentFor(v).filter(([id])=>!equipmentValue(v,id)&&!(id==='fuente'&&equipmentValue(v,'directiva'))&&!(id==='directiva'&&equipmentValue(v,'fuente')));
export const at=(obj,path)=>path.split('.').reduce((o,k)=>o?.[k],obj);
export function setAt(object,path,value){const keys=path.split('.');if(keys.some(k=>['__proto__','constructor','prototype'].includes(k)))throw Error('Campo no admitido');const last=keys.pop();let o=object;for(let i=0;i<keys.length;i++)o=o[keys[i]]??=(/^\d+$/.test(keys[i+1])?[]:{});o[last]=value;}
export const present=x=>x!==undefined&&x!==null&&x!==''&&x!==false&&(!Array.isArray(x)||x.length>0);
// Croquis: los que no llevan ensayo son la base; los de ensayo nacen como copia de una base.
export const baseSketches=v=>v.sketches.filter(s=>!s.trialId);
export const trialSketches=(v,id)=>v.sketches.filter(s=>s.trialId===id);
export function sketchName(v,s){if(!s.trialId)return s.nombre||'Croquis base';const t=v.trials.find(t=>t.id===s.trialId);return t?'Croquis '+trialNames(v)[t.id]+' · '+C.TYPES[t.type]:'Croquis de un ensayo quitado'}
export const createTrialSketch=(base,trialId)=>({id:uid(),nombre:'Croquis de ensayo',trialId,baseId:base.id,datos:structuredClone(base.datos),previewId:null});
// Lleva al croquis del ensayo lo que cambia en la base, sin tocar lo añadido, movido o quitado en ese ensayo.
export function mergeSketch(before,after,own){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),combine=(a,b,c)=>{const r={};for(const k of new Set([...Object.keys(b),...Object.keys(c)])){const value=same(c[k],a[k])?b[k]:c[k];if(value!==undefined)r[k]=structuredClone(value)}return r},map=d=>new Map(d.elementos.map(e=>[e.id,e])),was=map(before),is=map(after),mine=map(own),elementos=[];
 for(const e of after.elementos){const old=was.get(e.id),copy=mine.get(e.id);if(copy)elementos.push(old?combine(old,e,copy):copy);else if(!old)elementos.push(structuredClone(e))}
 for(const e of own.elementos)if(!is.has(e.id)&&!same(e,was.get(e.id)))elementos.push(e);
 const {elementos:_,...rest}=combine(before,after,own);return{...rest,elementos};
}
export const paper=(v,category)=>v.photos.some(p=>p.category===category);
export function declarationSources(v){return C.OPCIONES.fuenteNoEvaluada?v.sources.filter(s=>s.fields.noEvaluada).map(s=>s.fields.nombre).filter(Boolean).join(', '):''}
export function review(v){const missing=[];const need=(ok,label)=>{if(!ok)missing.push(label)};
 need(v.general.codigo,'Código de referencia');need(v.general.tecnico,'Técnico en Ajustes');need(v.trials.length,'Añade un ensayo');
 for(const side of ['Antes','Despues'])need(present(v.verification[side.toLowerCase()])&&present(v.verification['registro'+side]),'Verificación '+(side==='Antes'?'antes':'después')+': nivel y registro');
 need(C.METEO.every(f=>present(v.meteo[f.id])),'Completa la meteorología');
 const names=trialNames(v);for(const t of v.trials){const rows=isNoise(t)?t.measures:Object.values(t.records).flat();const absent=rows.filter(r=>!r.registro).length;need(rows.length&&!absent,names[t.id]+': '+(absent||'sin')+' números de registro pendientes')}
 need(paper(v,'Fachada'),'Foto de fachada');need(v.sketches.some(s=>s.previewId)||paper(v,'Croquis en papel'),'Croquis o foto del croquis');
 for(const s of v.sketches){const n=s.trialId?sinConfirmar(s.datos):0;need(!n,sketchName(v,s).split(' · ')[0]+': '+n+(n===1?' posición sin confirmar':' posiciones sin confirmar'))}
 need(paper(v,'Declaración firmada')||(v.declaration.nombre&&v.declaration.apellidos&&v.declaration.dni&&v.signatures.titular),'Declaración responsable o foto firmada');return{missing};
}
export const photoSection=(v,p)=>p.category;
export function blockStates(v){const state=(values,done)=>done?'hecho':values.some(present)?'a medias':'vacío';return{
 equipos:state(Object.values(v.verification),['antes','despues','registroAntes','registroDespues'].every(k=>present(v.verification[k]))&&!equipmentMissing(v).length),
 meteo:state(Object.values(v.meteo),C.METEO.every(f=>present(v.meteo[f.id]))),
 actividad:state([v.activity.actividad,...C.ADJOINING.map(f=>v.activity[f.id]),...v.sources.map(s=>s.fields.nombre)],v.activity.actividad&&(v.activity.situacion||C.ADJOINING.every(f=>v.activity[f.id]))&&v.sources.length&&v.sources.every(s=>s.fields.nombre&&s.fields.regimen)),
 ensayos:state(v.trials.map(t=>t.id),v.trials.length&&v.trials.every(t=>{const r=isNoise(t)?t.measures:Object.values(t.records).flat();return r.length&&r.every(x=>x.registro)})),
 fotos:state(v.photos.map(p=>p.id),paper(v,'Fachada')),
 croquis:state(v.sketches.map(s=>s.id),v.sketches.some(s=>s.previewId)||paper(v,'Croquis en papel')),
 declaracion:state([v.declaration.nombre,v.signatures.titular],paper(v,'Declaración firmada')||(v.declaration.nombre&&v.declaration.apellidos&&v.declaration.dni&&v.signatures.titular)),
 cierre:state([v.lastPDF],!!v.lastPDF)
}}
