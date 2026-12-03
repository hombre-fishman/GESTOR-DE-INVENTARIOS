(() => {
'use strict';
const $=id=>document.getElementById(id);
let role=null,epoch=0,request=0,profiles=[],canManage=false,busy=false;
const status=text=>{$('users-status').textContent=text;};
const labels={activo:'Activo',pendiente:'Pendiente de activación',suspendido:'Suspendido',desconocido:'Sin información'};
function stateOf(p){return p.rol==='SUSPENDIDO'?'suspendido':p.estado==='activo'||p.estado==='pendiente'?p.estado:'desconocido';}
function dateText(value){const d=new Date(value||'');return Number.isNaN(d.getTime())?'No disponible':d.toLocaleString('es-MX',{timeZone:'America/Mexico_City'});}
function el(tag,text,cls){const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;}
async function call(body){
 const {data,error}=await window.supabaseClient.functions.invoke('prostock-users',{body});
 if(error){
  const response=error.context;
  if(response?.status===429)throw Error('Se alcanzó el límite de correos. Intenta más tarde.');
  if(response?.status===401)throw Error('Tu sesión venció. Inicia sesión nuevamente.');
  if(response?.status===403)throw Error('No tienes permiso para esta operación.');
  if(response?.status===409)throw Error('El usuario cambió de estado. Actualiza el directorio.');
  throw Error('No fue posible completar la operación. Revisa la conexión o la configuración de correo.');
 }
 if(data?.error)throw Error('No fue posible completar la operación.');
 return data;
}
function renderUsers(){
 const list=$('users-list');list.replaceChildren();
 if(role!=='ADMIN')return;
 const term=$('users-search').value.trim().toLowerCase(),r=$('users-role-filter').value,s=$('users-state-filter').value;
 const filtered=profiles.filter(p=>(!term||[p.nombre,p.email].some(x=>String(x||'').toLowerCase().includes(term)))&&(!r||p.rol===r)&&(!s||stateOf(p)===s));
 $('users-count').textContent=filtered.length+' de '+profiles.length+' perfiles autorizados';
 $('users-capability').textContent=canManage?'Las suspensiones conservan el historial de operaciones.':'La información ampliada y la suspensión requieren actualizar el servicio de usuarios.';
 for(const p of filtered){
  const row=el('article','','border border-stone-300 rounded-xl p-3 space-y-2');
  const title=el('div','','flex flex-wrap items-center justify-between gap-2');
  title.append(el('strong',(p.nombre||'Sin nombre')+' — '+(p.rol==='SUSPENDIDO'?'EMPLEADO':p.rol),'break-all'),el('span',labels[stateOf(p)],'border rounded-lg px-2 py-1 text-sm font-semibold'));
  row.append(title,el('p','Correo: '+(p.email||'No disponible'),'break-all text-sm'),el('p','Registro: '+dateText(p.created_at)+' · Último acceso: '+dateText(p.last_sign_in_at),'text-sm'));
  if(canManage&&['EMPLEADO','SUSPENDIDO'].includes(p.rol)){
   const suspend=p.rol==='EMPLEADO';
   const b=el('button',suspend?'Suspender acceso':'Reactivar acceso','border rounded-lg px-3 py-2 text-sm');b.type='button';b.disabled=busy;b.dataset.userAction=suspend?'suspend':'reactivate';
   b.addEventListener('click',()=>changeAccess(p,suspend));row.append(b);
  }
  list.append(row);
 }
 if(!filtered.length)list.append(el('p','No hay usuarios que coincidan con los filtros.','p-2'));
}
window.prostockUsersSetRole=value=>{
 role=value;epoch++;request++;profiles=[];canManage=false;busy=false;
 $('nav-users').hidden=value!=='ADMIN';
 const create=$('header-new-product');create.hidden=value!=='ADMIN';create.style.display=value==='ADMIN'?'':'none';
 $('users-list').replaceChildren();$('users-count').textContent='';$('users-capability').textContent='';status('');
 $('users-search').value='';$('users-role-filter').value='';$('users-state-filter').value='';
 $('invite-form').reset();
 if(value!=='ADMIN'&&$('seccion-usuarios').classList.contains('seccion-activa'))mostrarSeccion('inicio',document.querySelector('#nav-menu .nav-item'));
};
window.prostockUsersRefresh=async()=>{
 if(role!=='ADMIN')return;
 const current=epoch,seq=++request;status('Consultando directorio...');
 try{
  const data=await call({action:'list'});if(epoch!==current||seq!==request)return;
  profiles=Array.isArray(data.profiles)?data.profiles:[];canManage=data.canManageAccess===true;
  renderUsers();status(profiles.length+' perfiles autorizados');
 }catch(e){if(epoch===current&&seq===request){profiles=[];canManage=false;renderUsers();status(e.message);}}
};
async function changeAccess(p,suspend){
 if(role!=='ADMIN'||!canManage||busy)return;
 if(!confirm((suspend?'¿Suspender el acceso de ':'¿Reactivar el acceso de ')+(p.nombre||p.email)+'?'))return;
 const current=epoch;busy=true;renderUsers();status('Actualizando acceso...');
 try{await call({action:suspend?'suspend':'reactivate',userId:p.id});if(epoch===current){await window.prostockUsersRefresh();status(suspend?'Acceso suspendido.':'Acceso reactivado.');}}
 catch(e){if(epoch===current)status(e.message);}finally{if(epoch===current){busy=false;renderUsers();}}
}
$('users-refresh').addEventListener('click',window.prostockUsersRefresh);
$('users-search').addEventListener('input',renderUsers);
$('users-role-filter').addEventListener('change',renderUsers);
$('users-state-filter').addEventListener('change',renderUsers);
$('users-clear').addEventListener('click',()=>{$('users-search').value='';$('users-role-filter').value='';$('users-state-filter').value='';renderUsers();});
$('invite-form').addEventListener('submit',async event=>{
 event.preventDefault();if(role!=='ADMIN')return;
 const email=$('invite-email').value.trim();
 if(!confirm('¿Enviar invitación a '+email+' como empleado?'))return;
 const current=epoch,button=event.currentTarget.querySelector('button[type="submit"]');
 button.disabled=true;status('Procesando invitación...');
 try{await call({action:'invite',email});if(current===epoch){event.target.reset();await window.prostockUsersRefresh();status('Invitación procesada por Supabase. El destinatario debe revisar su correo.');}}
 catch(e){if(current===epoch)status(e.message);}finally{button.disabled=false;}
});
const toggle=$('dark-toggle');
function theme(on){document.body.classList.toggle('prostock-dark',on);toggle.setAttribute('aria-pressed',String(on));toggle.textContent=on?'Modo claro':'Modo oscuro';document.dispatchEvent(new Event('prostock-theme-change'));}
try{theme(localStorage.getItem('prostock-dark')==='true');}catch{theme(false);}
toggle.addEventListener('click',()=>{const on=!document.body.classList.contains('prostock-dark');theme(on);try{localStorage.setItem('prostock-dark',String(on));}catch{}});
window.prostockUsersSetRole(null);
})();