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
   const {data,error}=await server.from("perfiles").select("id,nombre,rol").order("nombre").limit(1000);
   if(error)return reply(500,{error:"No se pudo consultar el directorio"});
   return reply(200,{profiles:data});
  }
  if(body.action!=="invite")return reply(400,{error:"Acción inválida"});
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
  if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))return reply(400,{error:"Correo inválido"});
  const {data,error}=await server.auth.admin.inviteUserByEmail(email,{redirectTo:SITE+"recuperar.html"});
  if(error||!data.user)return reply(400,{error:"No se pudo enviar la invitación. Verifica el correo, usuarios existentes y configuración SMTP."});
  const {error:profileError}=await server.from("perfiles").upsert({id:data.user.id,nombre:email.split("@")[0].slice(0,150),rol:"EMPLEADO"},{onConflict:"id",ignoreDuplicates:true});
  if(profileError)return reply(500,{error:"La invitación fue procesada, pero falta aprovisionar el perfil. Contacta al administrador de Supabase; no reenvíes la invitación."});
  return reply(200,{ok:true});
 }catch{return reply(500,{error:"No se pudo procesar la solicitud"});}
});
