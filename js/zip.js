// ZIP propio: store, UTF-8 y CRC32. No evalúa ni extrae rutas al disco.
const enc=new TextEncoder(),dec=new TextDecoder();
const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
const header=(length)=>{const b=new Uint8Array(length);return{b,v:new DataView(b.buffer)}};
const MAX_SIZE=512*1024*1024,MAX_ENTRIES=10000;
export function safePath(name){if(typeof name!=='string'||name.length>240||name.split('/').some(p=>!p||p.includes('..')||! /^[\p{L}\p{N}_ .-]+$/u.test(p)||/[. ]$/.test(p)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)||['__proto__','constructor','prototype'].includes(p)))throw Error('Ruta ZIP no admitida');return name}
export async function zip(files){const parts=[],central=[];let offset=0,size=0;const entries=Object.entries(files);if(entries.length>MAX_ENTRIES)throw Error("Demasiadas entradas ZIP");for(const [name,input] of entries){safePath(name);const data=input instanceof Blob?new Uint8Array(await input.arrayBuffer()):input instanceof Uint8Array?input:enc.encode(input);if(data.length>MAX_SIZE||offset+data.length>MAX_SIZE)throw Error("ZIP mayor de 512 MB");const path=enc.encode(name),crc=crc32(data);const h=header(30);h.v.setUint32(0,0x04034b50,true);h.v.setUint16(4,20,true);h.v.setUint16(6,0x800,true);h.v.setUint32(14,crc,true);h.v.setUint32(18,data.length,true);h.v.setUint32(22,data.length,true);h.v.setUint16(26,path.length,true);parts.push(h.b,path,data);const c=header(46);c.v.setUint32(0,0x02014b50,true);c.v.setUint16(4,20,true);c.v.setUint16(6,20,true);c.v.setUint16(8,0x800,true);c.v.setUint32(16,crc,true);c.v.setUint32(20,data.length,true);c.v.setUint32(24,data.length,true);c.v.setUint16(28,path.length,true);c.v.setUint32(42,offset,true);central.push(c.b,path);size+=46+path.length;offset+=30+path.length+data.length;}const end=header(22);end.v.setUint32(0,0x06054b50,true);end.v.setUint16(8,central.length/2,true);end.v.setUint16(10,central.length/2,true);end.v.setUint32(12,size,true);end.v.setUint32(16,offset,true);return new Blob([...parts,...central,end.b],{type:'application/zip'})}
export async function unzip(blob){
 if(blob.size>MAX_SIZE||blob.size<22)throw Error('Tamaño ZIP no admitido');
 const bytes=new Uint8Array(await blob.arrayBuffer()),v=new DataView(bytes.buffer),files=Object.create(null),entries=[],names=new Set();let p=0;
 const range=(p,n)=>{if(!Number.isSafeInteger(p)||p<0||n<0||p+n>bytes.length)throw Error('Offset ZIP fuera de rango')};
 const nameAt=(p,n)=>{range(p,n);return safePath(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(p,p+n)))};
 while(p+4<=bytes.length&&v.getUint32(p,true)===0x04034b50){
  range(p,30);if(entries.length>=MAX_ENTRIES)throw Error('Demasiadas entradas ZIP');
  const flags=v.getUint16(p+6,true),method=v.getUint16(p+8,true),crc=v.getUint32(p+14,true),size=v.getUint32(p+18,true),raw=v.getUint32(p+22,true),len=v.getUint16(p+26,true),extra=v.getUint16(p+28,true);
  if(method!==0||(flags&~0x800)||size!==raw||!len)throw Error('Solo se admiten paquetes ZIP store de la app');
  const start=p+30+len+extra;range(start,size);const name=nameAt(p+30,len),folded=name.toLowerCase();
  if(names.has(folded))throw Error('Entrada ZIP duplicada');names.add(folded);
  const data=bytes.subarray(start,start+size);if(crc32(data)!==crc)throw Error('CRC32 incorrecto');
  files[name]=data;entries.push({name,offset:p,flags,crc,size});p=start+size;
 }
 const centralStart=p;
 if(!entries.length)throw Error('ZIP vacío');
 for(const e of entries){
  range(p,46);if(v.getUint32(p,true)!==0x02014b50)throw Error('Directorio ZIP incompleto');
  const len=v.getUint16(p+28,true),extra=v.getUint16(p+30,true),comment=v.getUint16(p+32,true);range(p,46+len+extra+comment);
  if(nameAt(p+46,len)!==e.name||v.getUint16(p+8,true)!==e.flags||v.getUint16(p+10,true)!==0||v.getUint32(p+16,true)!==e.crc||v.getUint32(p+20,true)!==e.size||v.getUint32(p+24,true)!==e.size||v.getUint16(p+34,true)!==0||v.getUint32(p+42,true)!==e.offset||(v.getUint32(p+38,true)>>>16&0xf000)===0xa000)throw Error('Directorio ZIP incoherente');
  p+=46+len+extra+comment;
 }
 range(p,22);if(v.getUint32(p,true)!==0x06054b50||v.getUint16(p+4,true)!==0||v.getUint16(p+6,true)!==0||v.getUint16(p+8,true)!==entries.length||v.getUint16(p+10,true)!==entries.length||v.getUint32(p+12,true)!==p-centralStart||v.getUint32(p+16,true)!==centralStart||p+22+v.getUint16(p+20,true)!==bytes.length)throw Error('Final ZIP incoherente');
 return files;
}
