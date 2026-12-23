// Ventas de plaza: inventario y ventas con foto. Todo corre y se guarda en el teléfono.
const $=i=>document.getElementById(i),h=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const soles=n=>(n<0?'-':'')+'S/ '+Math.abs(n).toFixed(2),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const num=v=>{const x=parseFloat(String(v??'').replace(',','.'));return isFinite(x)&&x>=0?x:null};
// La jornada cierra a las 5 a. m.: la madrugada cuenta para la noche anterior.
const diaDe=t=>{const d=new Date(t-5*36e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const nomDia=(k,l)=>{const[y,m,d]=k.split('-').map(Number);return(k===diaDe(Date.now())?'Hoy, ':'')+new Date(y,m-1,d).toLocaleDateString('es-PE',{weekday:l?'long':'short',day:'numeric',month:l?'long':'short'})};
const hora=t=>new Date(t).toLocaleTimeString('es-PE',{hour:'numeric',minute:'2-digit'});
let tAv;const avisar=(t,ms=4500)=>{clearTimeout(tAv);$('aviso').textContent=t;$('aviso').hidden=!t;if(t&&ms)tAv=setTimeout(()=>$('aviso').hidden=true,ms)};

/* ---- datos (IndexedDB) ---- */
let P={},V={},cards=[],diaSel=null;
const bd=new Promise((ok,no)=>{const r=indexedDB.open('ventas-plaza',1);r.onupgradeneeded=()=>{r.result.createObjectStore('productos',{keyPath:'id'});r.result.createObjectStore('ventas',{keyPath:'id'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function tx(modo,fn){const b=await bd;return new Promise((ok,no)=>{const t=b.transaction(['productos','ventas'],modo),r=fn(t);t.oncomplete=()=>ok(r);t.onerror=t.onabort=()=>no(t.error)})}
async function poner(c,o){(c==='ventas'?V:P)[o.id]=o;pintar();try{await tx('readwrite',t=>{t.objectStore(c).put(o)})}catch{avisar('No se pudo guardar en el teléfono. Revisa si tienes espacio libre.',0)}}
async function quitar(c,id){delete(c==='ventas'?V:P)[id];pintar();try{await tx('readwrite',t=>{t.objectStore(c).delete(id)})}catch{avisar('No se pudo borrar.',0)}}

/* ---- reconocer fotos en el teléfono ---- */
let ojoP=null;
const ojo=()=>ojoP??=(async()=>{const{ImageEmbedder}=await import('./lib/vision_bundle.mjs');const u=f=>new URL('lib/'+f,document.baseURI).href;
 return ImageEmbedder.createFromOptions({wasmLoaderPath:u('vision_wasm_internal.js'),wasmBinaryPath:u('vision_wasm_internal.wasm')},{baseOptions:{modelAssetPath:u('ojo.tflite'),delegate:'CPU'},runningMode:'IMAGE',l2Normalize:true})})().catch(e=>{ojoP=null;throw e});
function cuadro(src,w,hh,lado=480){const c=document.createElement('canvas'),s=Math.min(w,hh);c.width=c.height=lado;c.getContext('2d',{willReadFrequently:true}).drawImage(src,(w-s)/2,(hh-s)/2,s,s,0,0,lado,lado);return c}
async function abrirFoto(f){const u=URL.createObjectURL(f);try{const i=new Image;i.src=u;await i.decode();return cuadro(i,i.naturalWidth,i.naturalHeight)}finally{URL.revokeObjectURL(u)}}
const mini=c=>cuadro(c,c.width,c.height,150).toDataURL('image/jpeg',.72);
// Huella de la foto: la imagen entera y su centro, en 1 byte por valor.
async function huella(c){const e=await ojo(),o=[];
 for(const z of[1,.72]){const k=document.createElement('canvas'),s=c.width*z,d=(c.width-s)/2;k.width=k.height=224;k.getContext('2d').drawImage(c,d,d,s,s,0,0,224,224);const v=e.embed(k).embeddings[0].floatEmbedding;let n=0;for(const x of v)n+=x*x;n=Math.sqrt(n)||1;let m=0;for(const x of v)m=Math.max(m,Math.abs(x));const q=127/(m||1);for(const x of v)o.push(Math.round(x*q));}
 return Int8Array.from(o)}
function parecido(a,b){let t=0;const m=a.length/2;for(let p=0;p<2;p++){let s=0,x=0,y=0;for(let i=p*m;i<(p+1)*m;i++){s+=a[i]*b[i];x+=a[i]*a[i];y+=b[i]*b[i]}t+=s/(Math.sqrt(x*y)||1)}return t/2}
function buscar(q){return Object.values(P).filter(p=>p.huellas?.length).map(p=>{const s=p.huellas.map(x=>parecido(q,x)).sort((a,b)=>b-a);return{id:p.id,s:s.length>1?(s[0]+s[1])/2:s[0]}}).sort((a,b)=>b.s-a.s)}
const esClaro=r=>r.length>1?r[0].s>.55&&r[0].s-r[1].s>.08:r.length===1&&r[0].s>.68;
// Las 3 primeras huellas son las que enseñó el vendedor; las demás se renuevan.
function aprender(id,q,foto){const p=P[id];if(!p||!q)return;const x=[...(p.huellas||[]),q];if(x.length>14)x.splice(3,1);poner('productos',{...p,huellas:x,foto:p.foto||foto})}

/* ---- cálculos ---- */
const vendidos=()=>{const m={};for(const v of Object.values(V))m[v.pid]=(m[v.pid]||0)+v.cant;return m};
const quedan=id=>(P[id].llevo||0)-(vendidos()[id]||0);
const costoDe=v=>v.costo??P[v.pid]?.costo??null;
function resumir(vs){let t=0,g=0,c=0;const sin=new Set;for(const v of vs){t+=v.cant*v.precio;const k=costoDe(v);if(k==null)sin.add(v.nombre);else{c+=v.cant*k;g+=v.cant*(v.precio-k)}}return{t,g,c,sin:[...sin]}}
function porProducto(vs){const m={};for(const v of vs){const o=m[v.pid]??={nombre:v.nombre,cant:0,t:0,g:0,ok:true},k=costoDe(v);o.cant+=v.cant;o.t+=v.cant*v.precio;k==null?o.ok=false:o.g+=v.cant*(v.precio-k)}return Object.values(m).sort((a,b)=>b.t-a.t)}
const dias=()=>{const d={};for(const v of Object.values(V))(d[diaDe(v.at)]??=[]).push(v);return d};
const prods=()=>Object.values(P).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));

/* ---- pantallas ---- */
function pintar(){vender();inventario();ventas()}
function vender(){
 const r=resumir(Object.values(V).filter(v=>diaDe(v.at)===diaDe(Date.now()))),pl=prods(),vd=vendidos();
 $('hTotal').textContent=soles(r.t);$('hGan').textContent=soles(r.g);
 cards=cards.filter(c=>c.leyendo||c.pregunta||V[c.vid]);
 $('cards').innerHTML=cards.map(c=>{const v=V[c.vid];let x='';
  if(c.leyendo)x='<p><b>Reconociendo…</b></p>';
  else if(c.pregunta){const l=(c.todos?[...c.ops,...pl.map(p=>p.id).filter(i=>!c.ops.includes(i))]:c.ops).filter(i=>P[i]);
   x=`<p><b>${h(c.pregunta)}</b></p><div class="chips">${l.map(i=>`<button class="op" data-a="elegir" data-c="${c.id}" data-p="${i}">${P[i].foto?`<img src="${h(P[i].foto)}" alt="">`:''}${h(P[i].nombre)}</button>`).join('')}${!c.todos&&pl.length>l.length?`<button data-a="todos" data-c="${c.id}">Es otro</button>`:''}<button data-a="crear" data-c="${c.id}">Producto nuevo</button><button class="txt" data-a="soltar" data-c="${c.id}">Descartar</button></div>`}
  else if(v){const q=P[v.pid]?P[v.pid].llevo-(vd[v.pid]||0):null;
   x=`<p class="s">Venta guardada, ${h(hora(v.at))}</p><div class="it"><b>${h(v.nombre)}</b><span class="step"><button data-a="menos" data-c="${c.id}" aria-label="Quitar uno">−</button><span class="num">${v.cant}</span><button data-a="mas" data-c="${c.id}" aria-label="Sumar uno">+</button></span></div><p class="${q!=null&&q<=3?'ojo':'s'}">${soles(v.cant*v.precio)}${q==null?'':q<0?'. Vendiste más de los que anotaste':q===0?'. Se acabó':'. Quedan '+q}</p><div class="chips">${c.q?`<button data-a="noera" data-c="${c.id}">No era este</button>`:''}<button data-a="editarV" data-v="${v.id}">Precio</button><button data-a="deshacer" data-c="${c.id}">Deshacer</button></div>`}
  return`<div class="card ${c.foto?'':'nf'}">${c.foto?`<img src="${h(c.foto)}" alt="Foto de la venta">`:''}<div>${x}</div></div>`}).join('');
 $('rapido').innerHTML=pl.length?`<h2 style="font-size:20px">Vender sin foto</h2><div class="chips">${pl.map(p=>`<button class="rap ${p.foto?'':'nf'}" data-a="tocar" data-p="${p.id}">${p.foto?`<img src="${h(p.foto)}" alt="">`:''}${h(p.nombre)}</button>`).join('')}</div>`
 :'<div class="vacio"><h2>Primero agrega lo que vendes</h2><p>Por cada producto: 3 fotos, cuántos llevas, cuánto te costó y a cuánto lo vendes.</p><button class="pri" data-a="nuevo">Agregar mi primer producto</button></div>';
}
function inventario(){
 const pl=prods(),vd=vendidos(),q=$('busca').value.trim().toLowerCase();$('busca').hidden=pl.length<9;
 let L=0,D=0;for(const p of pl){L+=p.llevo||0;D+=vd[p.id]||0}
 $('invSum').innerHTML=pl.length?`<div class="tres"><div><p class="num">${L}</p><p class="s">Llevaste</p></div><div><p class="num">${D}</p><p class="s">Vendiste</p></div><div><p class="num">${L-D}</p><p class="s">Te quedan</p></div></div>`:'';
 $('lista').innerHTML=pl.length?pl.filter(p=>p.nombre.toLowerCase().includes(q)).map(p=>{const v=vd[p.id]||0,r=p.llevo-v,f=p.huellas?.length||0;
  return`<button class="prod ${r<=3?'baja':''}" data-a="editar" data-p="${p.id}">${p.foto?`<img src="${h(p.foto)}" alt="">`:'<span class="sf">Sin foto</span>'}<span><b>${h(p.nombre)}</b><span class="barra"><i style="width:${p.llevo?Math.max(0,Math.min(100,r/p.llevo*100)):0}%"></i></span><span class="s">Llevaste ${p.llevo}, vendiste ${v}<br>${p.precio==null?'<span class="ojo">Falta el precio</span>':'A '+soles(p.precio)+(p.costo==null?'. <span class="ojo">Falta el costo</span>':', ganas '+soles(p.precio-p.costo))}${f<3?`<br><span class="ojo">${f?'Agrega '+(3-f)+(f===2?' foto más':' fotos más'):'Tómale 3 fotos para reconocerlo'}</span>`:''}</span></span><span class="q"><span class="num">${r}</span><small>${r<0?'revisa':r===0?'se acabó':r<=3?'quedan pocos':'quedan'}</small></span></button>`}).join('')||'<p class="s" style="padding:16px 0">Nada con ese nombre.</p>'
 :'<div class="vacio"><p>Aquí verás cada producto con su foto y cuántos te quedan.</p></div>';
}
function ventas(){
 const d=dias(),ks=Object.keys(d).sort().reverse();$('bRes').hidden=!ks.length;
 if(!ks.length){$('dias').innerHTML='<div class="vacio"><p>Cuando vendas algo, aquí verás cuánto hiciste cada día.</p></div>';$('detalle').innerHTML='';return}
 if(!d[diaSel])diaSel=ks[0];const R=Object.fromEntries(ks.map(k=>[k,resumir(d[k])])),mx=Math.max(1,...ks.map(k=>R[k].t));
 $('dias').innerHTML=ks.map(k=>`<button class="dia" data-a="dia" data-d="${k}" aria-pressed="${k===diaSel}"><b>${h(nomDia(k))}</b><b>${soles(R[k].t)}</b><i style="width:${R[k].t/mx*100}%"></i></button>`).join('')+'<p class="s">Lo vendido hasta las 5 a. m. cuenta para la noche anterior.</p>';
 const vs=d[diaSel].sort((a,b)=>b.at-a.at),r=R[diaSel];
 $('detalle').innerHTML=`<h2>${h(nomDia(diaSel,1))}</h2><div class="sum"><div><p class="s">Vendiste</p><p class="num">${soles(r.t)}</p></div><div><p class="s">Te costó</p><p class="num">${soles(r.c)}</p></div><div><p class="s">Ganaste</p><p class="num ojo">${soles(r.g)}</p></div></div>${r.sin.length?`<p class="ojo">La ganancia no cuenta ${h(r.sin.join(', '))}: falta su costo.</p>`:''}
 <table><thead><tr><th>Producto</th><th>Cant.</th><th>Vendiste</th><th>Ganaste</th></tr></thead><tbody>${porProducto(vs).map(o=>`<tr><td>${h(o.nombre)}</td><td>${o.cant}</td><td>${o.t.toFixed(2)}</td><td>${o.ok?o.g.toFixed(2):'?'}</td></tr>`).join('')}</tbody></table><h2 style="font-size:20px">${vs.length===1?'1 venta':vs.length+' ventas'}</h2>${vs.map(v=>`<button class="venta" data-a="editarV" data-v="${v.id}"><span class="s">${h(hora(v.at))}</span><span>${v.cant} ${h(v.nombre)}</span><b>${soles(v.cant*v.precio)}</b></button>`).join('')}`;
}

/* ---- vender ---- */
function anotar(c,pid){
 const hacer=()=>{const p=P[pid];c.pregunta='';c.todos=false;const v=V[c.vid];c.vid??=uid();
  const l=cards.filter(x=>x!==c&&!x.pregunta&&!x.leyendo);for(const x of l.slice(2))cards=cards.filter(y=>y!==x);
  navigator.vibrate?.(60);poner('ventas',{id:c.vid,at:v?.at||Date.now(),pid,nombre:p.nombre,cant:v?.cant||1,precio:p.precio,costo:p.costo??null})};
 P[pid].precio==null?formProd(pid,{},hacer):hacer()}
async function vendida(lienzo){
 const c={id:uid(),foto:mini(lienzo),leyendo:true,ops:[]};cards.unshift(c);vender();
 const lento=setTimeout(()=>avisar('Preparando el reconocedor. La primera vez descarga unos 10 MB.',0),2500);
 try{c.q=await huella(lienzo);const r=buscar(c.q);c.leyendo=false;c.ops=r.slice(0,3).map(x=>x.id);
  if(esClaro(r))anotar(c,r[0].id);else{c.pregunta=r.length?'¿Cuál se vendió?':'Todavía no conozco este producto. ¿Cuál es?';if(!r.length)c.todos=true;vender()}
 }catch{c.leyendo=false;c.pregunta='No pude reconocer la foto. ¿Cuál se vendió?';c.todos=true;vender()}
 clearTimeout(lento);avisar('');
}
let flujo=null,quiereCam=false;
async function abrirCam(){quiereCam=true;if(flujo)return;
 try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false});
  if(!quiereCam||flujo)return s.getTracks().forEach(t=>t.stop());flujo=s;const v=$('video');v.srcObject=s;v.hidden=$('disparo').hidden=false;$('abrir').hidden=true;await v.play().catch(()=>{});s.getVideoTracks()[0].onended=cerrarCam;ojo().catch(()=>{})
 }catch(e){quiereCam=false;avisar(e.name==='NotAllowedError'?'La cámara está bloqueada. Dale permiso en el navegador, o toca "Usar otra foto".':'No pude abrir la cámara. Toca "Usar otra foto".',8000)}}
function cerrarCam(){flujo?.getTracks().forEach(t=>t.stop());flujo=null;$('video').srcObject=null;$('video').hidden=$('disparo').hidden=true;$('abrir').hidden=false}
const camSegunVista=()=>{const ver=!document.hidden&&!$('v-vender').hidden&&!$('dlg').open;if(!ver)cerrarCam();else if(quiereCam)abrirCam()};
document.addEventListener('visibilitychange',camSegunVista);

/* ---- formularios ---- */
const D=$('dlg');let alGuardar=null;
function abrir(html,fn){D.innerHTML=html;alGuardar=fn;if(!D.open)D.showModal();D.scrollTop=0;camSegunVista()}
D.addEventListener('submit',e=>{e.preventDefault();alGuardar?.(e.submitter)});D.addEventListener('close',()=>{if(!D.open){alGuardar=null;camSegunVista()}});
let fx=[];// fotos nuevas del formulario: {foto,q}
function formProd(id,ini={},luego){
 const p=id?P[id]:ini,q=id?quedan(id):'';fx=ini.fx||[];const ya=p.huellas?.length||0;
 abrir(`<form><h2>${id?h(p.nombre):'Agregar producto'}</h2>
 <div><p style="font-weight:600">Fotos para reconocerlo</p><p class="s" id="fMsg"></p><div class="fotos" id="fV" style="margin:8px 0"></div><div class="chips" style="margin:0"><label class="btn"><input class="file" type="file" id="fC" accept="image/*" capture="environment"><span>Tomar foto</span></label><label class="btn"><input class="file" type="file" id="fG" accept="image/*" multiple><span>De mi galería</span></label></div></div>
 <label>¿Qué es?<input id="fN" value="${h(p.nombre)}" maxlength="60" autocomplete="off" placeholder="Vino Borgoña"></label>
 ${id?`<div class="dos"><label>¿Cuántos te quedan?<input id="fQ" inputmode="numeric" autocomplete="off" value="${q}"></label><label>¿Llegaron más?<input id="fM" inputmode="numeric" autocomplete="off" placeholder="0"></label></div>`:'<label>¿Cuántos llevas para vender?<input id="fQ" inputmode="numeric" autocomplete="off" placeholder="12"></label>'}
 <div class="dos"><label>¿Cuánto te costó? (S/)<input id="fK" inputmode="decimal" autocomplete="off" value="${p.costo==null?'':+p.costo.toFixed(2)}"></label><label><span class="s">Ese monto es por</span><select id="fU"><option value="1">cada uno</option>${id?'':'<option value="t">todos juntos</option>'}</select></label></div>
 <label>¿A cuánto vendes cada uno? (S/)<input id="fP" inputmode="decimal" autocomplete="off" value="${p.precio??''}"></label>
 <p id="fR" class="ojo"></p><p class="err" id="fE" role="alert"></p>
 <div class="fin">${id?`<button type="button" class="txt izq" data-a="borrarP" data-p="${id}">Borrar</button>`:''}<button type="button" data-a="cerrar">Cancelar</button>${id||luego?'':'<button value="otro">Guardar y agregar otro</button>'}<button class="pri">Guardar</button></div></form>`,b=>{
  const nombre=$('fN').value.trim(),n=num($('fQ').value),precio=num($('fP').value),bruto=num($('fK').value),E=t=>$('fE').textContent=t;
  if(!nombre)return E('Escribe qué es.');if(n==null&&!(id&&q<0))return E('Pon cuántos hay.');if(precio==null)return E('Pon a cuánto lo vendes.');
  if($('fK').value.trim()&&bruto==null)return E('Revisa el costo: solo números.');if($('fU').value==='t'&&bruto!=null&&!n)return E('Para repartir el costo, pon cuántos llevas.');
  const costo=bruto==null?null:$('fU').value==='t'?bruto/n:id&&p.costo!=null&&bruto===+p.costo.toFixed(2)?p.costo:bruto,nid=id||uid();
  const llevo=id?($('fQ').value.trim()===String(q)?p.llevo:Math.round(n??0)+(vendidos()[id]||0))+Math.round(num($('fM').value)||0):Math.round(n);
  const o={id:nid,nombre,llevo,precio,costo,foto:p.foto||fx[0]?.foto||null,huellas:[...(p.huellas||[]),...fx.map(x=>x.q)].slice(0,14)};
  D.close();poner('productos',o);luego?.(nid);if(b?.value==='otro'){avisar(nombre+' guardado.',2500);formProd()}});
 const ver=()=>{if(!$('fV'))return;const t=ya+fx.length;$('fMsg').textContent=t>=3?'Listo, ya lo puedo reconocer.':`Llevas ${t} de 3. Tómalas de cerca y desde distintos lados.`;$('fV').innerHTML=(ya&&p.foto?`<img src="${h(p.foto)}" alt="Foto guardada">`:'')+fx.map(x=>`<img src="${h(x.foto)}" alt="Foto nueva">`).join('')};
 const mio=fx,sumar=async fs=>{for(const f of [...fs].slice(0,8)){if(!$('fMsg'))return;$('fMsg').textContent='Guardando la foto…';try{const c=await abrirFoto(f);mio.push({foto:mini(c),q:await huella(c)});if(mio!==fx)return;ver()}catch{if($('fE'))$('fE').textContent='No pude leer esa foto. Prueba otra vez con internet: la primera vez descarga el reconocedor.';ver()}}};
 for(const i of['fC','fG'])$(i).onchange=e=>{const fs=[...e.target.files];e.target.value='';sumar(fs)};
 const gan=()=>{const n=num($('fQ').value),k=num($('fK').value),pr=num($('fP').value);const c=k==null?null:$('fU').value==='t'?(n?k/n:null):k;$('fR').textContent=c!=null&&pr!=null?(pr>=c?`Ganas ${soles(pr-c)} en cada uno.`:`Pierdes ${soles(c-pr)} en cada uno.`):''};
 D.firstElementChild.oninput=gan;ver();gan()}
function formVenta(id){const v=V[id];if(!v)return;abrir(`<form><h2>${h(v.nombre)}</h2><p class="s">Venta de las ${h(hora(v.at))}</p><div class="dos"><label>¿Cuántos?<input id="vC" inputmode="numeric" autocomplete="off" value="${v.cant}"></label><label>Precio de cada uno<input id="vP" inputmode="decimal" autocomplete="off" value="${v.precio}"></label></div><p class="err" id="fE" role="alert"></p><div class="fin"><button type="button" class="txt izq" data-a="borrarV" data-v="${id}">Borrar venta</button><button type="button" data-a="cerrar">Cancelar</button><button class="pri">Guardar</button></div></form>`,()=>{const n=Math.round(num($('vC').value)||0),p=num($('vP').value);if(!n||p==null)return $('fE').textContent='Revisa los números.';D.close();poner('ventas',{...v,cant:n,precio:p})})}

/* ---- copias ---- */
const a64=u=>{let s='';for(const x of new Uint8Array(u.buffer))s+=String.fromCharCode(x);return btoa(s)},de64=s=>Int8Array.from(atob(s),c=>c.charCodeAt(0)<<24>>24);
async function entregar(texto,nombre,tipo){const f=new File([texto],nombre,{type:tipo});
 try{if(navigator.canShare?.({files:[f]})&&/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent))return await navigator.share({files:[f]})}catch(e){if(e.name==='AbortError')return}
 const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=nombre;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9e3);avisar('Copia guardada en tus descargas.')}
