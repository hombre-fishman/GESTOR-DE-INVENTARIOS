import {createClient} from "npm:@supabase/supabase-js@2.119.0";

const SITE = "https://hombre-fishman.github.io/GESTOR-DE-INVENTARIOS/";
const allowed = new Set(["https://hombre-fishman.github.io","http://localhost:8000","http://127.0.0.1:8000","http://localhost:3000","http://127.0.0.1:3000"]);
Deno.serve(async (req: Request) => {
 const origin = req.headers.get("Origin") || "";
 const cors = {"Access-Control-Allow-Origin":allowed.has(origin)?origin:SITE.slice(0,SITE.indexOf("/",8)),"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
 const reply = (status:number,body:object) => new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Método no permitido"});
 try{
  const token=req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return reply(401,{error:"Inicia sesión"});
  const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return reply(503,{error:"Configuración de servidor pendiente"});
  const server=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await server.auth.getUser(token);
  if(authError||!user||user.is_anonymous)return reply(401,{error:"Sesión inválida"});
  const {data:profile,error:roleError}=await server.from("perfiles").select("rol").eq("id",user.id).maybeSingle();
  if(roleError||profile?.rol!=="ADMIN")return reply(403,{error:"Solo administradores"});
  const body=await req.json();
  if(body.action==="list"){
   const {data,error}=await server.from("perfiles").select("id,nombre,rol,created_at").order("nombre").limit(1000);
   if(error)return reply(500,{error:"No se pudo consultar el directorio"});
   // Solo se entregan campos de identidad necesarios, nunca objetos Auth completos.
   const authUsers=new Map<string,{email?:string,email_confirmed_at?:string,last_sign_in_at?:string}>();
   const ids=new Set((data||[]).map(p=>p.id));
   for(let page=1;ids.size>0;page++){
    const result=await server.auth.admin.listUsers({page,perPage:1000});
    if(result.error)return reply(502,{error:"No se pudo consultar el estado de las cuentas"});
    for(const u of result.data.users){if(ids.has(u.id)){authUsers.set(u.id,u);ids.delete(u.id);}}
    if(result.data.users.length<1000)break;
   }
   const profiles=(data||[]).map(p=>{
    const u=authUsers.get(p.id);
    return {...p,email:u?.email||null,last_sign_in_at:u?.last_sign_in_at||null,estado:p.rol==="SUSPENDIDO"?"suspendido":!u?"desconocido":u.email_confirmed_at?"activo":"pendiente"};
   });
   return reply(200,{profiles,canManageAccess:true});
  }
  if(body.action==="suspend"||body.action==="reactivate"){
   const target=typeof body.userId==="string"?body.userId:"";
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target)||target===user.id)return reply(400,{error:"Usuario inválido"});
   const suspend=body.action==="suspend";
   // Cambio condicional: no puede afectar a administradores ni borrar historial.
   const {data,error}=await server.from("perfiles").update({rol:suspend?"SUSPENDIDO":"EMPLEADO"}).eq("id",target).eq("rol",suspend?"EMPLEADO":"SUSPENDIDO").select("id").maybeSingle();
   if(error)return reply(500,{error:"No se pudo cambiar el acceso"});
   if(!data)return reply(409,{error:"Estado de cuenta no válido"});
   return reply(200,{ok:true});
  }
  if(body.action!=="invite")return reply(400,{error:"Acción inválida"});
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
  if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))return reply(400,{error:"Correo inválido"});
  const {data,error}=await server.auth.admin.inviteUserByEmail(email,{redirectTo:SITE+"recuperar.html"});
  if(error?.status===429)return reply(429,{error:"Límite de correos alcanzado"});
  if(error||!data.user)return reply(400,{error:"No se pudo enviar la invitación. Verifica el correo, usuarios existentes y configuración SMTP."});
  const {error:profileError}=await server.from("perfiles").upsert({id:data.user.id,nombre:email.split("@")[0].slice(0,150),rol:"EMPLEADO"},{onConflict:"id",ignoreDuplicates:true});
  if(profileError)return reply(500,{error:"La invitación fue procesada, pero falta aprovisionar el perfil. Contacta al administrador de Supabase; no reenvíes la invitación."});
  return reply(200,{ok:true});
 }catch{return reply(500,{error:"No se pudo procesar la solicitud"});}
});
