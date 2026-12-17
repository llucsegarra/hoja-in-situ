// Campos de recogida; las opciones no establecen criterios de validez.
export const VERSION='0.5.0', BUILD='2026-12-17', SCHEMA=2;
export const OPCIONES={desviaciones:'lista',fuenteNoEvaluada:true,datosExterior:'soloE',premuestreo:false,cobertura:false,edificacion:false};
const f=(id,etiqueta,tipo='text',opciones)=>({id,etiqueta,tipo,opciones});
const text=rows=>rows.map(([id,label,type])=>f(id,label,type));
export const TYPES={V:'Ruido interior',E:'Ruido exterior',F:'Forjado',M:'Medianera',FA:'Fachada',I:'Impacto'};
export const GENERAL=text([['codigo','Código de referencia'],['fecha','Fecha','date'],['hora','Hora','time']]);
export const EQUIPMENT=[['sonometro','Sonómetro','SN',['SN-2','SN-1','SN-8','SN-3']],['microfono','Micrófono','MIC',['MIC-9','MIC-2','MIC-12','MIC-6']],['preamplificador','Preamplificador','PRE',['PRE-7','PRE-2','PRE-1','PRE-5']],['calibrador','Calibrador','CAL',['CAL-3','CAL-2','CAL-5']],['estacion','Estación meteorológica','MTO',['MTO-06','MTO-07','MTO-01','MTO-6','MTO-1','MTO-7']],['fuente','Fuente omnidireccional','FTO',['FTO-6','FTO-7','FTO-1','FTO-3']],['directiva','Fuente directiva','FTE',['FTE-3','FTE-4','FTE-7']],['impacto','Máquina de impactos','IMP',['IMP-1']]];
export const COVERAGE=[f('cobertura','Cobertura (m)','checks',['2m','3m','4m','5m','6m','7m','8m']),f('planta','Fuente (cobertura)','checks',['planta baja,<5m','planta baja,>5m','planta 1,<5m','planta 1,>5m'])];
export const VERIFY=text([['referencia','Referencia del calibrador','decimal'],['antes','Nivel antes','decimal'],['registroAntes','Registro antes','numeric'],['despues','Nivel después','decimal'],['registroDespues','Registro después','numeric']]);
export const METEO=text([['temperatura','Temperatura (°C)','decimal'],['humedad','Humedad (%)','decimal'],['viento','Velocidad del viento (m/s)','decimal']]);
export const ACTIVITIES=['Restaurante','Bar','Pub o discoteca','Supermercado','Gimnasio','Taller','Vivienda','Otra'];
export const ACTIVITY=[f('actividad','Actividad','choice',ACTIVITIES),f('periodo','Periodo','choice',['Día','Noche']),f('horario','Horario de la actividad')];
// Cuadro de situación de la actividad, con la misma disposición que en la ficha de muestreo.
export const ADJOINING=text([['colArriba','Arriba'],['colIzquierda','Izquierda'],['colDerecha','Derecha'],['colAbajo','Abajo']]);
export const ADJOINING_OPTIONS=['Vivienda','Local','Zaguán','Calle','Patio','Garaje','Sin colindante'];
// Campos retirados en la 0.5.0: ya no se piden, pero las visitas antiguas que los llevan se siguen abriendo.
export const RETIRED={meteo:text([['direccion','Dirección del viento (°)']]),activity:text([['situacion','Situación con los colindantes','textarea'],['vivienda','Vivienda receptora'],['estancia','Estancia elegida'],['incidencias','Incidencias','textarea']]),exterior:text([['alturaFuente','Altura de la fuente (m)'],['distancia','Distancia (m)'],['nubosidad','Nubosidad'],['insolacion','Insolación']])};
export const SOURCE=text([['nombre','Fuente de ruido'],['sigla','Sigla en el croquis'],['regimen','Régimen de funcionamiento','textarea']]);
export const SOURCE_OPTIONAL=[f('noEvaluada','No se ha podido evaluar','check'),f('motivo','Motivo','textarea')];
export const PRE_ROWS=text([['punto','Punto'],['valor','Nivel (dBA)','decimal'],['registro','Registro','numeric']]);
export const BUILDING=text([['viviendas','Nº viviendas','numeric'],['ld','Ld (dBA)','decimal'],['origen','Origen del Ld'],['uso','Uso del edificio']]);
export const NOISE=[f('fuentes','Fuentes en marcha','checks'),f('recinto','Recinto')];
export const EXTERIOR=[f('alturaMic','Altura del micrófono (m)','decimal')];
export const MIC_HEIGHT='1,5';
export const MEASURE=[f('tipo','Tipo de medida','choice',['Ruido de fondo','Nivel recibido','Nivel emitido']),...text([['tiempo','Tiempo de muestra'],['registro','Número de registro','numeric'],['eventos','Eventos y observaciones','textarea']])];
export const DEVIATIONS=[['tiempos','Tiempos reducidos'],['intervalos','Intervalos reducidos'],['fondos','Fondo en otro momento o lugar'],['periodo','Otro periodo de medida'],['diferencia','Escasa diferencia con el fondo'],['correcciones','Correcciones afectadas por el fondo'],['centro','Punto en el centro del recinto']];
export const DEVIATION_FIELDS=DEVIATIONS.map(([id,label])=>f(id,label,'check'));
export const DEVIATION_FREE=[f('nota','Nota de desviaciones','textarea')];
export const ISOLATION=[f('superficie','Superficie de separación (m²)','decimal'),f('norma','Norma','choice',['EN-ISO-16283-1','EN-ISO-16283-2','EN-ISO-16283-3','EN-ISO-140-4','EN-ISO-140-5','EN-ISO-140-7']),f('procedimiento','Procedimiento','choice',['por defecto','a bajas frecuencias'])];
export const ROOM=text([['planta','Planta'],['estancia','Estancia'],['area','Área de suelo (m²)','decimal'],['altura','Altura (m)','decimal']]);
export const RECORD=[f('registro','Número de registro','numeric')];
export const RECORD_GROUPS={TX:['F1','P1','P2','P3','P4','P5','F2','P6','P7','P8','P9','P10'],RX:['FO1','P1-F1','P2-F1','P3-F1','P4-F1','P5-F1','FO2','P6-F2','P7-F2','P8-F2','P9-F2','P10-F2'],Tr:['FT1','P1','P2','P3','FT2','P4','P5','P6']};
export const DECLARATION=[...text([['nombre','NOMBRE'],['apellidos','APELLIDOS'],['dni','DNI']]),f('fueraUso','Que las fuentes de ruido listadas a continuación no se han podido evaluar por encontrarse fuera de uso. Yo, como responsable de la actividad, he sido quién ha manifestado esta circunstancia al personal técnico y me reafirmo en esta afirmación. También manifiesto que he sido informado de que el informe emitido en relación con las fuentes que se han podido evaluar solo alcanza a las fuentes evaluadas y que las fuentes que han sido declaradas como fuera de uso no estan incluidas en dicho informe.','check'),f('fuentes','FUENTES','textarea'),f('horario','Que el horario en el que se desarrolla la actividad es:','check'),f('noLocalizados','Que siguiendo las indicaciones del personal del laboratorio he contactado con todos los vecinos colindantes con el local y no ha sido posible encontrarlos a todos.','check'),f('especificarLocalizados','ESPECIFICAR (vecinos no localizados)','textarea'),f('sinAcceso','Que siguiendo las indicaciones del personal del laboratorio, he contactado con todos los vecinos colindantes con el local y algún/os vecino/s han mostrado reticencias a dar acceso al personal del laboratorio para efectuar los ensayos correspondientes.','check'),f('especificarAcceso','ESPECIFICAR (vecinos sin acceso)','textarea'),f('sinObras','Que desde la última auditoría no se ha realizado ninguna obra sustancial que afecte al aislamiento del local.','check'),f('observaciones','Otras observaciones','textarea'),f('licencia','Que en el momento de la realización de este muestreo la licencia de actividad del local, otorgada por el Ayuntamiento, se encuentra:','checks',['En Trámite','En Suspensión','Desconocido','Aprobada']),f('fechaLicencia','Fecha','date')];
export const PHOTO_GROUPS=['Fachada','Fuentes','Puntos de medida','Otras'];
export const DEFAULT_ACTIVITIES={'Restaurante':['Motor del aire acondicionado','Público','Motor de la campana extractora'],'Bar':['Público','Televisión','Aire acondicionado'],'Pub o discoteca':['Equipo de música','Público','Climatización'],'Supermercado':['Motor de las cámaras frigoríficas','Megafonía','Aires acondicionados','Renovación de aire'],'Gimnasio':['Equipo de música','Máquinas','Climatización'],'Taller':['Compresor','Maquinaria','Extractor'],'Vivienda':['Instalaciones','Electrodomésticos'],'Otra':[]};
export const ACTIVITY_TEMPLATES={'Restaurante':'restaurante','Bar':'bar','Pub o discoteca':'pub','Supermercado':'supermercado','Gimnasio':'gimnasio','Taller':'taller','Vivienda':'vivienda','Otra':'blanco'};
export const TECHNICIAN=f('tecnico','Técnico de este móvil');
export const PHOTO_FIELDS=text([['category','Grupo de fotos'],['caption','Pie de foto']]);
export const SKETCH_FIELDS=text([['nombre','Nombre del croquis']]);
export const SIGNATURE_FIELDS=text([['titular','Firma del titular']]);
// Recuento de definiciones, sin multiplicar filas, ensayos ni posiciones.
export function formSections(){return [GENERAL,[TECHNICIAN],EQUIPMENT.map(([id,label])=>f(id,label)),VERIFY,METEO,ACTIVITY,ADJOINING,SOURCE,...(OPCIONES.fuenteNoEvaluada?[SOURCE_OPTIONAL]:[]),NOISE,...(OPCIONES.datosExterior==='soloE'?[EXTERIOR]:[]),MEASURE,ISOLATION,ROOM,RECORD,...(OPCIONES.desviaciones==='lista'?[DEVIATION_FIELDS]:[]),DEVIATION_FREE,DECLARATION,PHOTO_FIELDS,SKETCH_FIELDS,SIGNATURE_FIELDS,...(OPCIONES.premuestreo?[PRE_ROWS]:[]),...(OPCIONES.cobertura?[COVERAGE]:[]),...(OPCIONES.edificacion?[BUILDING]:[])];}
export const fieldCount=()=>formSections().reduce((n,fields)=>n+fields.length,0);
export const sourceFields=()=>[...SOURCE,...(OPCIONES.fuenteNoEvaluada?SOURCE_OPTIONAL:[])];
export const noiseFields=type=>[...NOISE,...(type==='E'&&OPCIONES.datosExterior==='soloE'?EXTERIOR:[])];
export const deviationFields=()=>[...(OPCIONES.desviaciones==='lista'?DEVIATION_FIELDS:[]),...DEVIATION_FREE];
