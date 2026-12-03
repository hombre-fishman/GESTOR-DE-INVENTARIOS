(() => {
'use strict';
const $=id=>document.getElementById(id);
let role=null, epoch=0;
const status=text=>{$('users-status').textContent=text;};
async function call(body){
 const {data,error}=await window.supabaseClient.functions.invoke('prostock-users',{body});
 if(error)throw Error('No fue posible completar la operación. Revisa tu sesión, permisos y configuración de correo.');
 if(data?.error)throw Error(data.error);
 return data;
}
window.prostockUsersSetRole=value=>{
 role=value;epoch++;$('nav-users').hidden=value!=='ADMIN';$('users-list').replaceChildren();status('');
 if(value!=='ADMIN'&&$('seccion-usuarios').classList.contains('seccion-activa'))mostrarSeccion('inicio',document.querySelector('#nav-menu .nav-item'));
};
window.prostockUsersRefresh=async()=>{
 if(role!=='ADMIN')return;
 const current=epoch;status('Consultando directorio...');
 try{
  const data=await call({action:'list'});if(epoch!==current)return;
  const list=$('users-list');list.replaceChildren();
  for(const p of data.profiles||[]){const row=document.createElement('p');row.className='border rounded-lg p-2';row.textContent=(p.nombre||'Sin nombre')+' — '+p.rol;list.append(row);}
  status((data.profiles||[]).length+' perfiles autorizados');
 }catch(e){if(epoch===current)status(e.message);}
};
$('users-refresh').addEventListener('click',window.prostockUsersRefresh);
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