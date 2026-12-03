/* PROSTOCK: módulos de operación. La autorización definitiva reside en RLS y RPC. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const db = () => window.supabaseClient;
const money = value => Number(value).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
const val = id => $(id).value.trim();
const optional = id => val(id) || null;
const integer = (id,min=0) => {
 const n=Number(val(id)); if(!val(id)||!Number.isSafeInteger(n)||n<min||n>2147483647) throw Error('Cantidad inválida'); return n;
};
const price = id => {const n=Number(val(id));if(!val(id)||!Number.isFinite(n)||n<0||n>99999999.99)throw Error('Precio inválido');return n;};
const required = id => {const x=val(id);if(!x)throw Error('Completa los campos obligatorios');return x;};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const btn=(text,fn)=>{const e=node('button',text,'px-3 py-2 rounded-lg border border-stone-300 text-sm font-semibold hover:bg-stone-200 disabled:opacity-50');e.type='button';e.addEventListener('click',fn);return e;};
const unwrap=({data,error})=>{if(error)throw error;return data;};
const message=e=>e?.message||'No se pudo completar la operación';
const notify=e=>alert(message(e));
const state={role:null,uid:null,epoch:0,products:[],categories:[],suppliers:[],clients:[],sales:[],movements:[],charts:[],editing:{},saleRequest:null};
const admin=()=>state.role==='ADMIN';
const staff=()=>['ADMIN','EMPLEADO'].includes(state.role);
const guard=(onlyAdmin=false)=>{if(!staff()||(onlyAdmin&&!admin()))throw Error('No tienes permiso para esta operación');};
const section=n=>document.querySelector('#seccion-'+n+' > div');
const select=(id,rows,placeholder,label)=>{const el=$(id);el.replaceChildren(new Option(placeholder,''));for(const r of rows)el.add(new Option(label(r),String(r.id)));};
async function all(table,columns='*'){
 const rows=[];for(let offset=0;;offset+=500){const batch=unwrap(await db().from(table).select(columns).order('id').range(offset,offset+499));rows.push(...batch);if(batch.length<500)return rows;}
}
function table(sectionName,headers,rows,actions){
 const root=section(sectionName);root.replaceChildren();
 if(actions?.length){const bar=node('div',undefined,'flex flex-wrap gap-2 mb-4');bar.append(...actions);root.append(bar);}
 if(!rows.length){root.append(node('p','No hay registros.','py-8 text-center text-stone-600'));return;}
 const wrap=node('div',undefined,'overflow-x-auto');const t=node('table',undefined,'w-full text-left text-sm text-stone-800');
 const head=node('thead',undefined,'bg-stone-200/60');const hr=node('tr');
 for(const h of headers){const th=node('th',h,'px-4 py-3');th.scope='col';hr.append(th);}head.append(hr);t.append(head);
 const body=node('tbody',undefined,'divide-y divide-stone-200');
 for(const row of rows){const tr=node('tr');for(const value of row){const td=node('td',undefined,'px-4 py-3');if(Array.isArray(value)){td.classList.add('space-x-2');td.append(...value);}else td.textContent=value??'—';tr.append(td);}body.append(tr);}
 t.append(body);wrap.append(t);root.append(wrap);
}
function open(kind){$('modal-'+kind).classList.remove('hidden');$('modal-'+kind).classList.add('flex');}
function close(kind){$('modal-'+kind).classList.remove('flex');$('modal-'+kind).classList.add('hidden');}
function fill(fields,row){for(const [id,key] of Object.entries(fields))$(id).value=row?.[key]??'';}
const prodFields={'prod-nombre':'nombre','prod-sku':'codigo','prod-categoria':'categoria_id','prod-stock-min':'stock_minimo','prod-precio':'precio_venta'};
const provFields={'prov-nombre':'nombre','prov-contacto':'contacto','prov-tel':'telefono','prov-email':'email'};
const cliFields={'cli-nombre':'nombre','cli-tel':'telefono','cli-email':'correo','cli-direccion':'direccion'};
function start(kind,row){
 try{guard(kind!=='cliente');$('form-'+kind).reset();state.editing[kind]=row?.id??null;
 if(kind==='producto'){
  select('prod-categoria',state.categories.filter(x=>x.activo||x.id===row?.categoria_id),'Sin categoría',x=>x.nombre);
  fill(prodFields,row);$('prod-stock').value=row?.stock??0;
 }else fill(kind==='cliente'?cliFields:provFields,row);
 open(kind);}catch(e){notify(e);}
}
async function save(tableName,id,payload){guard(tableName!=='clientes');let q=db().from(tableName);q=id===null?q.insert(payload):q.update(payload).eq('id',id);const rows=unwrap(await q.select('id'));if(rows.length!==1)throw Error('No se guardó el registro; revisa tus permisos');}
async function deactivate(tableName,row){
 try{guard(true);if(!confirm('¿Dar de baja '+row.nombre+'? Se conservará su historial.'))return;
 await save(tableName,row.id,{activo:false});await refresh();}catch(e){notify(e);}
}
async function move(row){
 try{guard();if(!row.activo)throw Error('Producto inactivo');
 const tipo=prompt('Tipo de movimiento: ENTRADA o SALIDA','ENTRADA')?.trim().toUpperCase();if(!tipo)return;
 if(!['ENTRADA','SALIDA'].includes(tipo))throw Error('Tipo de movimiento inválido');
 const raw=prompt('Cantidad entera mayor a cero','1');if(raw===null)return;const n=Number(raw);
 if(!Number.isSafeInteger(n)||n<=0||n>2147483647)throw Error('Cantidad inválida');
 const motivo=prompt('Motivo del movimiento','Ajuste de inventario');if(motivo===null)return;
 if(!confirm(tipo+' de '+n+' unidades de '+row.nombre+'?'))return;
 unwrap(await db().rpc('registrar_movimiento',{p_producto_id:row.id,p_tipo:tipo,p_cantidad:n,p_motivo:motivo,p_proveedor_id:null}));await refresh();
 }catch(e){notify(e);}
}
function saleStart(){
 try{guard();$('form-venta').reset();select('venta-cliente',state.clients.filter(x=>x.activo),'Cliente Mostrador (Público General)',x=>x.nombre);
 select('venta-producto',state.products.filter(x=>x.activo&&x.stock>0),'Seleccione un producto',x=>x.nombre+' — '+money(x.precio_venta)+' ('+x.stock+' disponibles)');
 $('venta-cantidad').value=1;state.saleRequest=null;saleTotal();open('venta');}catch(e){notify(e);}
}
function saleTotal(){const p=state.products.find(x=>String(x.id)===$('venta-producto').value);$('venta-total').textContent=money((p?.precio_venta??0)*Math.max(0,Number($('venta-cantidad').value)||0));if(p)$('venta-cantidad').max=p.stock;else $('venta-cantidad').removeAttribute('max');}
function render(){
 const cats=new Map(state.categories.map(x=>[x.id,x.nombre]));
 const clients=new Map(state.clients.map(x=>[x.id,x.nombre]));
 const products=state.products.filter(x=>x.activo);
 const search=node('input',undefined,'border rounded-lg px-3 py-2 text-sm');search.type='search';search.placeholder='Buscar nombre o SKU';search.setAttribute('aria-label','Buscar productos');
 const productRows=()=>state.products.filter(x=>[x.nombre,x.codigo].some(v=>String(v).toLowerCase().includes(search.value.toLowerCase()))).map(x=>[x.nombre,x.codigo,cats.get(x.categoria_id)||'Sin categoría',String(x.stock)+(x.stock<=x.stock_minimo?' · Bajo':''),money(x.precio_venta),x.activo?'Activo':'Inactivo',[...(admin()?[btn('Editar',()=>start('producto',x)),x.activo?btn('Dar de baja',()=>deactivate('productos',x)):btn('Reactivar',async()=>{try{await save('productos',x.id,{activo:true});await refresh();}catch(e){notify(e);}})]:[]),...(x.activo?[btn('Movimiento',()=>move(x))]:[])]]);
 const showProducts=()=>table('productos',['Producto','SKU','Categoría','Stock','Precio','Estado','Acciones'],productRows(),[...(admin()?[btn('Nuevo producto',()=>start('producto'))]:[]),search]);
 search.addEventListener('input',()=>{const caret=search.selectionStart;showProducts();search.focus();try{search.setSelectionRange(caret,caret);}catch{}});showProducts();
 table('proveedores',['Proveedor','Contacto','Teléfono','Correo','Estado','Acciones'],state.suppliers.map(x=>[x.nombre,x.contacto,x.telefono,x.email,x.activo?'Activo':'Inactivo',admin()?[btn('Editar',()=>start('proveedor',x)),x.activo?btn('Dar de baja',()=>deactivate('proveedores',x)):btn('Reactivar',async()=>{try{await save('proveedores',x.id,{activo:true});await refresh();}catch(e){notify(e);}})]:[]]),admin()?[btn('Nuevo proveedor',()=>start('proveedor'))]:[]);
 table('clientes',['Cliente','Teléfono','Correo','Dirección','Estado','Acciones'],state.clients.map(x=>[x.nombre,x.telefono,x.correo,x.direccion,x.activo?'Activo':'Inactivo',x.activo?[btn('Editar',()=>start('cliente',x))]:[]]),[btn('Nuevo cliente',()=>start('cliente'))]);
 table('ventas',['Folio','Cliente','Fecha','Método','Total','Estado'],state.sales.slice().reverse().map(x=>[String(x.id),clients.get(x.cliente_id)||'Mostrador',new Date(x.created_at).toLocaleString('es-MX'),x.metodo_pago,money(x.total),x.estado]),[btn('Registrar venta',saleStart)]);
 table('reportes',['Producto','Tipo','Cantidad','Motivo','Fecha'],state.movements.slice().reverse().map(x=>[state.products.find(p=>p.id===x.producto_id)?.nombre||String(x.producto_id),x.tipo,String(x.cantidad),x.motivo,new Date(x.created_at).toLocaleString('es-MX')]),[]);
 const now=new Date();const month=x=>{const d=new Date(x.created_at);return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear();};
 const completed=state.sales.filter(x=>x.estado==='COMPLETADA');
 const metrics=document.querySelectorAll('#seccion-inicio h3');[products.length,products.filter(x=>x.stock<=x.stock_minimo).length,money(completed.filter(month).reduce((a,x)=>a+Number(x.total),0)),state.clients.filter(x=>x.activo).length].forEach((v,i)=>{if(metrics[i])metrics[i].textContent=v;});
 for(const chart of state.charts)chart.destroy();state.charts=[];
 if(window.Chart){
 const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return d;});
 const key=d=>d.toLocaleDateString('es-MX');
 state.charts.push(new Chart($('chart-ventas'),{type:'line',data:{labels:days.map(key),datasets:[{label:'Ventas (MXN)',data:days.map(d=>completed.filter(x=>key(new Date(x.created_at))===key(d)).reduce((a,x)=>a+Number(x.total),0)),borderColor:'#4f46e5',tension:.3}]}}));
 const groups=new Map();for(const p of products){const n=cats.get(p.categoria_id)||'Sin categoría';groups.set(n,(groups.get(n)||0)+1);}
 state.charts.push(new Chart($('chart-categorias'),{type:'doughnut',data:{labels:[...groups.keys()],datasets:[{data:[...groups.values()],backgroundColor:['#4f46e5','#047857','#b45309','#0e7490','#be185d','#78716c']}]}}));
 }
}
async function refresh(){
 const epoch=state.epoch;const result=await Promise.all([
 all('productos','id,codigo,nombre,categoria_id,stock,stock_minimo,precio_venta,activo'),
 all('categorias','id,nombre,activo'),all('proveedores','id,nombre,contacto,telefono,email,activo'),
 all('clientes','id,nombre,telefono,correo,direccion,activo'),all('ventas','id,cliente_id,total,metodo_pago,estado,created_at'),
 all('movimientos_inventario','id,producto_id,tipo,cantidad,motivo,created_at')
 ]);if(epoch!==state.epoch)return;[state.products,state.categories,state.suppliers,state.clients,state.sales,state.movements]=result;render();
}
function clear(){state.epoch++;state.role=null;state.uid=null;state.editing={};state.saleRequest=null;for(const k of ['products','categories','suppliers','clients','sales','movements'])state[k]=[];for(const c of state.charts)c.destroy();state.charts=[];for(const k of ['productos','proveedores','clientes','ventas','reportes'])section(k)?.replaceChildren();for(const k of ['producto','proveedor','cliente','venta'])close(k);for(const h of document.querySelectorAll('#seccion-inicio h3'))h.textContent='—';$('user-role').textContent='';document.querySelectorAll('[onclick="abrirModalProducto()"]').forEach(b=>b.disabled=true);}
window.prostockReset=clear;
window.prostockInit=async user=>{
 if(state.uid===user.id&&staff())return;
 clear();state.uid=user.id;const epoch=state.epoch;
 try{const profile=unwrap(await db().from('perfiles').select('rol').eq('id',user.id).single());if(epoch!==state.epoch)return;if(!['ADMIN','EMPLEADO'].includes(profile.rol))throw Error('Perfil no autorizado');state.role=profile.rol;$('user-role').textContent=state.role;document.querySelectorAll('[onclick="abrirModalProducto()"]').forEach(b=>b.disabled=!admin());await refresh();}
 catch(e){if(epoch===state.epoch){clear();notify(e);}}
};
function bind(kind,handler){$('form-'+kind).addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('[type="submit"]');if(button?.disabled)return;if(button)button.disabled=true;try{await handler();close(kind);try{await refresh();}catch(e){alert('Guardado correctamente, pero no se pudo actualizar el listado. Recarga la página.');}}catch(e){notify(e);}finally{if(button)button.disabled=false;}});}
bind('producto',async()=>{guard(true);await save('productos',state.editing.producto,{nombre:required('prod-nombre'),codigo:required('prod-sku'),categoria_id:optional('prod-categoria')?Number(val('prod-categoria')):null,stock_minimo:integer('prod-stock-min'),precio_venta:price('prod-precio')});});
bind('proveedor',async()=>{guard(true);await save('proveedores',state.editing.proveedor,{nombre:required('prov-nombre'),contacto:optional('prov-contacto'),telefono:optional('prov-tel'),email:optional('prov-email')});});
bind('cliente',async()=>{guard();await save('clientes',state.editing.cliente,{nombre:required('cli-nombre'),telefono:optional('cli-tel'),correo:optional('cli-email'),direccion:optional('cli-direccion')});});
bind('venta',async()=>{guard();const payload={p_producto_id:Number(required('venta-producto')),p_cantidad:integer('venta-cantidad',1),p_cliente_id:optional('venta-cliente')?Number(val('venta-cliente')):null,p_metodo:required('venta-metodo').toUpperCase()};const signature=JSON.stringify(payload);if(state.saleRequest&&state.saleRequest.signature!==signature)throw Error('Hay una solicitud pendiente. Consulta el historial antes de iniciar otra venta.');if(!state.saleRequest){if(!confirm('¿Confirmar esta venta? El inventario se descontará.'))throw Error('Venta no registrada');state.saleRequest={signature,id:crypto.randomUUID()};}unwrap(await db().rpc('registrar_venta',{...payload,p_solicitud:state.saleRequest.id}));state.saleRequest=null;});
$('venta-producto').addEventListener('change',saleTotal);$('venta-cantidad').addEventListener('input',saleTotal);
window.abrirModalProducto=()=>start('producto');window.abrirModalProveedor=()=>start('proveedor');window.abrirModalCliente=()=>start('cliente');window.abrirModalVenta=saleStart;
for(const k of ['producto','proveedor','cliente','venta'])window['cerrarModal'+k.charAt(0).toUpperCase()+k.slice(1)]=()=>close(k);
clear();
})();
