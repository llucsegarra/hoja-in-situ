import {all,get,atomic} from './db.js';
import {zip,unzip} from './zip.js';
import {SCHEMA} from './config.js';
import {uid} from './model.js';
import {generatePDF,pdfName} from './pdf.js';
import {parseJSON,validateVisit,validateSettings,validateAssets,identifier} from './validate.js';
import {imageInfo,imageBitmap,signatureBlob} from './media.js';
function refs(v){return new Set([...v.photos.map(p=>p.mediaId),...v.sketches.map(s=>s.previewId)].filter(Boolean))}
export async function visitPackage(v){const ids=refs(v),media=(await all('media')).filter(m=>ids.has(m.id)||(m.owner===v.id&&m.kind!=='croquis')),files=Object.create(null);const assets=[];for(const m of media){const path=`${m.kind==='croquis'?'croquis':m.kind==='pdf'?'ediciones':'fotos'}/${identifier(m.id)}.${m.blob.type==='application/pdf'?'pdf':m.blob.type==='image/png'?'png':'jpg'}`;files[path]=m.blob;assets.push({id:m.id,path,type:m.blob.type,kind:m.kind})}for(const s of v.sketches)files[`croquis/${identifier(s.id)}.json`]=JSON.stringify(s.datos);files[pdfName(v)]=await generatePDF(v);files['datos.json']=JSON.stringify({schema:SCHEMA,visit:v,assets},null,2);return zip(files)}
async function checkMedia(assets,files){
 for(const a of assets){const bytes=files[a.path];if(a.kind==='pdf'){if(bytes.length<5||new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error('PDF incompatible');continue}
  const blob=new Blob([bytes],{type:a.type});if((await imageInfo(blob)).type!==a.type)throw Error('El MIME no coincide con la imagen');const bitmap=await imageBitmap(blob);bitmap.close();
 }
}
async function checkVisit(v,assets){
 validateVisit(v);const byId=new Map(assets.map(a=>[a.id,a]));
 for(const p of v.photos)if(byId.get(p.mediaId)?.kind!=='photo')throw Error('Foto ausente del paquete');
 for(const s of v.sketches)if(s.previewId&&byId.get(s.previewId)?.kind!=='croquis')throw Error('Vista previa ausente');
 if(v.lastPDF&&byId.get(v.lastPDF.id)?.kind!=='pdf')throw Error('PDF ausente');
 for(const s of Object.values(v.signatures))if(s){const blob=signatureBlob(s.data);if((await imageInfo(blob)).type!=='image/png')throw Error('Firma incompatible');const bitmap=await imageBitmap(blob);bitmap.close()}
}
function remap(v,map){for(const p of v.photos)p.mediaId=map[p.mediaId];for(const s of v.sketches)if(s.previewId)s.previewId=map[s.previewId];if(v.lastPDF)v.lastPDF={...v.lastPDF,id:map[v.lastPDF.id]}}
export async function importVisit(blob){
 const files=await unzip(blob);if(!files['datos.json'])throw Error('Falta datos.json');const payload=parseJSON(files['datos.json']);if(payload?.schema!==SCHEMA)throw Error('Versión de esquema no admitida');
 validateAssets(payload.assets,files);const v=payload.visit;await checkVisit(v,payload.assets);await checkMedia(payload.assets,files);
 const originalId=v.id;if(await get('visitas',v.id))v.id=uid();const map=Object.create(null),entries=[];
 for(const a of payload.assets){const id=uid();map[a.id]=id;entries.push({store:'media',data:{id,owner:v.id,kind:a.kind,blob:new Blob([files[a.path]],{type:a.type})}})}
 remap(v,map);v.importedFrom=originalId;entries.push({store:'visitas',data:v});await atomic(entries);return v;
}
export async function backup(settings){const visits=await all('visitas'),media=await all('media'),assets=[],files=Object.create(null);for(const m of media){const path=`media/${identifier(m.id)}`;files[path]=m.blob;assets.push({id:m.id,owner:m.owner,kind:m.kind,type:m.blob.type,path})}files['copia.json']=JSON.stringify({schema:SCHEMA,settings,visits,assets});return zip(files)}
export async function restore(blob){
 const files=await unzip(blob);if(!files['copia.json'])throw Error('Falta copia.json');const p=parseJSON(files['copia.json']);if(p?.schema!==SCHEMA||!Array.isArray(p.visits)||p.visits.length>10000)throw Error('Copia incompatible');
 validateSettings(p.settings);validateAssets(p.assets,files,true);const owners=new Set();for(const v of p.visits){await checkVisit(v,p.assets.filter(a=>a.owner===v.id));if(owners.has(v.id))throw Error('Visita duplicada');owners.add(v.id)}
 if(p.assets.some(a=>!owners.has(a.owner)))throw Error('Propietario de archivo ausente');await checkMedia(p.assets,files);
 const mediaMap=Object.create(null),visitMap=Object.create(null),entries=[];for(const v of p.visits)visitMap[v.id]=await get('visitas',v.id)?uid():v.id;
 for(const a of p.assets){const id=uid();mediaMap[a.id]=id;entries.push({store:'media',data:{id,owner:visitMap[a.owner],kind:a.kind,blob:new Blob([files[a.path]],{type:a.type})}})}
 for(const v of p.visits){v.id=visitMap[v.id];remap(v,mediaMap);entries.push({store:'visitas',data:v})}
 p.settings.id='config';entries.push({store:'ajustes',data:p.settings});await atomic(entries);return p.settings;
}
