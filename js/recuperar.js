(() => {
'use strict';
// Capturar el contexto del enlace antes de que el SDK limpie el fragmento.
const params=new URLSearchParams(location.hash.slice(1));
const expected=params.get('access_token');
const type=params.get('type');
const status=document.getElementById('status'),form=document.getElementById('password-form');
document.addEventListener('DOMContentLoaded',async()=>{
 const client=window.supabaseClient;
 if(!client||!expected||!['invite','recovery'].includes(type)){status.textContent='Enlace inválido o vencido. Solicita uno nuevo.';return;}
 try{
  const {data:{session},error}=await client.auth.getSession();
  if(error||!session||session.access_token!==expected)throw Error('Enlace inválido o vencido.');
  const {data:{user},error:authError}=await client.auth.getUser(session.access_token);
  if(authError||!user)throw Error('Enlace inválido o vencido.');
  const userId=user.id;
  history.replaceState(null,'',location.pathname);
  form.hidden=false;status.textContent='Introduce tu nueva contraseña.';
  form.addEventListener('submit',async event=>{
   event.preventDefault();const button=form.querySelector('button');const pass=document.getElementById('password').value;
   if(pass!==document.getElementById('confirm').value){status.textContent='Las contraseñas no coinciden.';return;}
   button.disabled=true;
   try{
    const {data:{user:current},error:check}=await client.auth.getUser();
    if(check||current?.id!==userId)throw Error('La sesión cambió; solicita otro enlace.');
    const {error:updateError}=await client.auth.updateUser({password:pass});
    if(updateError)throw updateError;
    form.reset();form.hidden=true;
    await client.auth.signOut({scope:'local'});
    status.textContent='Contraseña actualizada. Regresa a Prostock e inicia sesión.';
   }catch(e){status.textContent=e.message||'No fue posible actualizar la contraseña.';}finally{button.disabled=false;}
  });
 }catch(e){status.textContent=e.message||'Enlace inválido o vencido.';}
});
})();