async function restaurar(f){try{const d=JSON.parse(await f.text());if(d.app!=='ventas-plaza'||!Array.isArray(d.productos)||!Array.isArray(d.ventas))throw 0;
  const lim=x=>/^[\w-]+$/.test(x?.id),ps=d.productos.filter(lim).map(p=>({id:p.id,nombre:String(p.nombre),llevo:Number(p.llevo)||0,precio:num(p.precio),costo:p.costo==null?null:num(p.costo),foto:/^data:image\/jpeg;base64,/.test(p.foto)?p.foto:null,huellas:(p.huellas||[]).map(de64)})),vs=d.ventas.filter(x=>lim(x)&&lim({id:x.pid})).map(v=>({id:v.id,at:Number(v.at),pid:v.pid,nombre:String(v.nombre),cant:Number(v.cant)||0,precio:num(v.precio)||0,costo:v.costo==null?null:num(v.costo)}));
  abrir(`<form><h2>Recuperar copia</h2><p>La copia tiene ${ps.length} productos y ${vs.length} ventas. Va a reemplazar lo que hay ahora en este teléfono.</p><div class="fin"><button type="button" data-a="cerrar">Cancelar</button><button class="pri">Reemplazar</button></div></form>`,async()=>{D.close();try{await tx('readwrite',t=>{for(const[c,l]of[['productos',ps],['ventas',vs]]){const s=t.objectStore(c);s.clear();l.forEach(x=>s.put(x))}});await cargar();avisar('Copia recuperada.')}catch{avisar('No se pudo recuperar la copia.',0)}})
 }catch{avisar('Ese archivo no es una copia de esta app.')}}

