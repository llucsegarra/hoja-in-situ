import * as C from './config.js';
import {trialNames,isNoise,localDate,dateES,equipmentFor,present,review,sketchName,baseSketches,trialSketches} from './model.js';
import {tablaPosiciones} from '../croquis/posiciones.js';
import {get} from './db.js';
import {pdfImage,signatureBlob} from './media.js';
export function safeName(s){return String(s||'sin_codigo').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,80)}
export function pdfName(v){return safeName(v.general.codigo)+'_hoja_in_situ_'+localDate()+'_ed'+safeName(v.edition)+'.pdf'}
const latin=s=>String(s??'').replace(/≤/g,'<=').replace(/≥/g,'>=').replace(/[–—]/g,'-').replace(/²/g,'2').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/…/g,'...').replace(/[^\x09\x0a\x0d\x20-\xff]/g,'');
const value=(f,x)=>f.tipo==='date'?dateES(x):Array.isArray(x)?x.join(', '):String(x??'');
export async function buildPDF(v){
 const PDF=globalThis.jspdf?.jsPDF;if(!PDF)throw Error('No se ha cargado jsPDF');
 const doc=new PDF({unit:'mm',format:'a4',compress:true});doc.setProperties({title:(v.general.codigo||'')+' · Hoja in situ',author:'Labacustic',creator:'Hoja in situ '+C.VERSION});
 const left=13,width=184,bottom=277;let y=24;
 const header=()=>{doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text('Hoja in situ',left,13);doc.setFontSize(10);doc.text(latin(v.general.codigo||'Sin código'),197,13,{align:'right'});doc.line(left,18,197,18);y=24};
 const page=()=>{doc.addPage();header()};const room=h=>{if(y+h>bottom)page()};header();
 const line=(s,size=8.5,bold=false)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);const lines=doc.splitTextToSize(latin(s),width);for(const l of lines){room(4);doc.text(l,left,y);y+=3.8}y+=.8};
 const title=s=>{room(15);y+=2;line(s,10,true);y+=1};
 const has=(list,obj={})=>list.some(f=>present(obj?.[f.id]));
 const fields=(list,obj={},compact=true)=>{
  const items=list.filter(f=>present(obj?.[f.id]));
  if(compact){const short=items.filter(f=>!['textarea','check'].includes(f.tipo));if(short.length)line(short.map(f=>f.etiqueta+': '+value(f,obj[f.id])).join('   ·   '));}
  for(const f of items)if(!compact||['textarea','check'].includes(f.tipo))line(f.tipo==='check'?f.etiqueta:f.etiqueta+': '+value(f,obj[f.id]));
 };
 const block=(name,list,obj)=>{if(has(list,obj)){title(name);fields(list,obj)}};
 // Solo van a la tabla las posiciones confirmadas; de las demás se dice cuántas faltan.
 const positions=s=>{
  const groups=tablaPosiciones(s.datos),done=groups.map(g=>({...g,filas:g.filas.filter(r=>r.confirmada)})).filter(g=>g.filas.length),pending=groups.flatMap(g=>g.filas).filter(r=>!r.confirmada).length;if(!groups.length)return;
  if(done.length)room(Math.min(Math.max(...done.slice(0,2).map(g=>g.filas.length))*4+28,220)),title('Posiciones XYZ · '+sketchName(v,s).split(' · ')[0]);
  for(let i=0;i<done.length;i+=2){const pair=done.slice(i,i+2),rows=Math.max(...pair.map(g=>g.filas.length));room(Math.min(rows*4+13,200));const top=y;
   for(const [j,g]of pair.entries()){const x=left+j*94,at=[0,34,54,74];y=top;doc.setFontSize(8.5);doc.setFont('helvetica','bold');doc.text(doc.splitTextToSize(latin(g.titulo),87)[0],x,y);doc.setFont('helvetica','normal');doc.text('Metros desde '+g.ref.nombre+' · X derecha, Y abajo',x,y+4);doc.setFont('helvetica','bold');['Punto','X','Y','Z'].forEach((h,k)=>doc.text(h,x+at[k],y+8.5,{align:k?'right':'left'}));doc.line(x,y+9.7,x+76,y+9.7);doc.setFont('helvetica','normal');y+=13.5;for(const r of g.filas){[latin(r.rotulo),r.x,r.y,r.z||'-'].forEach((c,k)=>doc.text(c,x+at[k],y,{align:k?'right':'left'}));y+=4}}
   y=top+rows*4+15}
  if(pending)line(pending+(pending===1?' posición sin confirmar, no incluida.':' posiciones sin confirmar, no incluidas.'),8);
 };
 const image=async(blob,label,maxW=87,maxH=42,x=left,top=null)=>{
  if(!blob)return 0;const url=await pdfImage(blob),p=doc.getImageProperties(url),scale=Math.min(maxW/p.width,maxH/p.height),w=p.width*scale,h=p.height*scale;
  if(top===null){room(h+10);line(label,8,true);doc.addImage(url,p.fileType,x,y,w,h);y+=h+3}else doc.addImage(url,p.fileType,x,top,w,h);
  return h;
 };
 block('Visita',[...C.GENERAL,{id:'tecnico',etiqueta:'Técnico'}],v.general);
 const equipment=equipmentFor(v).filter(([id])=>v.equipment[id]?.value);if(equipment.length){title('Equipos');line(equipment.map(([id,label])=>label+': '+v.equipment[id].value).join('   ·   '))}
 if(C.OPCIONES.cobertura)block('Cobertura',C.COVERAGE,v.coverage);
 block('Verificación',C.VERIFY,v.verification);block('Meteorología',C.METEO,v.meteo);block('Actividad y receptor',C.ACTIVITY,v.activity);
 if(v.sources.some(s=>has(C.sourceFields(),s.fields))){title('Fuentes de ruido');for(const s of v.sources)fields(C.sourceFields().filter(f=>f.id!=='motivo'||s.fields.noEvaluada),s.fields)}
 if(C.OPCIONES.premuestreo&&v.premuestreo.some(r=>has(C.PRE_ROWS,r))){title('Premuestreo');for(const r of v.premuestreo)fields(C.PRE_ROWS,r)}
 if(C.OPCIONES.edificacion)block('Muestreo de edificación',C.BUILDING,v.building);
 const names=trialNames(v);
 for(const t of v.trials){
  const list=isNoise(t)?C.noiseFields(t.type):C.ISOLATION;
  if(!has(list,t.fields)&&!t.measures.some(m=>has(C.MEASURE,m))&&!has(C.ROOM,t.emisor)&&!has(C.ROOM,t.receptor)&&!Object.values(t.records).flat().some(r=>r.registro)&&!has(C.deviationFields(),t.deviations))continue;
  title(names[t.id]+' · '+C.TYPES[t.type]);
  const data={...t.fields};if(isNoise(t))data.fuentes=(data.fuentes||[]).map(id=>v.sources.find(s=>s.id===id)?.fields.nombre).filter(Boolean);
  fields(list,data);
  if(isNoise(t)){for(const [i,m]of t.measures.entries())if(has(C.MEASURE,m)){line('Medida '+(i+1),8.5,true);fields(C.MEASURE,m)}}
  else{
   if(has(C.ROOM,t.emisor)){line('Emisor',8.5,true);fields(C.ROOM,t.emisor)}
   if(has(C.ROOM,t.receptor)){line('Receptor',8.5,true);fields(C.ROOM,t.receptor)}
   for(const [group,rows]of Object.entries(t.records)){const filled=rows.filter(r=>r.registro);if(filled.length)line(group+': '+filled.map(r=>r.nombre+' = '+r.registro).join('   ·   '))}
  }
  block('Desviaciones · '+names[t.id],C.deviationFields(),t.deviations);
 }
 if(v.photos.length){room(70);title('Fotos');for(let i=0;i<v.photos.length;i+=2){
  const pair=v.photos.slice(i,i+2),items=[];for(const p of pair){const m=await get('media',p.mediaId);if(m)items.push({p,blob:m.blob})}
  if(!items.length)continue;
  const labels=items.map(({p})=>latin([p.category,p.caption].filter(Boolean).join(' · ')));
  doc.setFont('helvetica','normal');doc.setFontSize(8);const wrapped=labels.map(t=>doc.splitTextToSize(t,87));const labelH=Math.max(...wrapped.map(x=>x.length))*3.6;
  room(43+labelH+6);const top=y;let h=0;
  for(const [j,item]of items.entries())h=Math.max(h,await image(item.blob,'',87,42,left+j*94,top));
  y=top+h+4;doc.setFont('helvetica','normal');doc.setFontSize(8);for(const [j,label]of wrapped.entries())doc.text(label,left+j*94,y);y+=labelH+4;
 }}
 const ordered=[...baseSketches(v),...v.trials.flatMap(t=>trialSketches(v,t.id))];for(const s of [...ordered,...v.sketches.filter(s=>!ordered.includes(s))]){const m=s.previewId?await get('media',s.previewId):null;if(m)await image(m.blob,sketchName(v,s),width,185);positions(s)}
 block('Declaración responsable',C.DECLARATION,v.declaration);
 if(v.declaration.horario&&v.activity.horario)line('Horario de la actividad: '+v.activity.horario);
 for(const [key,label]of [['titular','Firma del titular'],['tecnico','Firma del técnico']]){const s=v.signatures[key];if(s){await image(signatureBlob(s.data),label,70,23);line([s.who,s.at?dateES(s.at.slice(0,10)):null].filter(Boolean).join(' · '),8)}}
 const missing=review(v).missing;if(missing.length){title('Avisos · datos pendientes');for(const item of missing)line('Pendiente: '+item,8)}
 const pages=doc.getNumberOfPages();for(let i=1;i<=pages;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.line(left,282,197,282);doc.text('Página '+i+' de '+pages+' · Edición '+v.edition+' · App '+C.VERSION+' · '+dateES(localDate()),left,287)}
 return doc;
}
export async function generatePDF(v){return (await buildPDF(v)).output('blob')}
