import * as C from './config.js';
import * as DB from './db.js';
import * as M from './model.js';
import {compressPhoto,signature} from './media.js';
import {generatePDF,pdfName,safeName} from './pdf.js';
import {visitPackage,importVisit,backup,restore} from './package.js';

const $=(s,el=document)=>el.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>'<svg class="ico" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const btn=(label,action,attrs='',primary=false)=>'<button type="button" class="btn '+(primary?'btn-filled':'btn-outlined')+'" data-action="'+action+'" '+attrs+'>'+esc(label)+'</button>';
const link=(label,href,cls='btn btn-outlined')=>'<a class="'+cls+'" href="#'+esc(href)+'">'+label+'</a>';
const typicalSources=activity=>Object.hasOwn(settings.activities,activity)?settings.activities[activity]:[];
const card=(title,body)=>'<section class="card section"><h2>'+esc(title)+'</h2>'+body+'</section>';
const details=(title,body,open=false)=>'<details class="card" '+(open?'open':'')+'><summary>'+esc(title)+'</summary><div class="section">'+body+'</div></details>';
const fileButton=(label,kind,accept='.zip',attrs='')=>'<label class="btn btn-outlined file-picker">'+esc(label)+'<input type="file" aria-label="'+esc(label)+'" accept="'+accept+'" data-file="'+kind+'" '+attrs+'></label>';
let settings,visit,creating,side,baseId='',sketchQueue=Promise.resolve(),saveTimer,saveQueue=Promise.resolve(),renderQueue=Promise.resolve(),editor,editorTimer,worker,urls=[],lastSaved='',saveError='';
const href=(part='')=>'/visita/'+visit.id+(part?'/'+part:'');
function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').hidden=true,5000)}
function fail(e){saveError=e.message;status();toast(e.message)}
function status(){const summary=$('#equipment-summary');if(summary&&visit)summary.textContent=equipmentText();const pending=$('#pending');if(pending&&visit)pending.innerHTML=warningList();const el=$('#save');if(el)el.textContent=(saveError?'Error al guardar: '+saveError:lastSaved?'Guardado '+lastSaved:'Guardado local listo')+(editor?'':' · '+(navigator.onLine?'Con conexión':'Sin conexión'));}
function schedule(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>flush().catch(fail),300);const el=$('#save');if(el)el.textContent='Guardando…'}
async function flush(){clearTimeout(saveTimer);saveTimer=null;const entries=[{store:'ajustes',data:structuredClone(settings)}];if(visit)entries.push({store:'visitas',data:structuredClone(visit)});saveQueue=saveQueue.catch(()=>{}).then(()=>DB.atomic(entries));await saveQueue;lastSaved=M.localTime();saveError='';status()}
function edit(path,value){const before=M.at(visit,path);if(JSON.stringify(before)===JSON.stringify(value))return;const wasSent=visit.deliveries.length>0;if(wasSent){visit.history.push({path,before:structuredClone(before??null),after:structuredClone(value),at:M.now(),who:settings.tecnico,reason:'Edición posterior al envío'});if(!visit.dirtyAfterSend){visit.edition++;visit.dirtyAfterSend=true}}M.setAt(visit,path,value);visit.revision++;visit.updatedAt=M.now();visit.lastPDF=null;schedule()}
function input(f,path,obj=visit,scope='visit'){
 const value=M.at(obj,path)??f.valor??'',attrs='data-path="'+esc(path)+'" data-scope="'+scope+'"';
 if(f.tipo==='check')return '<label class="check"><input type="checkbox" '+attrs+' '+(value?'checked':'')+'><span>'+esc(f.etiqueta)+'</span></label>';
 if(f.tipo==='choice'||f.tipo==='checks')return '<fieldset class="chip-field"><legend>'+esc(f.etiqueta)+'</legend><div class="chips">'+(f.opciones||[]).map(o=>{const val=typeof o==='object'?o.value:o,label=typeof o==='object'?o.label:o,on=f.tipo==='checks'?Array.isArray(value)&&value.includes(val):value===val;return '<button type="button" class="btn '+(on?'btn-filled':'btn-tonal')+'" data-action="choose" '+attrs+' data-value="'+esc(val)+'" data-multiple="'+(f.tipo==='checks')+'" aria-pressed="'+on+'">'+esc(label)+'</button>'}).join('')+'</div></fieldset>';
 let control;if(f.tipo==='select')control='<select '+attrs+'><option value="">Seleccionar</option>'+f.opciones.map(o=>'<option '+(value===o?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select>';
 else if(f.tipo==='textarea')control='<textarea '+attrs+' rows="2" '+(f.id==='regimen'?'placeholder="Una sola potencia, funciona por la mañana y por la noche"':'')+'>'+esc(value)+'</textarea>';
 else control='<input '+attrs+' type="'+(['date','time'].includes(f.tipo)?f.tipo:'text')+'" '+(['decimal','numeric'].includes(f.tipo)?'inputmode="'+f.tipo+'"':'')+' value="'+esc(value)+'">';
 return '<label class="field"><span class="field-box"><span class="grow"><span class="field-label">'+esc(f.etiqueta)+'</span>'+control+'</span></span></label>';
}
const fields=(list,path,obj=visit,scope='visit')=>'<div class="form-grid">'+list.map(f=>input(f,path?path+'.'+f.id:f.id,obj,scope)).join('')+'</div>';
function frame(title,body,back='/'){
 delete document.body.dataset.editor;
 document.body.dataset.inner=visit?'1':'';document.body.dataset.title=title;
 $('#app').innerHTML='<header class="page-head"><div class="appbar">'+(back!==null?link(icon('back')+'<span class="solo-lector">Volver</span>',back,'icon-btn'):'')+'<h1 class="ttl">'+esc(title)+'</h1>'+link(icon('settings')+'<span class="solo-lector">Ajustes</span>','/ajustes','icon-btn')+'</div><p id="save" class="save-state" role="status"></p><button class="btn btn-tonal" id="update" data-action="update" '+(worker?'':'hidden')+'>Actualizar app</button></header><main id="content" class="screen-content section">'+body+'</main>';status();
}
async function home(trash=false){
 const visits=(await DB.all('visitas')).filter(v=>!!v.deleted===trash).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
 frame(trash?'Papelera':'Mis visitas',(trash?'':link('Nueva visita','/nueva','btn btn-filled new-visit'))+visits.map(v=>card(v.general.codigo||'Sin código','<p class="meta">'+esc(M.dateES(v.general.fecha))+' · '+esc(v.status)+'</p><div class="actions">'+(trash?btn('Recuperar','restore-visit','data-id="'+v.id+'"'):link('Abrir visita','/visita/'+v.id)+details('Más',btn('Mover a papelera','trash','data-id="'+v.id+'"')))+'</div>')).join('')+(visits.length?'':'<p class="empty">'+(trash?'La papelera está vacía.':'Pulsa Nueva visita para empezar.')+'</p>')+(trash?'':details('Más opciones',fileButton('Importar visita','import-visit')+link('Papelera','/papelera'))),trash?'/':null);
}
function newPage(){creating={general:{codigo:'AC26',fecha:M.localDate(),hora:M.localTime()}};frame('Nueva visita',fields(C.GENERAL,'general',creating,'new')+btn('Crear y entrar','create','',true))}
const blocks=[['equipos','Equipos y verificación'],['meteo','Meteorología'],['actividad','Actividad y fuentes'],['ensayos','Ensayos'],['fotos','Fotos'],['croquis','Croquis'],['declaracion','Declaración responsable'],['cierre','Cierre']];
function detail(){const states=M.blockStates(visit);frame('Visita','<div><h2 class="screen-heading">'+esc(visit.general.codigo||'Sin código')+'</h2><p class="meta">'+esc(M.dateES(visit.general.fecha))+' · '+esc(visit.general.hora)+' · '+esc(visit.general.tecnico||'Configura el técnico en Ajustes')+'</p></div><div class="block-list">'+blocks.map(([key,label])=>link('<span>'+esc(label)+'</span><span class="block-state">'+esc(states[key])+'</span>'+icon('chevron'),href(key),'block-link')).join('')+'</div>'+details('Fecha y referencia',fields(C.GENERAL,'general')),'/')}
function equipmentText(){const rows=M.equipmentFor(visit),codes=rows.map(([id])=>M.equipmentValue(visit,id)).filter(Boolean),missing=M.equipmentMissing(visit).length;return codes.length?codes.join(' · ')+(missing?' · '+missing+' sin elegir':''):'Elige tus equipos en Ajustes o pulsa Cambiar.'}
function equipmentPage(){frame('Equipos y verificación',card('Equipos','<p id="equipment-summary">'+esc(equipmentText())+'</p>'+details('Cambiar',M.equipmentFor(visit).map(([id,label,,codes])=>input({etiqueta:label,tipo:'select',opciones:codes},'equipment.'+id+'.value')).join('')))+card('Verificación',fields(C.VERIFY,'verification'))+(C.OPCIONES.cobertura?card('Cobertura',fields(C.COVERAGE,'coverage')):''),href())}
// Cuadro de colindantes: se toca un lado y se elige qué hay. Al elegir pasa al siguiente lado vacío.
const emptySide=()=>C.ADJOINING.find(f=>!visit.activity[f.id])?.id||null;
function adjoiningBlock(){
 const filled=C.ADJOINING.some(f=>visit.activity[f.id]);if(side===undefined)side=filled||visit.activity.situacion?null:C.ADJOINING[0].id;
 const open=C.ADJOINING.find(f=>f.id===side),value=open&&visit.activity[side]||'';
 const cell=f=>'<button type="button" class="adjoining-side '+f.id+'" data-action="side" data-side="'+f.id+'" aria-expanded="'+(f.id===side)+'"><span>'+esc(f.etiqueta)+'</span><strong>'+esc(visit.activity[f.id]||'Elegir')+'</strong></button>';
 return '<fieldset class="adjoining"><legend>Situación con los colindantes</legend><div class="adjoining-grid">'+C.ADJOINING.slice(0,2).map(cell).join('')+'<p>'+esc(visit.activity.actividad&&visit.activity.actividad!=='Otra'?visit.activity.actividad:'Actividad')+'</p>'+C.ADJOINING.slice(2).map(cell).join('')+'</div>'+(open?'<div class="adjoining-options section"><p>'+esc(open.etiqueta)+'</p><div class="chips">'+C.ADJOINING_OPTIONS.map(o=>'<button type="button" class="btn '+(o===value?'btn-filled':'btn-tonal')+'" data-action="adjoin" data-value="'+esc(o)+'" aria-pressed="'+(o===value)+'">'+esc(o)+'</button>').join('')+'</div>'+input({etiqueta:'Otro o más detalle'},'activity.'+side)+'</div>':'')+(visit.activity.situacion?input(C.RETIRED.activity[0],'activity.situacion'):'')+'</fieldset>';
}
function activityPage(){
 const codes=M.sourceCodes(visit);
 const sourceList=visit.sources.map((s,i)=>card(s.fields.nombre||'Nueva fuente',input({etiqueta:'Nombre',tipo:'choice',opciones:[...new Set([...typicalSources(visit.activity.actividad),s.fields.nombre].filter(Boolean))]},'sources.'+i+'.fields.nombre')+details('Otra',input(C.SOURCE[0],'sources.'+i+'.fields.nombre'))+input({...C.SOURCE[1],valor:codes[i]},'sources.'+i+'.fields.sigla')+input(C.SOURCE[2],'sources.'+i+'.fields.regimen')+(C.OPCIONES.fuenteNoEvaluada?input(C.SOURCE_OPTIONAL[0],'sources.'+i+'.fields.noEvaluada')+(s.fields.noEvaluada?input(C.SOURCE_OPTIONAL[1],'sources.'+i+'.fields.motivo'):''):'')+btn('Quitar fuente','remove-row','data-path="sources" data-index="'+i+'"'))).join('');
 frame('Actividad y fuentes',fields(C.ACTIVITY,'activity')+adjoiningBlock()+card('Fuentes de ruido',sourceList+(visit.sources.length?'':'<p class="empty">Elige una actividad o añade una fuente.</p>')+btn('Añadir fuente','add-source'))+(C.OPCIONES.premuestreo?card('Premuestreo',visit.premuestreo.map((r,i)=>fields(C.PRE_ROWS,'premuestreo.'+i)+btn('Quitar punto','remove-row','data-path="premuestreo" data-index="'+i+'"')).join('')+btn('Añadir punto','add-pre')):'')+(C.OPCIONES.edificacion?card('Muestreo de edificación',fields(C.BUILDING,'building')):''),href());
}
function trialList(){const names=M.trialNames(visit);frame('Ensayos','<div class="trial-add chips">'+Object.entries(C.TYPES).map(([type,label])=>btn(label+' ('+type+')','add-trial','data-type="'+type+'"')).join('')+'</div>'+visit.trials.map((t,i)=>'<div class="trial-card section"><div class="actions">'+link(esc(names[t.id]+' · '+C.TYPES[t.type]),href('ensayo/'+t.id))+btn('Quitar','remove-row','data-path="trials" data-index="'+i+'"')+'</div></div>').join('')+(visit.trials.length?'':'<p class="empty">Pulsa un tipo para añadir el primer ensayo.</p>'),href())}
function trialPage(t,i){const path='trials.'+i,names=M.trialNames(visit);let body='';
 if(M.isNoise(t)){body=fields(C.noiseFields(t.type).map(f=>f.id==='fuentes'?{...f,opciones:visit.sources.map(s=>({value:s.id,label:s.fields.nombre||'Fuente sin nombre'}))}:f),path+'.fields')+(visit.sources.length?'':'<p class="meta">Añade las fuentes en Actividad y fuentes.</p>')+t.measures.map((m,j)=>card('Medida '+(j+1),fields(C.MEASURE,path+'.measures.'+j)+btn('Quitar medida','remove-row','data-path="'+path+'.measures" data-index="'+j+'"'))).join('')+btn('Añadir medida','add-measure','data-index="'+i+'"',true)}
 else{body=card('Emisor',fields(C.ROOM,path+'.emisor'))+card('Receptor',fields(C.ROOM,path+'.receptor'))+fields(C.ISOLATION,path+'.fields')+Object.entries(t.records).map(([group,rows])=>details('Registros '+group,rows.map((r,j)=>input({...C.RECORD[0],etiqueta:r.nombre},path+'.records.'+group+'.'+j+'.registro')).join(''),group==='TX')).join('')}
 frame(names[t.id],body+trialSketchLink(t,names[t.id])+details('Desviaciones',fields(C.deviationFields(),path+'.deviations')),href('ensayos'));
}
async function photosPage(category='Fachada'){
 const groups=[...C.PHOTO_GROUPS,'Croquis en papel','Declaración firmada'];
 frame('Fotos',input({etiqueta:'Grupo',tipo:'choice',opciones:groups},'category',{category},'photo')+'<div class="actions">'+fileButton('Hacer foto','photo','image/*','capture="environment" data-category="'+esc(category)+'"')+fileButton('Galería / archivo','photo','image/*','multiple data-category="'+esc(category)+'"')+'</div><div class="photo-grid">'+visit.photos.map((p,i)=>'<article class="card section"><button class="photo-button" data-action="enlarge" data-index="'+i+'" aria-label="Ampliar foto '+(i+1)+'"><img data-photo="'+i+'" alt="'+esc(p.caption||p.category)+'"></button><p class="caption">'+esc(p.category)+'</p>'+input(C.PHOTO_FIELDS[1],'photos.'+i+'.caption')+btn('Quitar foto','remove-row','data-path="photos" data-index="'+i+'"')+'</article>').join('')+'</div>'+(visit.photos.length?'':'<p class="empty">Haz una foto o elige una de la galería.</p>'),href());
 for(const img of document.querySelectorAll('[data-photo]')){const m=await DB.get('media',visit.photos[+img.dataset.photo].mediaId);if(m&&img.isConnected){const url=URL.createObjectURL(m.blob);urls.push(url);img.src=url}}
}
function signBlock(key,label){return card(label,'<canvas width="640" height="280" class="signature-canvas" data-sign="'+key+'" aria-label="'+esc(label)+'"></canvas><p class="caption">Firma con el dedo.</p>'+btn('Borrar firma','clear-sign','data-key="'+key+'"'))}
function bindSignatures(){for(const canvas of document.querySelectorAll('[data-sign]')){const key=canvas.dataset.sign;signature(canvas,visit.signatures[key]?.data,async data=>{edit('signatures.'+key,{data,at:M.now(),who:key==='tecnico'?visit.general.tecnico:[visit.declaration.nombre,visit.declaration.apellidos].filter(Boolean).join(' ')});await flush()})}}
function declarationPage(){frame('Declaración responsable',link('Foto de la declaración firmada en papel',href('fotos/Declaración firmada'))+fields(C.DECLARATION,'declaration')+(visit.declaration.horario?'<p class="meta">Horario de la actividad: '+esc(visit.activity.horario||'Indícalo en Actividad y fuentes')+'</p>':'')+signBlock('titular','Firma del titular'),href());bindSignatures()}
function warningList(){const r=M.review(visit);return r.missing.length?'<ul>'+r.missing.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p>Sin datos pendientes en esta revisión.</p>'}
function closePage(){frame('Cierre de la visita','<p class="meta">Puedes generar y compartir aunque falte algo.</p>'+card('Avisos','<div id="pending">'+warningList()+'</div>')+btn('Generar documento','generate','',true)+'<p class="meta">'+(visit.lastPDF?'Documento generado':'Documento pendiente')+' · Edición '+visit.edition+'</p><div class="actions">'+btn('Compartir','share')+btn('Descargar PDF','download-pdf')+btn('Descargar paquete','export-package')+'</div>'+input({etiqueta:'Incluir paquete al compartir',tipo:'check'},'sharePackage')+details('Envíos y cambios',visit.deliveries.map(d=>'<p>'+esc(new Date(d.at).toLocaleString('es-ES'))+' · '+esc(d.channel)+'</p>').join('')+'<div class="history">'+visit.history.map(h=>'<p>'+esc(h.path)+' · '+esc(h.reason)+'</p>').join('')+'</div>'),href())}
const currentBase=()=>{const all=M.baseSketches(visit);return all.find(s=>s.id===baseId)||all[0]};
const newBaseName=()=>{const n=M.baseSketches(visit).length;return 'Croquis base'+(n?' '+(n+1):'')};
// Un croquis de ensayo que hereda un cambio de la base se vuelve a dibujar al ir a verlo o a generar el documento.
async function ensurePreviews(){const owner=visit,pending=owner.sketches.filter(s=>s.datos&&!s.previewId);if(!pending.length)return;const m=await import('../croquis/croquis.js');
 for(const s of pending){const host=document.createElement('div');host.className='solo-lector';host.setAttribute('aria-hidden','true');document.body.append(host);const drawing=m.abrirCroquis(host,{datos:s.datos,soloLectura:true});try{const id=M.uid();await DB.put('media',{id,owner:owner.id,kind:'croquis',blob:await drawing.exportarPNG({ancho:1200})});const current=owner.sketches.find(x=>x.id===s.id);if(current&&current.datos===s.datos)current.previewId=id}finally{drawing.destruir();host.remove()}}
 if(visit===owner)await flush()}
function trialSketchLink(t,name){const own=M.trialSketches(visit,t.id)[0];return own?link('Abrir croquis '+esc(name),href('editor/'+own.id)):currentBase()?btn('Hacer croquis '+name,'add-trial-sketch','data-id="'+t.id+'"'):link('Dibujar el croquis base',href('croquis'))}
const sketchCard=s=>card(M.sketchName(visit,s),(s.previewId?'<img class="sketch-preview" data-preview="'+s.previewId+'" alt="'+esc(M.sketchName(visit,s))+'">':'')+'<div class="actions">'+link('Abrir',href('editor/'+s.id))+btn('Quitar','remove-sketch','data-id="'+s.id+'" aria-label="Quitar '+esc(M.sketchName(visit,s))+'"')+'</div>');
async function sketchPage(){
 await ensurePreviews();
 const plantilla=C.ACTIVITY_TEMPLATES[visit.activity.actividad],conPlantilla=plantilla&&plantilla!=='blanco',bases=M.baseSketches(visit),names=M.trialNames(visit),sin=visit.trials.filter(t=>!M.trialSketches(visit,t.id).length),orphans=visit.sketches.filter(s=>s.trialId&&!names[s.trialId]);
 const crear=primary=>(conPlantilla?btn('Empezar con la plantilla de '+visit.activity.actividad.toLowerCase(),'add-sketch','',primary)+btn('Dibujar desde cero','add-sketch','data-blank="1"'):btn('Dibujar croquis base','add-sketch','',primary))+link('Foto del croquis en papel',href('fotos/Croquis en papel'));
 const elegir=bases.length>1&&sin.length?input({etiqueta:'Copiar de',tipo:'choice',opciones:bases.map(s=>({value:s.id,label:s.nombre||'Croquis base'}))},'base',{base:currentBase().id},'base'):'';
 frame('Croquis','<h2 class="group-title">Base</h2>'+(bases.length?bases.map(sketchCard).join('')+details('Añadir otro croquis base',crear(false)):'<p class="meta">Dibuja el local una vez. Después cada ensayo empieza con una copia.</p>'+crear(true))
 +'<h2 class="group-title">Ensayos</h2>'+(!visit.trials.length?'<p class="meta">Añade los ensayos y aquí podrás hacer el croquis de cada uno.</p>'+link('Ir a Ensayos',href('ensayos')):!bases.length?'<p class="meta">Primero hace falta el croquis base.</p>':(sin.length?elegir+'<div class="chips">'+sin.map(t=>btn('Hacer croquis '+names[t.id],'add-trial-sketch','data-id="'+t.id+'"')).join('')+'</div>':'')+'<p class="meta">Si cambias la base, el cambio pasa también a estos croquis.</p>')
 +visit.trials.flatMap(t=>M.trialSketches(visit,t.id)).concat(orphans).map(sketchCard).join(''),href());
 for(const img of document.querySelectorAll('[data-preview]')){const m=await DB.get('media',img.dataset.preview);if(m){const url=URL.createObjectURL(m.blob);urls.push(url);img.src=url}}}
const sketchSources=()=>{const codes=M.sourceCodes(visit);return visit.sources.map((s,i)=>({sigla:codes[i],nombre:s.fields.nombre})).filter(f=>f.sigla)};
async function editorPage(id){const s=visit.sketches.find(s=>s.id===id);if(!s)throw Error('Croquis no encontrado');const name=M.sketchName(visit,s),trial=visit.trials.find(t=>t.id===s.trialId);const m=await import('../croquis/croquis.js');
 document.body.dataset.inner='1';document.body.dataset.title=name;document.body.dataset.editor='1';
 $('#app').innerHTML='<main id="content"><h1 class="ttl solo-lector">'+esc(name)+'</h1><div id="editor-host"></div></main>';
 editor=m.abrirCroquis($('#editor-host'),{datos:s.datos||null,completo:true,ensayo:trial?{tipo:trial.type,emisor:trial.emisor,receptor:trial.receptor,micro:trial.fields.alturaMic}:null,fuentes:sketchSources()});
 editor.huecos.izquierda.innerHTML=link(icon('back')+'<span class="solo-lector">Volver</span>',href('croquis'),'icon-btn icon-outlined')+'<div class="editor-info"><p class="editor-name" aria-hidden="true">'+esc(s.trialId?M.trialNames(visit)[s.trialId]||'Ensayo quitado':s.nombre)+'</p><p id="save" class="editor-save" role="status"></p></div>';
 editor.huecos.derecha.innerHTML=btn('Guardar','save-sketch','',true);status();
 editor.sketchId=id;editor.onCambio(()=>{clearTimeout(editorTimer);editorTimer=setTimeout(()=>saveSketch().catch(fail),350)})}
// Un guardado detrás de otro: si se cruzaran, la base se combinaría con una versión vieja.
function saveSketch(){clearTimeout(editorTimer);editorTimer=null;const local=editor;if(!local)return sketchQueue;return sketchQueue=sketchQueue.catch(()=>{}).then(()=>storeSketch(local))}
async function storeSketch(local){if(!visit)return;const i=visit.sketches.findIndex(s=>s.id===local.sketchId);if(i<0)return;const before=visit.sketches[i].datos,datos=local.obtenerDatos();if(JSON.stringify(datos)===JSON.stringify(visit.sketches[i].datos)&&visit.sketches[i].previewId)return;const blob=await local.exportarPNG({ancho:1200}),id=M.uid();await DB.put('media',{id,owner:visit.id,kind:'croquis',blob});edit('sketches.'+i,{...visit.sketches[i],datos,previewId:id});
 if(before)for(const [j,s]of visit.sketches.entries())if(s.baseId===local.sketchId){const merged=M.mergeSketch(before,datos,s.datos);if(JSON.stringify(merged)!==JSON.stringify(s.datos))edit('sketches.'+j,{...s,datos:merged,previewId:null})}
 await flush()}
async function settingsPage(){frame('Ajustes',input(C.TECHNICIAN,'tecnico',settings,'settings')+card('Equipos habituales',C.EQUIPMENT.map(([id,label,,codes])=>input({etiqueta:label,tipo:'select',opciones:codes},'equipment.'+id,settings,'settings')).join(''))+input(C.VERIFY[0],'referencia',settings,'settings')+input(C.MEASURE[1],'tiempo',settings,'settings')+details('Fuentes típicas por actividad',C.ACTIVITIES.map((name,i)=>'<label class="field"><span class="field-box"><span class="grow"><span class="field-label">'+esc(name)+' · Una fuente por línea</span><textarea rows="3" data-activity="'+i+'">'+esc((settings.activities[name]||[]).join('\n'))+'</textarea></span></span></label>').join(''))+card('Copia de seguridad','<p class="meta">Incluye visitas, papelera, fotos, croquis y ajustes. La restauración conserva lo existente.</p>'+btn('Descargar copia','backup')+fileButton('Restaurar copia','restore'))+'<p class="caption">Versión '+C.VERSION+' · Datos locales en este dispositivo.</p>','/')}
async function render(){if(editor){await saveSketch();editor.destruir();editor=null}await flush();for(const u of urls)URL.revokeObjectURL(u);urls=[];const p=(location.hash.slice(1)||'/').split('/').filter(Boolean).map(decodeURIComponent);if(p[0]!=='visita'){visit=null;if(p[0]==='nueva')newPage();else if(p[0]==='ajustes')await settingsPage();else await home(p[0]==='papelera')}else{visit=await DB.get('visitas',p[1]);if(!visit||visit.deleted){visit=null;location.hash='/';return}if(!visit.general.tecnico&&settings.tecnico)edit('general.tecnico',settings.tecnico);switch(p[2]){case 'equipos':equipmentPage();break;case 'meteo':frame('Meteorología',fields(C.METEO,'meteo'),href());break;case 'actividad':activityPage();break;case 'ensayos':trialList();break;case 'ensayo':{const i=visit.trials.findIndex(t=>t.id===p[3]);if(i<0){location.hash=href('ensayos');break}trialPage(visit.trials[i],i);break}case 'fotos':await photosPage(p[3]);break;case 'croquis':await sketchPage();break;case 'editor':await editorPage(p[3]);break;case 'declaracion':declarationPage();break;case 'cierre':closePage();break;default:detail()}}window.scrollTo(0,0)}
function rerender(keepScroll=true){const top=window.scrollY,hash=location.hash;renderQueue=renderQueue.catch(()=>{}).then(render).then(()=>{if(keepScroll&&hash===location.hash)window.scrollTo(0,top)}).catch(fail);return renderQueue}
function syncDeclaration(){const names=M.declarationSources(visit);if(!visit.declaration.fuentes||visit.declaration.fuentes===visit.autoDeclarationSources){edit('declaration.fuentes',names)}visit.autoDeclarationSources=names}
async function change(el,choice){
 const scope=el.dataset.scope,path=el.dataset.path;let value=choice!==undefined?choice:el.type==='checkbox'?el.checked:el.value;
 if(scope==='new'){M.setAt(creating,path,value);return}
 if(scope==='photo'){await photosPage(value);return}
 if(scope==='base'){baseId=value;await rerender();return}
 if(scope==='settings'){M.setAt(settings,path,value);schedule();return}
 edit(path,value);
 if(path==='activity.actividad'){const sources=[...visit.sources];for(const name of typicalSources(value))if(!sources.some(s=>s.fields.nombre===name))sources.push(M.createSource(name));edit('sources',sources);await rerender();return}
 if(path==='general.hora'&&!visit.periodManual)edit('activity.periodo',M.period(value));
 if(path==='activity.periodo'){visit.periodManual=true}
 if(/^sources\.\d+\.fields\.(nombre|noEvaluada)$/.test(path))syncDeclaration();
 if(/^sources\.\d+\.fields\.nombre$/.test(path))M.sourceCodes(visit).forEach((code,i)=>{const box=$('[data-path="sources.'+i+'.fields.sigla"]');if(box)box.value=code});
 if(path.startsWith('activity.col')){const text=$('[data-side="'+path.slice(9)+'"] strong');if(text)text.textContent=value.trim()||'Elegir'}
 if(choice!==undefined||el.type==='checkbox')await rerender();
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
async function savedPDF(){await ensurePreviews();await flush();const blob=await generatePDF(visit),id=M.uid();await DB.put('media',{id,owner:visit.id,kind:'pdf',blob});visit.lastPDF={id,name:pdfName(visit),revision:visit.revision};await flush();return blob}
async function delivery(channel){visit.deliveries.push({at:M.now(),channel,edition:visit.edition,who:visit.general.tecnico});visit.status='enviada';visit.dirtyAfterSend=false;await flush()}
async function action(a,el){
 switch(a){
 case 'create':visit=M.createVisit(settings,creating.general);await flush();location.hash=href();break;
 case 'choose':{let value=el.dataset.value;if(el.dataset.multiple==='true'){const values=M.at(visit,el.dataset.path)||[];value=values.includes(value)?values.filter(x=>x!==value):[...values,value]}await change(el,value);break}
 case 'side':side=side===el.dataset.side?null:el.dataset.side;await rerender();$('[data-side="'+el.dataset.side+'"]')?.focus({preventScroll:true});break;
 case 'adjoin':{const here=side,was=visit.activity[here],value=was===el.dataset.value?'':el.dataset.value;edit('activity.'+here,value);if(value&&!was)side=emptySide();await rerender();$('[data-side="'+(side||here)+'"]')?.focus({preventScroll:true});break}
 case 'add-source':edit('sources',[...visit.sources,M.createSource()]);await rerender();break;
 case 'add-trial':edit('trials',[...visit.trials,M.createTrial(el.dataset.type,settings)]);await rerender();break;
 case 'add-measure':{const i=+el.dataset.index,t=visit.trials[i];edit('trials.'+i+'.measures',[...t.measures,M.createMeasure(t.measures.length,settings)]);await rerender();break}
 case 'add-pre':edit('premuestreo',[...visit.premuestreo,{}]);await rerender();break;
 case 'remove-row':{if(!confirm('¿Quitar este elemento?'))break;const path=el.dataset.path,rows=[...M.at(visit,path)],removed=rows.splice(+el.dataset.index,1)[0];edit(path,rows);if(path==='sources'){for(const [i,t]of visit.trials.entries())if(M.isNoise(t))edit('trials.'+i+'.fields.fuentes',(t.fields.fuentes||[]).filter(id=>id!==removed.id));syncDeclaration()}await rerender();break}
 case 'trash':case 'restore-visit':if(a==='trash'&&!confirm('¿Mover esta visita a la papelera?'))break;visit=await DB.get('visitas',el.dataset.id);edit('deleted',a==='trash');await flush();visit=null;await rerender();break;
 case 'clear-sign':edit('signatures.'+el.dataset.key,null);await rerender();break;
 case 'generate':{const b=await savedPDF();toast('Documento generado · '+Math.round(b.size/1024)+' KB');await rerender();break}
 case 'download-pdf':download(await savedPDF(),pdfName(visit));await delivery('Descarga PDF');await rerender();break;
 case 'export-package':await ensurePreviews();await flush();download(await visitPackage(visit),safeName(visit.general.codigo)+'_visita.zip');await delivery('Descarga paquete');await rerender();break;
 case 'share':{const files=[new File([await savedPDF()],pdfName(visit),{type:'application/pdf'})];if(visit.sharePackage)files.push(new File([await visitPackage(visit)],safeName(visit.general.codigo)+'_visita.zip',{type:'application/zip'}));if(navigator.share&&navigator.canShare?.({files})){try{await navigator.share({files,title:'Hoja in situ · '+visit.general.codigo});await delivery('Web Share API');await rerender()}catch(e){if(e.name!=='AbortError')throw e;toast('Compartir cancelado')}}else toast('Usa Descargar PDF o Descargar paquete en este dispositivo.');break}
 case 'backup':await flush();download(await backup(settings),'copia_'+M.localDate()+'.zip');break;
 case 'add-sketch':{const module=await import('../croquis/plantillas.js'),template=module.PLANTILLAS.find(p=>p.id===(!el.dataset.blank&&Object.hasOwn(C.ACTIVITY_TEMPLATES,visit.activity.actividad)?C.ACTIVITY_TEMPLATES[visit.activity.actividad]:'blanco')),s={id:M.uid(),nombre:newBaseName(),datos:structuredClone(template.datos),previewId:null};edit('sketches',[...visit.sketches,s]);await flush();location.hash=href('editor/'+s.id);break}
 case 'add-trial-sketch':{const base=currentBase(),t=visit.trials.find(t=>t.id===el.dataset.id);if(!base||!t)break;const s=M.createTrialSketch(base,t.id);edit('sketches',[...visit.sketches,s]);await flush();location.hash=href('editor/'+s.id);break}
 case 'save-sketch':await saveSketch();toast('Croquis guardado');break;
 case 'remove-sketch':if(confirm('¿Quitar este croquis?'+(visit.sketches.some(s=>s.baseId===el.dataset.id)?' Los de los ensayos se conservan.':''))){edit('sketches',visit.sketches.filter(s=>s.id!==el.dataset.id));await rerender()}break;
 case 'enlarge':{const m=await DB.get('media',visit.photos[+el.dataset.index].mediaId);if(m){const u=URL.createObjectURL(m.blob);urls.push(u);$('#viewer img').src=u;$('#viewer').showModal()}break}
 case 'close-viewer':$('#viewer').close();break;
 case 'update':await saveSketch();await flush();worker?.postMessage({type:'SKIP_WAITING'});break;
 }
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el||el.disabled)return;el.disabled=true;action(el.dataset.action,el).catch(fail).finally(()=>{if(el.isConnected)el.disabled=false})});
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.path&&!['checkbox','select-one'].includes(el.type))change(el).catch(fail);if(el.dataset.activity!==undefined){settings.activities[C.ACTIVITIES[+el.dataset.activity]]=el.value.split('\n').map(s=>s.trim()).filter(Boolean);schedule()}});
document.addEventListener('change',async e=>{const el=e.target;try{if(el.dataset.path&&['checkbox','select-one'].includes(el.type))await change(el);if(el.dataset.file&&el.files.length){const files=[...el.files];if(el.dataset.file==='photo'){const owner=visit;for(const f of files){const blob=await compressPhoto(f),id=M.uid();await DB.put('media',{id,owner:owner.id,kind:'photo',blob});edit('photos',[...visit.photos,{id:M.uid(),mediaId:id,category:el.dataset.category,caption:'',at:M.now()}]);await flush()}await rerender()}else if(el.dataset.file==='import-visit'){await flush();visit=await importVisit(files[0]);location.hash=href();toast('Visita importada')}else if(el.dataset.file==='restore'){await flush();settings=M.completeSettings(await restore(files[0]));await rerender();toast('Copia restaurada')}}}catch(e){fail(e)}finally{if(el.type==='file')el.value=''}});
window.addEventListener('hashchange',()=>{side=undefined;rerender(false)});
window.addEventListener('online',status);window.addEventListener('offline',status);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveSketch().then(flush).catch(fail)});
window.addEventListener('pagehide',()=>flush().catch(()=>{}));
async function boot(){
 settings=M.completeSettings(await DB.get('ajustes','config')||M.defaults());await DB.put('ajustes',settings);navigator.storage?.persist?.().catch(()=>{});
 if(new URL(location.href).searchParams.get('demo')==='1'&&!(await DB.all('visitas')).some(v=>v.demo)){const v=M.createVisit({...settings,tecnico:'Técnico de ejemplo'},{codigo:'AC26-DEMO'});v.demo=true;v.activity.actividad='Restaurante';v.sources=C.DEFAULT_ACTIVITIES.Restaurante.map(M.createSource);v.trials=[M.createTrial('V',settings)];await DB.put('visitas',v)}
 await rerender();
 if('serviceWorker'in navigator){const reg=await navigator.serviceWorker.register(new URL('../sw.js',import.meta.url),{scope:new URL('../',import.meta.url).pathname});const pending=w=>{worker=w;if($('#update'))$('#update').hidden=false};if(reg.waiting)pending(reg.waiting);reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)pending(w)})});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(worker)location.reload()})}
}
boot().catch(fail);
