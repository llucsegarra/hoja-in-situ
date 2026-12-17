import * as C from './config.js';

const bad=new Set(['__proto__','constructor','prototype']);
const error=()=>{throw Error('Estructura o tipo de datos incompatible')};
export const object=v=>{if(!v||Array.isArray(v)||typeof v!=='object')error();return v};
const array=v=>{if(!Array.isArray(v)||v.length>10000)error();return v};
const string=v=>{if(typeof v!=='string')error();return v};
const optional=(v,type)=>{if(v!==undefined&&v!==null&&typeof v!==type)error()};
export const identifier=v=>{if(typeof v!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(v)||bad.has(v))error();return v};
export function parseJSON(bytes){
 if(bytes.length>16*1024*1024)throw Error('JSON mayor de 16 MB');
 // Recorrer después de parsear evita la recursión del reviver con JSON hostil.
 const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 const pending=[[value,0]];let nodes=0;
 while(pending.length){const [v,depth]=pending.pop();if(++nodes>200000||depth>40)error();
  if(typeof v==='string'&&v.length>1024*1024)error();
  if(typeof v==='number'&&!Number.isFinite(v))error();
  if(v&&typeof v==='object'){if(Object.keys(v).length>10000)error();for(const [k,x]of Object.entries(v)){if(bad.has(k)||k.length>1024)error();pending.push([x,depth+1])}}
 }return value;
}
function fields(v,list){object(v);if(Object.keys(v).some(k=>!list.some(f=>f.id===k)))error();for(const f of list){const x=v[f.id];if(x===undefined||x===null)continue;if(f.tipo==='checks'){array(x).forEach(string)}else if(f.tipo==='check'){if(typeof x!=='boolean')error()}else string(x)}}
const rows=(v,list)=>array(v).forEach(r=>fields(r,list));
const unique=(items,key='id')=>{const seen=new Set();for(const item of items){identifier(item[key]);if(seen.has(item[key]))error();seen.add(item[key])}};
export function validateSketch(v){
 object(v);if(v.version!==1)error();object(v.origen);array(v.elementos);unique(v.elementos);
 const number=(n,required=false)=>{if(n===undefined&&!required)return;if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>1e7)error()};
 number(v.origen.x,true);number(v.origen.y,true);optional(v.origen.nombre,'string');
 const boxes=['recinto','zona','suelo','circulo'],lines=['pared','particion','cota'];
 const types=[...boxes,...lines,'puerta','ventana','fuente','microfono','altavoz','martillos','norte','viento','texto','poligono'];
 for(const e of v.elementos){object(e);if(!types.includes(e.tipo))error();number(e.x,true);number(e.y,true);if(e.tipo==='poligono'){array(e.puntos);if(e.puntos.length<3||e.puntos.length>60)error();for(const p of e.puntos){object(p);number(p.x,true);number(p.y,true)}}for(const k of ['ancho','largo','angulo','z'])number(e[k],(k==='ancho'&&(boxes.includes(e.tipo)||lines.includes(e.tipo)||['puerta','ventana'].includes(e.tipo)))||(k==='largo'&&(boxes.includes(e.tipo)||lines.includes(e.tipo))));for(const k of ['rotulo','descripcion'])optional(e[k],'string');optional(e.propuesta,'boolean');if(e.papel!==undefined&&!['emisor','receptor'].includes(e.papel))error();if(e.valor!==undefined&&typeof e.valor!=='string')number(e.valor);}
}
// Se comprueban también los campos opcionales inactivos: se conservan al cambiar OPCIONES.
export function validateVisit(v){
 object(v);if(v.schema!==C.SCHEMA)error();identifier(v.id);
 for(const [key,list]of [['general',[...C.GENERAL,{id:'tecnico'}]],['coverage',C.COVERAGE],['verification',C.VERIFY],['meteo',[...C.METEO,...C.RETIRED.meteo]],['activity',[...C.ACTIVITY,...C.ADJOINING,...C.RETIRED.activity]],['building',C.BUILDING],['declaration',C.DECLARATION]])fields(v[key],list);
 rows(v.premuestreo,C.PRE_ROWS);
 object(v.equipment);for(const [id]of C.EQUIPMENT){if(v.equipment[id]===undefined)continue;const e=object(v.equipment[id]);optional(e.value,'string')}
 if(!['en curso','pendiente','enviada'].includes(v.status))error();optional(v.deleted,'boolean');optional(v.sharePackage,'boolean');
 for(const k of ['edition','revision'])if(!Number.isSafeInteger(v[k])||v[k]<(k==='edition'?1:0))error();
 for(const key of ['trials','sources','photos','sketches']){array(v[key]);unique(v[key])}
 for(const t of v.trials){if(!Object.hasOwn(C.TYPES,t.type))error();const noise=['V','E'].includes(t.type);fields(t.fields,noise?[...C.NOISE,...C.EXTERIOR,...C.RETIRED.exterior]:C.ISOLATION);fields(t.emisor,C.ROOM);fields(t.receptor,C.ROOM);rows(t.measures,C.MEASURE);fields(t.deviations,[...C.DEVIATION_FIELDS,...C.DEVIATION_FREE]);object(t.records);for(const [group,rs]of Object.entries(t.records)){if(!Object.hasOwn(C.RECORD_GROUPS,group))error();rows(rs,[...C.RECORD,{id:'nombre'}])}if(!noise&&Object.keys(C.RECORD_GROUPS).some(g=>!Array.isArray(t.records[g])))error()}
 for(const s of v.sources)fields(s.fields,[...C.SOURCE,...C.SOURCE_OPTIONAL]);
 for(const p of v.photos){identifier(p.mediaId);for(const k of ['category','link','caption','at'])optional(p[k],'string')}
 for(const s of v.sketches){optional(s.nombre,'string');if(s.previewId)identifier(s.previewId);if(s.trialId)identifier(s.trialId);if(s.baseId)identifier(s.baseId);if(s.datos!==null&&s.datos!==undefined)validateSketch(s.datos)}
 object(v.signatures);for(const [key,s]of Object.entries(v.signatures)){if(!['titular','tecnico'].includes(key))error();if(s!==null){object(s);string(s.data);optional(s.at,'string');optional(s.who,'string')}}
 array(v.history).forEach(h=>{object(h);for(const k of ['path','who','at','reason'])optional(h[k],'string')});array(v.deliveries).forEach(d=>{object(d);for(const k of ['channel','at','who'])optional(d[k],'string');if(!Number.isSafeInteger(d.edition))error()});
 for(const k of ['createdAt','updatedAt'])string(v[k]);if(v.lastPDF){object(v.lastPDF);identifier(v.lastPDF.id)}
}
export function validateSettings(v){object(v);if(v.id!=='config')error();string(v.tecnico);object(v.equipment);for(const [id]of C.EQUIPMENT)optional(v.equipment[id],'string');string(v.referencia);string(v.tiempo);object(v.activities);for(const names of Object.values(v.activities))array(names).forEach(string)}
export function validateAssets(assets,files,backup=false){array(assets);unique(assets);const paths=new Set();for(const a of assets){object(a);string(a.path);if(paths.has(a.path)||!Object.hasOwn(files,a.path))error();paths.add(a.path);if(!['photo','croquis','pdf'].includes(a.kind))error();if(a.kind==='pdf'?a.type!=='application/pdf':!['image/jpeg','image/png'].includes(a.type))error();if(backup)identifier(a.owner)}}
