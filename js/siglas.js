// Siglas de las fuentes de ruido, como en los croquis de los informes. El técnico puede cambiarlas.
const CONOCIDAS=[[/campana/,'CE'],[/frigorific|camaras? de frio/,'CF'],[/never/,'N'],[/aires? acondicionad|climatiza/,'AACC'],[/renovacion/,'RA'],[/publico|personas|clientes/,'P'],[/televis|^tv$/,'TV'],[/megafon/,'MG'],[/musica/,'EM'],[/compresor/,'CM'],[/elevador/,'EH'],[/extrac/,'EX'],[/maquinaria|^maquinas$/,'M']];
const SOBRAN=new Set(['a','al','con','de','del','el','en','la','las','lo','los','motor','motores','para','por','y']);
const sencillo=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
export function siglaDe(nombre){
 const s=sencillo(nombre),known=CONOCIDAS.find(([r])=>r.test(s));if(known)return known[1];
 const words=s.split(/[^a-z0-9]+/).filter(w=>w&&!SOBRAN.has(w));
 return (words.length>1?words.slice(0,3).map(w=>w[0]).join(''):(words[0]||'').slice(0,2)).toUpperCase();
}
/** Una por fuente. Dos fuentes distintas no comparten sigla, salvo que el técnico la haya escrito así. */
export function siglas(fuentes){
 const owner=new Map(),result=fuentes.map(f=>String(f.sigla??'').trim());
 fuentes.forEach((f,i)=>{if(result[i]&&!owner.has(result[i]))owner.set(result[i],sencillo(f.nombre))});
 fuentes.forEach((f,i)=>{if(result[i])return;const base=siglaDe(f.nombre),name=sencillo(f.nombre);if(!base)return;let s=base,n=2;while(owner.has(s)&&owner.get(s)!==name)s=base+n++;owner.set(s,name);result[i]=s});
 return result;
}
// Para elegir en el croquis cuando la visita aún no tiene fuentes.
export const HABITUALES=['Público','Aire acondicionado','Campana extractora','Neveras','Televisión','Equipo de música','Extractor','Compresor'].map(nombre=>({nombre,sigla:siglaDe(nombre)}));