/* ---- acciones ---- */
const seguro=el=>{if(el.dataset.si)return true;el.dataset.si=1;el.textContent='¿Seguro? Toca otra vez';return false};
const cambia=(c,n)=>{const v=V[c.vid];if(v.cant+n>0)poner('ventas',{...v,cant:v.cant+n})};
const A={abrirCam,disparar(){const v=$('video');if(v.videoWidth)vendida(cuadro(v,v.videoWidth,v.videoHeight))},nuevo(){formProd()},cerrar(){D.close()},editar(b){formProd(b.p)},editarV(b){formVenta(b.v)},
 dia(b){diaSel=b.d;ventas()},tocar(b){const c={id:uid(),ops:[]};const p=P[b.p];if(p.precio!=null)cards.unshift(c);else return formProd(b.p,{},()=>{cards.unshift(c);anotar(c,b.p)});anotar(c,b.p);$('cards').scrollIntoView({behavior:'smooth',block:'center'})},
 mas(b,c){cambia(c,1)},menos(b,c){cambia(c,-1)},deshacer(b,c){quitar('ventas',c.vid)},soltar(b,c){const v=c.vid;cards=cards.filter(x=>x!==c);v?quitar('ventas',v):vender()},
 noera(b,c){c.pregunta='¿Cuál era?';c.ops=c.ops.filter(i=>i!==V[c.vid]?.pid);c.todos=!c.ops.length;vender()},todos(b,c){c.todos=true;vender()},
 elegir(b,c){anotar(c,b.p);aprender(b.p,c.q,c.foto)},crear(b,c){formProd(null,{fx:c.q?[{foto:c.foto,q:c.q}]:[]},id=>anotar(c,id))},
 borrarP(b,_,el){if(seguro(el)){D.close();quitar('productos',b.p)}},borrarV(b,_,el){if(seguro(el)){D.close();quitar('ventas',b.v)}},
 copia(){entregar(JSON.stringify({app:'ventas-plaza',fecha:new Date().toISOString(),productos:Object.values(P).map(p=>({...p,huellas:(p.huellas||[]).map(a64)})),ventas:Object.values(V)}),'ventas-plaza-'+diaDe(Date.now())+'.json','application/json')},
 async resumen(b,_,el){const vs=dias()[diaSel],r=resumir(vs),t=`Ventas ${nomDia(diaSel,1).replace('Hoy, ','')}\n`+porProducto(vs).map(o=>`${o.cant} ${o.nombre}: ${soles(o.t)}`).join('\n')+`\n\nVendido: ${soles(r.t)}\nCosto: ${soles(r.c)}\nGanancia: ${soles(r.g)}`+(r.sin.length?`\n(sin contar ${r.sin.join(', ')}: falta su costo)`:'');
  try{if(navigator.share&&/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent))await navigator.share({text:t});else{await navigator.clipboard.writeText(t);avisar('Resumen copiado.')}}catch(e){if(e.name!=='AbortError')avisar('No se pudo compartir.')}}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const c=b.dataset.c&&cards.find(x=>x.id===b.dataset.c);if(b.dataset.c&&!c)return;A[b.dataset.a](b.dataset,c,b)});
$('galeria').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)try{vendida(await abrirFoto(f))}catch{avisar('No pude abrir esa foto.')}};
$('restaura').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)restaurar(f)};$('busca').oninput=inventario;
function ruta(){const l=['vender','inventario','ventas'],r=l.includes(location.hash.slice(1))?location.hash.slice(1):'vender';for(const s of l)$('v-'+s).hidden=s!==r;document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+r?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));scrollTo(0,0);camSegunVista()}
addEventListener('hashchange',ruta);

async function cargar(){const g=await tx('readonly',t=>({p:t.objectStore('productos').getAll(),v:t.objectStore('ventas').getAll()}));P=Object.fromEntries(g.p.result.map(x=>[x.id,x]));V=Object.fromEntries(g.v.result.map(x=>[x.id,x]));pintar()}
ruta();cargar().catch(()=>avisar('Este navegador no deja guardar datos. Ábrela fuera del modo privado.',0));
navigator.storage?.persist?.().catch(()=>{});
navigator.serviceWorker?.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>ojo()).catch(()=>{});
