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
const state={role:null,uid:null,epoch:0,products:[],categories:[],suppliers:[],clients:[],sales:[],movements:[],charts:[],editing:{},saleRequest:null,cart:new Map(),returnFocus:null,activity:[],refreshSeq:0,loaded:false,alarmPoll:false};
const admin=()=>state.role==='ADMIN';
const staff=()=>['ADMIN','EMPLEADO'].includes(state.role);
const guard=(onlyAdmin=false)=>{if(!staff()||(onlyAdmin&&!admin()))throw Error('No tienes permiso para esta operación');};
const section=n=>document.querySelector('#seccion-'+n+' > div');
const select=(id,rows,placeholder,label)=>{const el=$(id);el.replaceChildren(new Option(placeholder,''));for(const r of rows)el.add(new Option(label(r),String(r.id)));};
async function all(table,columns='*',since=null){
 const rows=[];for(let offset=0;;offset+=500){let query=db().from(table).select(columns).order('id');if(since)query=query.gte('created_at',since);const batch=unwrap(await query.range(offset,offset+499));rows.push(...batch);if(batch.length<500)return rows;}
}
const listPages=new Map();
const pageSize=20;
function table(sectionName,headers,records,actions,emptyMessage='No hay registros.',makeRow=x=>x,redraw){
 const total=records.length,limit=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(limit,Math.max(1,listPages.get(sectionName)||1));
 listPages.set(sectionName,page);
 const rows=records.slice((page-1)*pageSize,page*pageSize).map(makeRow);
 const root=section(sectionName);root.replaceChildren();
 if(actions?.length){const bar=node('div',undefined,'flex flex-wrap gap-2 mb-4');bar.append(...actions);root.append(bar);}
 if(!rows.length){root.append(node('p',emptyMessage,'py-8 text-center text-stone-600'));return;}
 const wrap=node('div',undefined,'overflow-x-auto mobile-records');const t=node('table',undefined,'w-full text-left text-sm text-stone-800');t.setAttribute('role','table');
 const head=node('thead',undefined,'bg-stone-200/60');const hr=node('tr');
 for(const h of headers){const th=node('th',h,'px-4 py-3');th.scope='col';hr.append(th);}head.append(hr);t.append(head);
 const body=node('tbody',undefined,'divide-y divide-stone-200');
 for(const row of rows){const tr=node('tr');tr.setAttribute('role','row');for(const [i,value] of row.entries()){const td=node('td',undefined,'px-4 py-3');td.dataset.label=headers[i];td.setAttribute('role','cell');if(Array.isArray(value)){td.classList.add('space-x-2','record-actions');td.append(...value);}else td.textContent=value??'—';tr.append(td);}body.append(tr);}
 t.append(body);wrap.append(t);root.append(wrap);
 if(redraw&&total>pageSize){
  const pager=node('div',undefined,'record-pager flex flex-wrap items-center justify-between gap-2 mt-3');
  const prev=btn('Anterior',()=>{listPages.set(sectionName,page-1);redraw();section(sectionName).querySelector('.record-pager button:not(:disabled)')?.focus({preventScroll:true});});
  const next=btn('Siguiente',()=>{listPages.set(sectionName,page+1);redraw();section(sectionName).querySelector('.record-pager button:last-child:not(:disabled)')?.focus({preventScroll:true});});
  prev.disabled=page===1;next.disabled=page===limit;const summary=node('span',((page-1)*pageSize+1)+'–'+Math.min(total,page*pageSize)+' de '+total+' · Página '+page+'/'+limit,'text-sm');summary.setAttribute('role','status');pager.append(prev,summary,next);root.append(pager);
 }
}
function open(kind){state.returnFocus=document.activeElement;const modal=$('modal-'+kind);modal.classList.remove('hidden');modal.classList.add('flex');modal.querySelector('input:not([readonly]),select,button')?.focus();}
function close(kind){const modal=$('modal-'+kind);const wasOpen=!modal.classList.contains('hidden');modal.classList.remove('flex');modal.classList.add('hidden');if(wasOpen&&state.returnFocus?.isConnected)state.returnFocus.focus();}
document.addEventListener('keydown',event=>{const modal=document.querySelector('[role="dialog"]:not(.hidden)');if(!modal)return;const controls=[...modal.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(e=>e.getClientRects().length);if(event.key==='Escape'){event.preventDefault();if(!modal.querySelector('button[type="submit"]:disabled'))close(modal.id.slice(6));}if(event.key==='Tab'&&controls.length){const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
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
 try{guard();if(state.saleRequest){open('venta');return;}$('form-venta').reset();state.cart.clear();
 select('venta-cliente',state.clients.filter(x=>x.activo),'Cliente Mostrador (Público General)',x=>x.nombre);
 select('venta-producto',state.products.filter(x=>x.activo&&x.stock>0),'Seleccione un producto',x=>x.nombre+' — '+money(x.precio_venta)+' ('+x.stock+' disponibles)');
 $('venta-cantidad').value=1;renderCart();open('venta');}catch(e){notify(e);}
}
function renderCart(){
 const list=$('venta-carrito');list.replaceChildren();let total=0;
 for(const [id,qty] of state.cart){const p=state.products.find(x=>String(x.id)===id);if(!p)continue;total+=Number(p.precio_venta)*qty;
 const row=node('div',undefined,'flex flex-wrap items-center justify-between gap-2 border rounded-lg p-2');row.append(node('span',p.nombre+' × '+qty+' — '+money(Number(p.precio_venta)*qty)),btn('Quitar',()=>{if(state.saleRequest)return;state.cart.delete(id);renderCart();}));list.append(row);}
 $('venta-total').textContent=money(total);$('venta-aviso').textContent=state.cart.size?state.cart.size+' productos distintos':'Agrega productos al carrito';
}
function addCart(){try{guard();if(state.saleRequest)throw Error('Reintenta la solicitud pendiente');const id=required('venta-producto');const p=state.products.find(x=>String(x.id)===id);const n=integer('venta-cantidad',1)+(state.cart.get(id)||0);if(!p||n>p.stock)throw Error('Stock insuficiente');if(!state.cart.has(id)&&state.cart.size>=100)throw Error('Máximo 100 productos por venta');state.cart.set(id,n);renderCart();}catch(e){notify(e);}}
async function cancelSale(row){try{guard(true);if(!confirm('¿Cancelar venta #'+row.id+' y devolver sus existencias? No implica un reembolso bancario.'))return;unwrap(await db().rpc('cancelar_venta',{p_venta_id:row.id}));await refresh();}catch(e){notify(e);}}
function exportCsv(filename,headers,rows){
 const cell=value=>{let s=String(value??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const blob=new Blob(['\uFEFF'+[headers,...rows].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
 const url=URL.createObjectURL(blob);const a=node('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// Los directorios comparten controles de consulta; no se cambian permisos.
const normalizeSearch=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-MX');
function filteredList({name,label,records,headers,searchText,statusValue,statuses,makeRow,actions,emptyText}){
 const search=node('input',undefined,'border rounded-lg px-3 py-2 text-sm w-full sm:w-auto');
 search.type='search';search.placeholder='Buscar '+label;search.setAttribute('aria-label','Buscar '+label);
 const filter=node('select',undefined,'border rounded-lg px-3 py-2 text-sm');
 filter.setAttribute('aria-label','Filtrar '+label+' por estado');
 filter.add(new Option('Todos los estados',''));
 for(const [key,value] of statuses)filter.add(new Option(value,key));
 const count=node('span',undefined,'text-sm text-stone-600 self-center');
 count.setAttribute('role','status');
 const clearFilters=btn('Limpiar filtros',()=>{search.value='';filter.value='';listPages.set(name,1);draw();search.focus();});
 const reload=btn('Actualizar',async()=>{try{guard();await refresh();}catch(e){notify(e);}});
 function draw(){
  const query=normalizeSearch(search.value.trim());
  const visible=records.filter(row=>(!filter.value||statusValue(row)===filter.value)&&(!query||normalizeSearch(searchText(row)).includes(query)));
  count.textContent=visible.length+' de '+records.length+' registros';
  const focused=document.activeElement;
  table(name,headers,visible,[...actions,reload,search,filter,clearFilters,count],records.length?'No hay coincidencias. Cambia o limpia los filtros.':emptyText,makeRow,draw);
  if((focused===search||focused===filter)&&focused.isConnected)focused.focus();
 }
 const resetPage=()=>{listPages.set(name,1);draw();};search.addEventListener('input',resetPage);filter.addEventListener('change',resetPage);draw();
}
async function showSaleDetails(sale,clientName){
 try{
  guard();
  const epoch=state.epoch;
  const records=unwrap(await db().from('detalle_ventas').select('id,producto_id,cantidad,precio_unitario,subtotal').eq('venta_id',sale.id).order('id'));
  if(epoch!==state.epoch||!staff())return;
  document.getElementById('prostock-sale-details')?.remove();
  const dialog=node('dialog',undefined,'rounded-2xl border border-stone-300 p-5 w-[92vw] max-w-2xl max-h-[85dvh] overflow-auto bg-white text-stone-900 shadow-xl');
  dialog.id='prostock-sale-details';dialog.setAttribute('aria-labelledby','prostock-sale-details-title');
  const heading=node('h3','Detalle de venta #'+sale.id,'font-bold text-lg mb-3');heading.id='prostock-sale-details-title';
  const info=node('p',clientName+' · '+new Date(sale.created_at).toLocaleString('es-MX')+' · '+sale.metodo_pago+' · '+sale.estado,'text-sm mb-4');
  const wrap=node('div',undefined,'overflow-x-auto');
  const t=node('table',undefined,'w-full text-sm text-left');const head=node('thead');const tr=node('tr');
  for(const label of ['Producto','Cantidad','Precio unitario','Subtotal']){const th=node('th',label,'p-2 border-b');th.scope='col';tr.append(th);}head.append(tr);t.append(head);
  const body=node('tbody');
  for(const detail of records){
   const row=node('tr');const product=state.products.find(p=>String(p.id)===String(detail.producto_id));
   for(const value of [product?.nombre||'Producto #'+detail.producto_id,String(detail.cantidad),money(detail.precio_unitario),money(detail.subtotal)])row.append(node('td',value,'p-2 border-b'));
   body.append(row);
  }
  t.append(body);wrap.append(t);
  dialog.append(heading,info,wrap);
  if(!records.length)dialog.append(node('p','No hay detalles disponibles para esta venta.','py-3'));
  dialog.append(node('p','Total registrado: '+money(sale.total),'font-semibold my-4'),btn('Cerrar',()=>dialog.close()));
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
 }catch(e){notify(e);}
}
// Clasificación única de existencias: cero tiene prioridad sobre el mínimo.
function stockLevel(p){
 if(!p.activo)return null;
 const stock=Number(p.stock),min=Number(p.stock_minimo);
 if(stock<=0)return 'agotado';
 if(stock<min)return 'bajo';
 if(stock===min)return 'minimo';
 return null;
}
const stockLabels={agotado:'Agotado',bajo:'Stock bajo',minimo:'Stock mínimo'};
const stockOrder={agotado:0,bajo:1,minimo:2};
function stockAlerts(products){return products.filter(p=>stockLevel(p)).sort((a,b)=>stockOrder[stockLevel(a)]-stockOrder[stockLevel(b)]||Number(a.stock)-Number(b.stock)||String(a.nombre).localeCompare(String(b.nombre),'es-MX'));}
function renderStockAlarm(products){
 const affected=stockAlerts(products),banner=$('stock-alarm'),msg=$('stock-alarm-message'),preview=$('stock-alarm-preview');
 if(!affected.length){banner.hidden=true;delete banner.dataset.level;msg.textContent='';preview.textContent='';return;}
 const counts={agotado:0,bajo:0,minimo:0};
 for(const p of affected)counts[stockLevel(p)]++;
 const parts=[];
 if(counts.agotado)parts.push(counts.agotado+' sin existencias');
 if(counts.bajo)parts.push(counts.bajo+' por debajo del mínimo');
 if(counts.minimo)parts.push(counts.minimo+' en el stock mínimo');
 const summary=(affected.length===1?'Alarma de inventario: 1 producto requiere atención.':'Alarma de inventario: '+affected.length+' productos requieren atención.')+' '+parts.join(' · ')+'.';
 banner.dataset.level=counts.agotado?'agotado':counts.bajo?'bajo':'minimo';
 banner.hidden=false;
 if(msg.textContent!==summary)msg.textContent=summary;
 const detail=affected.slice(0,3).map(p=>p.nombre+' ('+p.stock+'/'+p.stock_minimo+')').join(' · ')+(affected.length>3?' · y '+(affected.length-3)+' más':'');
 if(preview.textContent!==detail)preview.textContent=detail;
}
function stockCell(p){
 const level=stockLevel(p);if(!level)return String(p.stock);
 const tag=node('span',stockLabels[level],'stock-level');tag.dataset.level=level;
 return [node('span',String(p.stock)),tag];
}

const reportFilters={mode:'ventas',from:'',to:'',kind:''};
let reportDetails=null,reportDetailsError=false;
const reportDate=x=>new Date(x).toLocaleString('es-MX',{timeZone:'America/Mexico_City'});
function reportInRange(row){
 const day=dateKey(new Date(row.created_at));
 return (!reportFilters.from||day>=reportFilters.from)&&(!reportFilters.to||day<=reportFilters.to);
}
function reportMetrics(root,items){
 const grid=node('div',undefined,'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-5');
 for(const [label,value] of items){const card=node('article',undefined,'border border-stone-300 rounded-xl p-4');card.append(node('p',label,'text-sm'),node('strong',String(value),'text-xl break-words'));grid.append(card);}root.append(grid);
}
function reportBars(root,title,items,format=String){
 const card=node('section',undefined,'border border-stone-300 rounded-xl p-4 space-y-3 mb-4');
 card.append(node('h4',title,'font-bold'));
 const max=Math.max(0,...items.map(x=>x[1]));
 if(!items.length||max===0)card.append(node('p','Sin datos para graficar.','text-sm'));
 else for(const [label,value] of items){const line=node('div',undefined,'space-y-1');const top=node('div',undefined,'flex justify-between gap-2 text-sm');top.append(node('span',label),node('strong',format(value)));const bar=node('div',undefined,'report-bar');bar.setAttribute('aria-hidden','true');const fill=node('div');fill.style.width=(100*value/max)+'%';bar.append(fill);line.append(top,bar);card.append(line);}
 root.append(card);
}
function reportTable(root,title,headers,rows){
 root.append(node('h4',title,'font-bold mt-4 mb-2'));
 if(!rows.length){root.append(node('p','No hay registros para este reporte.','py-4 text-sm'));return;}
 const wrap=node('div',undefined,'overflow-x-auto report-table');const t=node('table',undefined,'w-full text-left text-sm text-stone-800');
 const head=node('thead',undefined,'bg-stone-200/60'),hr=node('tr');
 for(const h of headers){const th=node('th',h,'px-3 py-2');th.scope='col';hr.append(th);}head.append(hr);t.append(head);
 const body=node('tbody',undefined,'divide-y divide-stone-200');
 for(const row of rows){const tr=node('tr');for(const value of row)tr.append(node('td',String(value??'—'),'px-3 py-2'));body.append(tr);}t.append(body);wrap.append(t);root.append(wrap);
}
function renderReports(){
 if(!staff())return;
 const root=section('reportes');root.replaceChildren();root.className='bg-white rounded-2xl border border-stone-200/90 p-5 shadow-sm text-left';
 root.append(node('h3','Reportes de PROSTOCK','font-bold text-xl mb-2'),node('p',admin()?'Ventas de todos los usuarios; inventario y movimientos generales.':'Tus ventas; inventario y movimientos generales autorizados.','text-sm mb-3'));
 const toolbar=node('div',undefined,'report-controls flex flex-wrap items-end gap-3 mb-4');
 function control(label,id,el){el.id=id;el.className='border rounded-lg p-2 w-full';const group=node('div',undefined,'min-w-0');const l=node('label',label,'block text-sm font-semibold mb-1');l.htmlFor=id;group.append(l,el);toolbar.append(group);return el;}
 function choice(label,id,options,value,change){const e=control(label,id,node('select'));for(const [v,n] of options)e.add(new Option(n,v));e.value=value;e.addEventListener('change',()=>{change(e.value);renderReports();document.getElementById(id)?.focus();});return e;}
 choice('Reporte','report-mode',[['ventas','Ventas'],['inventario','Inventario actual'],['movimientos','Movimientos']],reportFilters.mode,v=>{reportFilters.mode=v;reportFilters.kind='';});
 const inventory=reportFilters.mode==='inventario';
 if(!inventory){
  for(const [key,label] of [['from','Desde'],['to','Hasta']]){const e=control(label,'report-'+key,node('input'));e.type='date';e.value=reportFilters[key];e.addEventListener('change',()=>{reportFilters[key]=e.value;renderReports();document.getElementById('report-'+key)?.focus();});}
  const options=reportFilters.mode==='ventas'?[['','Todos los estados'],['COMPLETADA','Completadas'],['CANCELADA','Canceladas'],['PENDIENTE','Pendientes']]:[['','Todos los tipos'],['ENTRADA','Entradas'],['SALIDA','Salidas']];
  choice('Filtrar','report-kind',options,reportFilters.kind,v=>reportFilters.kind=v);
 }else choice('Existencias','report-kind',[['','Todos los activos'],['agotado','Agotados'],['bajo','Stock bajo'],['minimo','Stock mínimo'],['normal','Stock suficiente']],reportFilters.kind,v=>reportFilters.kind=v);
 toolbar.append(btn('Limpiar filtros',()=>{Object.assign(reportFilters,{from:'',to:'',kind:''});renderReports();}),btn('Actualizar datos',()=>window.prostockReportsRefresh()));
 root.append(toolbar);
 if(!inventory&&reportFilters.from&&reportFilters.to&&reportFilters.from>reportFilters.to){root.append(node('p','La fecha inicial no puede ser posterior a la final.','text-rose-700'));return;}
 const scope=inventory?'Existencias actuales (no históricas)':('Periodo: '+(reportFilters.from||'Inicio de registros')+' — '+(reportFilters.to||'Todos los registros posteriores'));
 root.append(node('p',scope+' · Hora de Ciudad de México','text-sm mb-4'));
 const cats=new Map(state.categories.map(x=>[x.id,x.nombre])),prods=new Map(state.products.map(x=>[x.id,x])),clients=new Map(state.clients.map(x=>[x.id,x.nombre]));
 let headers=[],rows=[],csvRows=[],title='',extra=null;
 const sum=(a,key)=>a.reduce((v,x)=>v+Number(x[key]),0);
 if(reportFilters.mode==='ventas'){
  const period=state.sales.filter(reportInRange),visible=period.filter(x=>!reportFilters.kind||x.estado===reportFilters.kind).slice().reverse(),completed=visible.filter(x=>x.estado==='COMPLETADA');
  title='Ventas registradas';
  reportMetrics(root,[['Importe de ventas completadas',money(sum(completed,'total'))],['Ventas completadas',completed.length],['Ventas canceladas',visible.filter(x=>x.estado==='CANCELADA').length],['Ventas pendientes',visible.filter(x=>x.estado==='PENDIENTE').length]]);
  const pay=new Map();for(const x of completed)pay.set(x.metodo_pago,(pay.get(x.metodo_pago)||0)+Number(x.total));
  reportBars(root,'Importes por método de pago (solo completadas)',[...pay.entries()],money);
  const days=new Map();for(const x of completed){const d=dateKey(new Date(x.created_at));days.set(d,(days.get(d)||0)+Number(x.total));}
  reportBars(root,'Ventas por día (últimos 14 días con ventas del periodo)',[...days.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice(-14),money);
  if(reportDetails!==null){
   const ids=new Set(completed.map(x=>String(x.id))),rank=new Map();
   for(const d of reportDetails){if(!ids.has(String(d.venta_id)))continue;const k=d.producto_id,old=rank.get(k)||{qty:0,total:0};old.qty+=Number(d.cantidad);old.total+=Number(d.subtotal);rank.set(k,old);}
   const ranked=[...rank.entries()].sort((a,b)=>b[1].qty-a[1].qty).slice(0,10).map(([id,x])=>[prods.get(id)?.nombre||'Producto #'+id,x.qty,x.total]);
   reportBars(root,'Productos más vendidos · Top 10 por unidades',ranked.map(x=>[x[0],x[1]]));
   reportTable(root,'Detalle del ranking',['Producto','Unidades vendidas','Importe'],ranked.map(x=>[x[0],x[1],money(x[2])]));
   extra={headers:['Producto','Unidades vendidas','Importe MXN'],rows:ranked};
  }else root.append(node('p',reportDetailsError?'No se pudo consultar el detalle de ventas. Actualiza los datos para obtener el ranking.':'Ranking pendiente de actualizar.','text-sm mb-4'));
  headers=['Folio','Cliente','Fecha','Método','Total MXN','Estado'];
  csvRows=visible.map(x=>[x.id,x.cliente_id==null?'Mostrador':clients.get(x.cliente_id)||'Cliente #'+x.cliente_id,reportDate(x.created_at),x.metodo_pago,Number(x.total).toFixed(2),x.estado]);
  rows=csvRows.map(r=>[...r.slice(0,4),money(r[4]),r[5]]);
 }else if(inventory){
  const visible=state.products.filter(x=>x.activo&&(!reportFilters.kind||(stockLevel(x)||'normal')===reportFilters.kind));
  title='Inventario actual';
  const metrics=[['Productos activos en la selección',visible.length],['Unidades disponibles',sum(visible,'stock')],['Productos con alerta',visible.filter(stockLevel).length]];
  if(admin())metrics.push(['Valor potencial a precio de venta',money(visible.reduce((a,x)=>a+Number(x.stock)*Number(x.precio_venta),0))]);
  reportMetrics(root,metrics);
  const groups=new Map();for(const x of visible){const name=cats.get(x.categoria_id)||'Sin categoría';groups.set(name,(groups.get(name)||0)+Number(x.stock));}
  reportBars(root,'Unidades por categoría',[...groups.entries()]);
  headers=['SKU','Producto','Categoría','Existencias','Mínimo','Nivel'];
  if(admin())headers.push('Precio venta MXN','Valor potencial MXN');
  csvRows=visible.map(x=>[x.codigo,x.nombre,cats.get(x.categoria_id)||'Sin categoría',x.stock,x.stock_minimo,stockLabels[stockLevel(x)]||'Suficiente',...(admin()?[Number(x.precio_venta).toFixed(2),(Number(x.stock)*Number(x.precio_venta)).toFixed(2)]:[])]);
  rows=csvRows.map(r=>admin()?[...r.slice(0,6),money(r[6]),money(r[7])]:r);
  root.append(node('p','La valoración usa el precio de venta actual, no el costo de adquisición ni ganancias. No reconstruye existencias de fechas anteriores.','text-sm mb-3'));
 }else{
  const visible=state.movements.filter(x=>reportInRange(x)&&(!reportFilters.kind||x.tipo===reportFilters.kind)).slice().reverse();
  title='Historial de movimientos';
  const entries=sum(visible.filter(x=>x.tipo==='ENTRADA'),'cantidad'),exits=sum(visible.filter(x=>x.tipo==='SALIDA'),'cantidad');
  reportMetrics(root,[['Movimientos',visible.length],['Unidades de entrada',entries],['Unidades de salida',exits],['Variación neta',entries-exits]]);
  reportBars(root,'Entradas y salidas en unidades',[['Entradas',entries],['Salidas',exits]]);
  headers=['Producto','Tipo','Cantidad','Motivo','Fecha'];
  csvRows=visible.map(x=>[prods.get(x.producto_id)?.nombre||'Producto #'+x.producto_id,x.tipo,x.cantidad,x.motivo,reportDate(x.created_at)]);rows=csvRows;
 }
 if(admin()){
  const actions=node('div',undefined,'report-controls flex flex-wrap gap-2 mb-4');
  const verify=async fn=>{try{guard(true);if(await checkCurrentRole(state.epoch))fn();}catch(e){notify(e);}};
  const filename='prostock-'+reportFilters.mode+'.csv';
  actions.append(btn('Exportar CSV',()=>verify(()=>exportCsv(filename,headers,csvRows))),btn('Imprimir / guardar PDF',()=>verify(()=>window.print())));
  if(extra)actions.append(btn('Exportar ranking CSV',()=>verify(()=>exportCsv('prostock-ranking.csv',extra.headers,extra.rows))));
  root.append(actions);
 }
 reportTable(root,title,headers,rows);
}
window.prostockReportsRefresh=async()=>{
 if(!staff())return;
 const root=section('reportes');root.replaceChildren(node('p','Consultando datos de Supabase…','p-4'));
 const epoch=state.epoch;
 try{await refresh();}catch(e){if(epoch===state.epoch&&staff())root.replaceChildren(node('p','No se pudo actualizar el reporte. Intenta nuevamente.','p-4'),btn('Reintentar',()=>window.prostockReportsRefresh()));}
};

function render(only=null){
 const cats=new Map(state.categories.map(x=>[x.id,x.nombre]));
 const clients=new Map(state.clients.map(x=>[x.id,x.nombre]));
 if(!only||only==='productos'){
 const search=node('input',undefined,'border rounded-lg px-3 py-2 text-sm');search.type='search';search.placeholder='Buscar nombre o SKU';search.setAttribute('aria-label','Buscar productos');
 const productRecords=()=>state.products.filter(x=>[x.nombre,x.codigo].some(v=>normalizeSearch(v).includes(normalizeSearch(search.value))));
 const productRow=x=>[x.nombre,x.codigo,cats.get(x.categoria_id)||'Sin categoría',stockCell(x),money(x.precio_venta),x.activo?'Activo':'Inactivo',[...(admin()?[btn('Editar',()=>start('producto',x)),x.activo?btn('Dar de baja',()=>deactivate('productos',x)):btn('Reactivar',async()=>{try{await save('productos',x.id,{activo:true});await refresh();}catch(e){notify(e);}})]:[]),...(x.activo?[btn('Movimiento',()=>move(x))]:[])]];
 const showProducts=()=>table('productos',['Producto','SKU','Categoría','Stock','Precio','Estado','Acciones'],productRecords(),[...(admin()?[btn('Nuevo producto',()=>start('producto'))]:[]),btn('Actualizar',async()=>{try{guard();await refresh();}catch(e){notify(e);}}),search],'No hay productos que coincidan.',productRow,showProducts);
 search.addEventListener('input',()=>{listPages.set('productos',1);showProducts();search.focus({preventScroll:true});});showProducts();
 }
 const activeStates=[['activo','Activos'],['inactivo','Inactivos']];
 if(!only||only==='proveedores')filteredList({name:'proveedores',label:'proveedores por nombre, contacto o correo',records:state.suppliers,headers:['Proveedor','Contacto','Teléfono','Correo','Estado','Acciones'],
 searchText:x=>[x.nombre,x.contacto,x.telefono,x.email].join(' '),statusValue:x=>x.activo?'activo':'inactivo',statuses:activeStates,emptyText:'Aún no hay proveedores registrados.',
 makeRow:x=>[x.nombre,x.contacto,x.telefono,x.email,x.activo?'Activo':'Inactivo',admin()?[btn('Editar',()=>start('proveedor',x)),x.activo?btn('Dar de baja',()=>deactivate('proveedores',x)):btn('Reactivar',async()=>{try{await save('proveedores',x.id,{activo:true});await refresh();}catch(e){notify(e);}})]:[]],actions:admin()?[btn('Nuevo proveedor',()=>start('proveedor'))]:[]});
 if(!only||only==='clientes')filteredList({name:'clientes',label:'clientes por nombre, teléfono o correo',records:state.clients,headers:['Cliente','Teléfono','Correo','Dirección','Estado','Acciones'],
 searchText:x=>[x.nombre,x.telefono,x.correo,x.direccion].join(' '),statusValue:x=>x.activo?'activo':'inactivo',statuses:activeStates,emptyText:'Aún no hay clientes registrados. Usa Nuevo cliente para agregar el primero.',
 makeRow:x=>[x.nombre,x.telefono,x.correo,x.direccion,x.activo?'Activo':'Inactivo',x.activo?[btn('Editar',()=>start('cliente',x))]:[]],actions:[btn('Nuevo cliente',()=>start('cliente'))]});
 if(!only||only==='ventas'){
 const saleName=x=>x.cliente_id==null?'Mostrador':clients.get(x.cliente_id)||'Cliente #'+x.cliente_id;
 const saleRow=x=>[String(x.id),saleName(x),new Date(x.created_at).toLocaleString('es-MX'),x.metodo_pago,money(x.total),x.estado];
 const sales=state.sales.slice().reverse();
 const saleRows=sales.map(saleRow);
 filteredList({name:'ventas',label:'ventas por folio, cliente o fecha',records:sales,headers:['Folio','Cliente','Fecha','Método','Total','Estado','Acciones'],
 searchText:x=>[...saleRow(x),new Date(x.created_at).toISOString().slice(0,10)].join(' '),statusValue:x=>x.estado,statuses:[['COMPLETADA','Completadas'],['CANCELADA','Canceladas']],emptyText:'Aún no hay ventas visibles para tu usuario. Usa Registrar venta para crear una.',
 makeRow:x=>[...saleRow(x),[btn('Ver detalle',()=>showSaleDetails(x,saleName(x))),...(admin()&&x.estado==='COMPLETADA'?[btn('Cancelar',()=>cancelSale(x))]:[])]],
 actions:[btn('Registrar venta',saleStart),...(admin()?[btn('Exportar CSV',()=>exportCsv('ventas-prostock.csv',['Folio','Cliente','Fecha','Método','Total','Estado'],saleRows))]:[])]});
 }
 if(!only&&$('seccion-reportes').classList.contains('seccion-activa'))renderReports();
 if(!only)renderDashboard();
}
window.prostockRenderSection=name=>{if(staff()&&state.loaded&&['productos','clientes','proveedores','ventas'].includes(name)){listPages.set(name,1);render(name);if(name==='ventas'&&state.dashboardSales!==null&&state.dashboardSales!==undefined){refresh().catch(()=>notify(Error('No se pudo actualizar el historial de ventas. Usa Actualizar.')));}}};
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'});
const dateKey=d=>{const parts=Object.fromEntries(dateFormatter.formatToParts(d).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;};
function renderDashboard(){
 if(!staff())return;
 const active=state.products.filter(p=>p.activo);
 const low=stockAlerts(active);
 renderStockAlarm(active);
 const completed=(state.dashboardSales??state.sales).filter(x=>x.estado==='COMPLETADA');
 const today=dateKey(new Date());const month=today.slice(0,7);
 const monthly=completed.filter(x=>dateKey(new Date(x.created_at)).slice(0,7)===month);
 const amounts={
  'dash-products':active.length,'dash-alerts':low.length,
  'dash-sales':money(monthly.reduce((a,x)=>a+Number(x.total),0)),
  'dash-clients':state.clients.filter(x=>x.activo).length,
  'dash-suppliers':state.suppliers.filter(x=>x.activo).length,
  'dash-movements':(state.dashboardMovements??state.movements).filter(x=>dateKey(new Date(x.created_at))===today).length
 };
 for(const [id,value] of Object.entries(amounts))$(id).textContent=String(value);
 $('dash-sales-label').textContent=admin()?'Ventas del mes':'Mis ventas del mes';
 const alerts=$('dash-low-list');alerts.replaceChildren();
 for(const p of low){
  const row=node('div',undefined,'border rounded-xl p-3 flex flex-wrap gap-2 items-center justify-between');
  const info=node('div');info.append(node('p',p.nombre,'font-semibold text-sm'),node('p',p.codigo+' · '+p.stock+' disponibles / mínimo '+p.stock_minimo,'text-sm'));
  const badge=node('span',stockLabels[stockLevel(p)],'stock-level');badge.dataset.level=stockLevel(p);
  row.append(info,badge,btn('Movimiento',()=>move(p)));alerts.append(row);
 }
 if(!low.length)alerts.append(node('p','No hay productos con existencias bajas.','text-sm text-stone-600 py-3'));

 const activity=$('dash-activity-list');activity.replaceChildren();
 $('dash-activity-scope').textContent=admin()?'Últimos 20 cambios confirmados de todos los usuarios y del sistema.':'Últimos 20 cambios confirmados de tu usuario.';
 const labels={ALTA:'Registro nuevo',EDICION:'Edición',BAJA:'Baja',REACTIVACION:'Reactivación',CANCELACION:'Venta cancelada',CAMBIO_STOCK:'Cambio de existencias',ENTRADA:'Entrada de inventario',SALIDA:'Salida de inventario',ELIMINACION:'Eliminación'};
 for(const event of state.activity){
  const row=node('div',undefined,'border rounded-xl p-3');
  row.append(node('p',labels[event.accion]||event.accion,'font-semibold text-sm'),node('p',event.resumen,'text-sm break-words'),node('p',new Date(event.created_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'})+' · '+(event.usuario_id===state.uid?'Tu usuario':event.usuario_id?'Otro usuario':'Sistema'),'text-xs text-stone-600 mt-1'));
  activity.append(row);
 }
 if(!state.activity.length)activity.append(node('p','No hay cambios registrados todavía. Las nuevas operaciones aparecerán aquí.','text-sm text-stone-600 py-3'));
 renderDashboardCharts(active,completed);
}
function renderDashboardCharts(active=state.products.filter(x=>x.activo),completed=(state.dashboardSales??state.sales).filter(x=>x.estado==='COMPLETADA')){
 const length=Number($('dashboard-period').value)===30?30:7;
 const days=Array.from({length},(_,i)=>{const d=new Date();d.setUTCDate(d.getUTCDate()-length+1+i);return dateKey(d);});
 const totals=new Map(days.map(d=>[d,0]));
 for(const sale of completed){const d=dateKey(new Date(sale.created_at));if(totals.has(d))totals.set(d,totals.get(d)+Number(sale.total));}
 const values=[...totals.values()];
 $('dash-sales-summary').textContent='Total de '+length+' días: '+money(values.reduce((a,b)=>a+b,0))+' · Solo ventas completadas'+(admin()?'':' de tu usuario');
 const cats=new Map(state.categories.map(x=>[x.id,x.nombre]));
 const groups=new Map();for(const p of active){const name=cats.get(p.categoria_id)||'Sin categoría';groups.set(name,(groups.get(name)||0)+1);}
 const list=$('dash-category-list');list.replaceChildren();
 for(const [name,count] of groups){const row=node('div',undefined,'flex justify-between gap-2');row.append(node('span',name),node('strong',String(count)));list.append(row);}
 if(!groups.size)list.append(node('p','No hay productos activos.'));
 if(!window.Chart||!$('seccion-inicio').classList.contains('seccion-activa'))return;
 const contrast=document.body.classList.contains('prostock-contrast');
 const dark=!contrast&&document.body.classList.contains('prostock-dark');
 const signature=JSON.stringify([days,values,[...groups],contrast,dark]);
 if(state.chartSignature===signature&&state.charts.length===2)return;
 for(const chart of state.charts)chart.destroy();state.charts=[];state.chartSignature=signature;
 const ink=contrast?'#111111':dark?'#e2e8f0':'#374151';
 const grid=contrast?'#767676':dark?'#64748b':'#d1d5db';
 const line=contrast?'#222222':dark?'#a5b4fc':'#4338ca';
 const surface=dark?'#1f2937':'#ffffff';
 const colors=contrast?['#222222','#005a46','#8a3c00','#004f76','#94104d','#555555']:dark?['#a5b4fc','#6ee7b7','#fdba74','#67e8f9','#f9a8d4','#cbd5e1']:['#4f46e5','#047857','#b45309','#0e7490','#be185d','#78716c'];
 const legend={labels:{color:ink}};
 state.charts.push(new Chart($('chart-ventas'),{type:'line',data:{labels:days.map(d=>d.slice(5)),datasets:[{label:'Ventas (MXN)',data:values,borderColor:line,backgroundColor:dark?'rgba(165,180,252,.18)':'rgba(67,56,202,.12)',pointBackgroundColor:line,borderWidth:3,pointRadius:3,fill:true,tension:.25}]},options:{color:ink,plugins:{legend},scales:{x:{ticks:{color:ink},grid:{color:grid}},y:{beginAtZero:true,ticks:{color:ink},grid:{color:grid}}},animation:false}}));
 state.charts.push(new Chart($('chart-categorias'),{type:'doughnut',data:{labels:[...groups.keys()],datasets:[{data:[...groups.values()],backgroundColor:colors,borderColor:surface,borderWidth:2}]},options:{color:ink,plugins:{legend},animation:false}}));
}

// Una cuenta suspendida no debe conservar datos de negocio visibles en una sesión abierta.
async function denyAccess(message){
 clear();
 document.getElementById('dashboard-app').classList.add('hidden');
 const login=document.getElementById('pantalla-login'),error=document.getElementById('login-error');
 login?.classList.remove('hidden');
 if(error){error.textContent=message;error.classList.remove('hidden');}
 try{await db().auth.signOut({scope:'local'});}catch{/* El servidor ya restringe las operaciones por rol. */}
}
async function checkCurrentRole(epoch){
 const profile=unwrap(await db().from('perfiles').select('rol').eq('id',state.uid).maybeSingle());
 if(epoch!==state.epoch)return false;
 if(!profile||!['ADMIN','EMPLEADO'].includes(profile.rol)){
  await denyAccess(profile?.rol==='SUSPENDIDO'?'Tu acceso está suspendido. Contacta al administrador de PROSTOCK.':'Perfil no autorizado.');
  return false;
 }
 if(profile.rol!==state.role){await denyAccess('Tus permisos cambiaron. Inicia sesión nuevamente.');return false;}
 return true;
}
async function refresh(dashboardOnly=false){
 const epoch=state.epoch,seq=++state.refreshSeq;
 $('dashboard-sync').textContent='Actualizando datos de Supabase…';
 try{
 if(!await checkCurrentRole(epoch)||seq!==state.refreshSeq)return;
 // Ventana conservadora en UTC: cubre el mes local y los últimos 30 días.
 const salesSince=dashboardOnly?new Date(Date.now()-32*86400000).toISOString():null;
 const movementsSince=dashboardOnly?new Date(Date.now()-2*86400000).toISOString():null;
 const result=await Promise.all([
 all('productos','id,codigo,nombre,categoria_id,stock,stock_minimo,precio_venta,activo'),
 all('categorias','id,nombre,activo'),all('proveedores','id,nombre,contacto,telefono,email,activo'),
 all('clientes','id,nombre,telefono,correo,direccion,activo'),all('ventas','id,cliente_id,total,metodo_pago,estado,created_at',salesSince),
 all('movimientos_inventario','id,producto_id,tipo,cantidad,motivo,created_at',movementsSince),
 db().from('actividad_inventario').select('id,created_at,entidad,registro_id,accion,resumen,usuario_id').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(20).then(unwrap)
 ]);
 let details=null,detailsError=false;
 if($('seccion-reportes').classList.contains('seccion-activa')){
  try{details=await all('detalle_ventas','id,venta_id,producto_id,cantidad,subtotal');}catch{detailsError=true;}
 }
 if(epoch!==state.epoch||seq!==state.refreshSeq)return;
 if(dashboardOnly&&!$('seccion-inicio').classList.contains('seccion-activa'))return;
 reportDetails=details;reportDetailsError=detailsError;
 [state.products,state.categories,state.suppliers,state.clients]=result;
 state.activity=result[6];
 if(dashboardOnly){state.dashboardSales=result[4];state.dashboardMovements=result[5];renderDashboard();}
 else{state.dashboardSales=null;state.dashboardMovements=null;state.sales=result[4];state.movements=result[5];render();}
 state.loaded=true;
 $('dashboard-sync').textContent='Última actualización: '+new Date().toLocaleTimeString('es-MX',{timeZone:'America/Mexico_City'})+' · Actualización automática cada 20 s en Inicio';
 }catch(e){if(epoch===state.epoch&&seq===state.refreshSeq)$('dashboard-sync').textContent='No se pudo actualizar. '+(state.loaded?'Se muestran los últimos datos disponibles.':'Intenta nuevamente.');throw e;}
}
let homeRequest=null;
function refreshHome(){if(!staff()||document.hidden||!$('seccion-inicio').classList.contains('seccion-activa')||document.querySelector('[role="dialog"]:not(.hidden),dialog[open]') )return;
 if(homeRequest)return homeRequest;
 const task=refresh(true);homeRequest=task;task.catch(()=>{}).finally(()=>{if(homeRequest===task)homeRequest=null;});return task;}
window.prostockHomeRefresh=refreshHome;
// Fuera de Inicio se consultan solo los campos necesarios para la alarma.
async function pollStockAlarm(){
 if(!staff()||document.hidden||state.alarmPoll)return;
 if($('seccion-inicio').classList.contains('seccion-activa')&&!document.querySelector('[role="dialog"]:not(.hidden),dialog[open]')){refreshHome();return;}
 const epoch=state.epoch,seq=state.refreshSeq;
 state.alarmPoll=true;
 try{
  if(!await checkCurrentRole(epoch))return;
  if($('seccion-inicio').classList.contains('seccion-activa'))return;
  const products=await all('productos','id,nombre,stock,stock_minimo,activo');
  if(epoch===state.epoch&&seq===state.refreshSeq&&staff())renderStockAlarm(products);
 }catch{/* Mantener la última alarma confirmada si falla la conexión. */}
 finally{state.alarmPoll=false;}
}

function clear(){listPages.clear();homeRequest=null;state.chartSignature=null;state.dashboardSales=null;state.dashboardMovements=null;setMobileMenu(false,false);Object.assign(reportFilters,{mode:'ventas',from:'',to:'',kind:''});reportDetails=null;reportDetailsError=false;document.getElementById('prostock-sale-details')?.remove();state.epoch++;renderStockAlarm([]);state.loaded=false;state.activity=[];state.role=null;state.uid=null;window.prostockUsersSetRole?.(null);state.editing={};state.saleRequest=null;state.cart.clear();$('venta-carrito').replaceChildren();for(const k of ['products','categories','suppliers','clients','sales','movements'])state[k]=[];for(const c of state.charts)c.destroy();state.charts=[];for(const k of ['productos','proveedores','clientes','ventas','reportes'])section(k)?.replaceChildren();for(const k of ['producto','proveedor','cliente','venta'])close(k);for(const id of ['dash-products','dash-alerts','dash-sales','dash-clients','dash-suppliers','dash-movements'])$(id).textContent='—';for(const id of ['dash-low-list','dash-activity-list','dash-category-list'])$(id).replaceChildren();$('dash-sales-summary').textContent='';$('dash-activity-scope').textContent='';$('dashboard-sync').textContent='Esperando conexión con Supabase…';$('user-role').textContent='';document.querySelectorAll('[onclick="abrirModalProducto()"]').forEach(b=>b.disabled=true);}
window.prostockReset=clear;
window.prostockInit=async user=>{
 if(state.uid===user.id&&staff())return;
 clear();state.uid=user.id;const epoch=state.epoch;
 try{const profile=unwrap(await db().from('perfiles').select('rol').eq('id',user.id).maybeSingle());if(epoch!==state.epoch)return;if(!profile||!['ADMIN','EMPLEADO'].includes(profile.rol)){await denyAccess(profile?.rol==='SUSPENDIDO'?'Tu acceso está suspendido. Contacta al administrador de PROSTOCK.':'Perfil no autorizado.');return;}state.role=profile.rol;$('user-role').textContent=state.role;window.prostockUsersSetRole?.(state.role);document.querySelectorAll('[onclick="abrirModalProducto()"]').forEach(b=>b.disabled=!admin());await refresh();}
 catch(e){if(epoch===state.epoch){clear();notify(e);}}
};
function bind(kind,handler){$('form-'+kind).addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('[type="submit"]');if(button?.disabled)return;if(button)button.disabled=true;try{await handler();close(kind);try{await refresh();}catch(e){alert('Guardado correctamente, pero no se pudo actualizar el listado. Recarga la página.');}}catch(e){notify(e);}finally{if(button)button.disabled=false;}});}
bind('producto',async()=>{guard(true);await save('productos',state.editing.producto,{nombre:required('prod-nombre'),codigo:required('prod-sku'),categoria_id:optional('prod-categoria')?Number(val('prod-categoria')):null,stock_minimo:integer('prod-stock-min'),precio_venta:price('prod-precio')});});
bind('proveedor',async()=>{guard(true);await save('proveedores',state.editing.proveedor,{nombre:required('prov-nombre'),contacto:optional('prov-contacto'),telefono:optional('prov-tel'),email:optional('prov-email')});});
bind('cliente',async()=>{guard();await save('clientes',state.editing.cliente,{nombre:required('cli-nombre'),telefono:optional('cli-tel'),correo:optional('cli-email'),direccion:optional('cli-direccion')});});
bind('venta',async()=>{guard();if(!state.cart.size)throw Error('Agrega al menos un producto al carrito');
 const payload={p_items:[...state.cart].map(([producto_id,cantidad])=>({producto_id:Number(producto_id),cantidad})),p_cliente_id:optional('venta-cliente')?Number(val('venta-cliente')):null,p_metodo:required('venta-metodo').toUpperCase()};
 const signature=JSON.stringify(payload);if(state.saleRequest&&state.saleRequest.signature!==signature)throw Error('Restablece los datos originales de la solicitud pendiente');
 if(!state.saleRequest){if(!confirm('¿Confirmar esta venta? El inventario se descontará.'))throw Error('Venta no registrada');state.saleRequest={signature,id:crypto.randomUUID()};}
 const result=await db().rpc('registrar_venta_multiple',{...payload,p_solicitud:state.saleRequest.id});
 if(result.error){if(['P0001','42501','22003','22P02','23514','23503'].includes(result.error.code))state.saleRequest=null;throw result.error;}
 state.saleRequest=null;state.cart.clear();renderCart();
});
$('venta-agregar').addEventListener('click',addCart);
window.abrirModalProducto=()=>start('producto');window.abrirModalProveedor=()=>start('proveedor');window.abrirModalCliente=()=>start('cliente');window.abrirModalVenta=saleStart;
for(const k of ['producto','proveedor','cliente','venta'])window['cerrarModal'+k.charAt(0).toUpperCase()+k.slice(1)]=()=>close(k);
const mobileMedia=window.matchMedia('(max-width: 767px)');
let mobileScroll=0;
function setMobileMenu(open,restoreFocus=true){
 open=Boolean(open&&mobileMedia.matches);
 const wasOpen=document.body.classList.contains('prostock-menu-open');
 if(open&&!wasOpen){mobileScroll=window.scrollY;document.body.style.top=-mobileScroll+'px';}
 document.body.classList.toggle('prostock-menu-open',open);
 $('mobile-menu').setAttribute('aria-expanded',String(open));
 $('mobile-menu').setAttribute('aria-label',open?'Cerrar menú de navegación':'Abrir menú de navegación');
 $('mobile-backdrop').hidden=!open;
 if(open){$('prostock-sidebar').setAttribute('role','dialog');$('prostock-sidebar').setAttribute('aria-modal','true');$('mobile-menu-close').focus({preventScroll:true});}
 else{
  $('prostock-sidebar').removeAttribute('role');$('prostock-sidebar').removeAttribute('aria-modal');
  document.body.style.removeProperty('top');
  if(wasOpen){window.scrollTo(0,mobileScroll);if(restoreFocus&&mobileMedia.matches)$('mobile-menu').focus({preventScroll:true});}
 }
}
$('mobile-menu').addEventListener('click',()=>setMobileMenu(!document.body.classList.contains('prostock-menu-open')));
$('mobile-menu-close').addEventListener('click',()=>setMobileMenu(false));
$('mobile-backdrop').addEventListener('click',()=>setMobileMenu(false));
window.prostockMobileNavigate=name=>{$('mobile-section').textContent=name.charAt(0).toUpperCase()+name.slice(1);setMobileMenu(false,false);if(mobileMedia.matches)window.scrollTo(0,0);};
const mediaChanged=()=>setMobileMenu(false,false);
if(mobileMedia.addEventListener)mobileMedia.addEventListener('change',mediaChanged);else mobileMedia.addListener(mediaChanged);
document.addEventListener('keydown',event=>{
 if(!document.body.classList.contains('prostock-menu-open'))return;
 if(event.key==='Escape'){event.preventDefault();setMobileMenu(false);}
 if(event.key==='Tab'){const items=[...$('prostock-sidebar').querySelectorAll('button:not(:disabled):not([hidden])')].filter(b=>b.getClientRects().length);if(!items.length)return;const first=items[0],last=items.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
});
$('contrast-toggle').addEventListener('click',()=>{const on=document.body.classList.toggle('prostock-contrast');$('contrast-toggle').setAttribute('aria-pressed',String(on));$('contrast-toggle').textContent=on?'Desactivar contraste':'Alto contraste';document.dispatchEvent(new Event('prostock-theme-change'));});
document.addEventListener('prostock-theme-change',()=>{if(staff()&&state.loaded)renderDashboardCharts();});
$('dashboard-refresh').addEventListener('click',async()=>{try{guard();await refresh();}catch(e){notify(e);}});
$('dashboard-period').addEventListener('change',()=>{if(staff())renderDashboardCharts();});
for(const button of document.querySelectorAll('[data-dashboard-nav]'))button.addEventListener('click',()=>{const target=button.dataset.dashboardNav;if(!staff())return;if(target==='alertas'){$('dashboard-alertas').focus();$('dashboard-alertas').scrollIntoView({block:'nearest'});return;}if(target==='reportes')Object.assign(reportFilters,{mode:'movimientos',from:'',to:'',kind:''});const nav=[...document.querySelectorAll('#nav-menu .nav-item')].find(x=>x.getAttribute('onclick')?.includes("'"+target+"'"));mostrarSeccion(target,nav);});
$('stock-alarm-open').addEventListener('click',async()=>{
 if(!staff())return;
 const nav=document.querySelector('#nav-menu [onclick*="\'inicio\'"]');
 mostrarSeccion('inicio',nav);
 try{await refresh();}catch(e){notify(e);}
 $('dashboard-alertas').focus();$('dashboard-alertas').scrollIntoView({block:'start'});
});
setInterval(pollStockAlarm,20000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollStockAlarm();});
clear();
})();
