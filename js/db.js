const opened=new Promise((resolve,reject)=>{
 const req=indexedDB.open('labacustic-in-situ-2',1);
 req.onupgradeneeded=()=>{for(const name of ['visitas','media','ajustes'])req.result.createObjectStore(name,{keyPath:'id'});};
 req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
 req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Cierra las otras pestañas de la hoja in situ y vuelve a abrirla.'));
});
export async function get(store,id){const db=await opened;return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function all(store){const db=await opened;return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function put(store,data){return atomic([{store,data}])}
export async function atomic(entries){const db=await opened;return new Promise((resolve,reject)=>{const tx=db.transaction([...new Set(entries.map(e=>e.store))],'readwrite');for(const {store,data} of entries)tx.objectStore(store).put(data);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Guardado cancelado'))})}
export async function usage(){const e=await navigator.storage?.estimate?.();return e||{usage:0,quota:0}}
