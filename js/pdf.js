import * as C from './config.js';
import {trialNames,isNoise,localDate,dateES,equipmentFor,present,review,sketchName,baseSketches,trialSketches,sourceCodes} from './model.js';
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
 const named=f=>f.etiqueta.replace(/:$/,'')+': ';
 const has=(list,obj={})=>list.some(f=>present(obj?.[f.id]));
 const fields=(list,obj={},compact=true)=>{
  const items=list.filter(f=>present(obj?.[f.id]));
  if(compact){const short=items.filter(f=>!['textarea','check'].includes(f.tipo));if(short.length)line(short.map(f=>named(f)+value(f,obj[f.id])).join('   ·   '));}
  for(const f of items)if(!compact||['textarea','check'].includes(f.tipo))line(f.tipo==='check'?f.etiqueta:named(f)+value(f,obj[f.id]));
 };
 const block=(name,list,obj)=>{if(has(list,obj)){title(name);fields(list,obj)}};
 // Tabla con cabecera; si no cabe, sigue en la página siguiente y la repite. Las anchuras se reparten en `span`.
 const table=(head,rows,shares,span=width)=>{
  const pad=1.5,leading=3.5,total=shares.reduce((a,b)=>a+b,0),widths=shares.map(n=>n/total*span);
  const split=(row,bold)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(8);return row.map((c,i)=>doc.splitTextToSize(latin(c),widths[i]-2*pad))};
  const draw=(cells,bold)=>{const h=Math.max(...cells.map(c=>c.length))*leading+2.2;doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(8);doc.setDrawColor(150);let x=left;for(const [i,c]of cells.entries()){doc.setFillColor(236);doc.rect(x,y-3,widths[i],h,bold?'FD':'S');doc.text(c,x+pad,y+.6,{lineHeightFactor:1.24});x+=widths[i]}doc.setDrawColor(0);y+=h};
  const height=cells=>Math.max(...cells.map(c=>c.length))*leading+2.2,top=split(head,true);
  for(const [i,row]of rows.entries()){const cells=split(row);
   for(let from=0;from<Math.max(...cells.map(c=>c.length));from+=60){const part=cells.map(c=>c.slice(from,from+60).length?c.slice(from,from+60):['']);
    if(i===0&&from===0){room(height(top)+height(part));draw(top,true)}else if(y-3+height(part)>bottom){page();draw(top,true)}
    draw(part)}}
  y+=3.5;
 };
 // Mismo cuadro que en la ficha de muestreo: cada lado en su sitio y la actividad en el centro.
 const adjoining=a=>{
  const [up,lf,rt,down]=C.ADJOINING.map(f=>a[f.id]||'-'),span=130,side=38,mid=span-2*side;doc.setFontSize(8.5);
  const wrap=(s,w,bold)=>{doc.setFont('helvetica',bold?'bold':'normal');return doc.splitTextToSize(latin(s),w-4)},tall=c=>c.length*3.8+3.4;
  const cells=[wrap(up,span),wrap(lf,side),wrap('Actividad auditada',mid,true),wrap(rt,side),wrap(down,span)],row=Math.max(tall(cells[1]),tall(cells[2]),tall(cells[3]));
  room(tall(cells[0])+row+tall(cells[4])+8);line('Situación con los colindantes',8.5,true);
  const box=(c,x,w,h,centre)=>{doc.setFillColor(centre?0:255);doc.rect(x,y-3,w,h,'FD');doc.setTextColor(centre?255:0);doc.setFont('helvetica',centre?'bold':'normal');doc.setFontSize(8.5);c.forEach((l,i)=>doc.text(l,x+w/2,y-3+h/2+1.1+(i-(c.length-1)/2)*3.8,{align:'center'}));doc.setTextColor(0)};
  box(cells[0],left,span,tall(cells[0]));y+=tall(cells[0]);box(cells[1],left,side,row);box(cells[2],left+side,mid,row,true);box(cells[3],left+side+mid,side,row);y+=row;box(cells[4],left,span,tall(cells[4]));y+=tall(cells[4])+3;
 };
 const sketch=async s=>{
  y+=2;
  const m=s.previewId?await get('media',s.previewId):null,groups=tablaPosiciones(s.datos),rows=Math.max(0,...groups.map(g=>g.filas.length));
  // Cabe en lo que queda de página, si puede ser con su tabla de posiciones.
  const free=bottom-y-12,withTable=free-(rows?rows*4+30:0),fit=withTable>=95?withTable:free>=95?free:175;
  if(m)await image(m.blob,sketchName(v,s),width,Math.min(175,fit));positions(s);
 };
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
 block('Verificación',C.VERIFY,v.verification);block('Meteorología',C.METEO,v.meteo);
 const adjoins=has(C.ADJOINING,v.activity),note=[C.RETIRED.activity[0]];
 if(has(C.ACTIVITY,v.activity)||adjoins||has(note,v.activity)){title('Actividad');fields(C.ACTIVITY,v.activity);if(adjoins)adjoining(v.activity);fields(note,v.activity)}
 const codes=sourceCodes(v),sourceName=(s,i)=>[s.fields.nombre,codes[i]&&'('+codes[i]+')'].filter(Boolean).join(' ');
 if(v.sources.some(s=>has(C.sourceFields(),s.fields))){title('Fuentes de ruido');for(const [i,s]of v.sources.entries()){const off=C.OPCIONES.fuenteNoEvaluada&&s.fields.noEvaluada,text=[sourceName(s,i),s.fields.regimen,off&&'No se ha podido evaluar'+(s.fields.motivo?': '+s.fields.motivo:'')].filter(Boolean).join('   ·   ');if(text)line(text)}}
 if(C.OPCIONES.premuestreo&&v.premuestreo.some(r=>has(C.PRE_ROWS,r))){title('Premuestreo');for(const r of v.premuestreo)fields(C.PRE_ROWS,r)}
 if(C.OPCIONES.edificacion)block('Muestreo de edificación',C.BUILDING,v.building);
 const names=trialNames(v);for(const s of baseSketches(v))await sketch(s);
 for(const t of v.trials){
  const list=isNoise(t)?C.noiseFields(t.type):C.ISOLATION;
  if(!has(list,t.fields)&&!t.measures.some(m=>has(C.MEASURE,m))&&!has(C.ROOM,t.emisor)&&!has(C.ROOM,t.receptor)&&!Object.values(t.records).flat().some(r=>r.registro)&&!has(C.deviationFields(),t.deviations)&&!trialSketches(v,t.id).length)continue;
  // Los datos del ensayo y su croquis, juntos en la misma página.
  if(trialSketches(v,t.id).some(s=>s.previewId))room(165);
  title(names[t.id]+' · '+C.TYPES[t.type]);
  const data={...t.fields};if(isNoise(t))data.fuentes=v.sources.map((s,i)=>(t.fields.fuentes||[]).includes(s.id)&&s.fields.nombre?sourceName(s,i):'').filter(Boolean);
  const shown=list.filter(f=>present(data[f.id])),share={recinto:2,fuentes:2,alturaMic:1,superficie:1,norma:1,procedimiento:1};
  if(shown.length)table(shown.map(f=>f.etiqueta),[shown.map(f=>value(f,data[f.id]))],shown.map(f=>share[f.id]||1));
  if(isNoise(t)){const rows=t.measures.map((m,i)=>[m,i]).filter(([m])=>has(C.MEASURE,m));if(rows.length)table(['Medida','Tipo de medida','Tiempo','Registro','Eventos y observaciones'],rows.map(([m,i])=>[String(i+1),m.tipo,m.tiempo,m.registro,m.eventos]),[16,34,22,20,92])}
  else{
   const rooms=[['Emisor',t.emisor],['Receptor',t.receptor]].filter(([,r])=>has(C.ROOM,r));if(rooms.length)table(['Recinto',...C.ROOM.map(f=>f.etiqueta)],rooms.map(([name,r])=>[name,...C.ROOM.map(f=>r[f.id])]),[26,30,60,34,34]);
   for(const [group,rows]of Object.entries(t.records)){const filled=rows.filter(r=>r.registro);if(filled.length)table([group,...filled.map(r=>r.nombre)],[['Registro',...filled.map(r=>r.registro)]],[17,...filled.map(()=>14)],17+filled.length*13.9)}
  }
  block('Desviaciones · '+names[t.id],C.deviationFields(),t.deviations);
  for(const s of trialSketches(v,t.id))await sketch(s);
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
 for(const s of v.sketches)if(s.trialId&&!names[s.trialId])await sketch(s);
 block('Declaración responsable',C.DECLARATION,v.declaration);
 if(v.declaration.horario&&v.activity.horario)line('Horario de la actividad: '+v.activity.horario);
 {const s=v.signatures.titular;if(s){await image(signatureBlob(s.data),C.SIGNATURE_FIELDS[0].etiqueta,70,23);line([s.who,s.at?dateES(s.at.slice(0,10)):null].filter(Boolean).join(' · '),8)}}
 const missing=review(v).missing;if(missing.length){title('Avisos · datos pendientes');for(const item of missing)line('Pendiente: '+item,8)}
 const pages=doc.getNumberOfPages();for(let i=1;i<=pages;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.line(left,282,197,282);doc.text('Página '+i+' de '+pages+' · Edición '+v.edition+' · App '+C.VERSION+' · '+dateES(localDate()),left,287)}
 return doc;
}
export async function generatePDF(v){return (await buildPDF(v)).output('blob')}
