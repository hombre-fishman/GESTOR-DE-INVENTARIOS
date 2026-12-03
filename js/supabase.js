const SUPABASE_URL = "https://xxfgmsrsgnqlzwsbsjjv.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_wZj42hB9EhFTZ0DU2JDsYw__NI5jPBz";

// Solo se utiliza una clave pública; las credenciales privilegiadas quedan en el servidor.
// No imprimir sesiones: contienen tokens de acceso y de actualización.
window.supabaseClient = null;
try {
    if (typeof window.supabase?.createClient !== 'function') {
        throw new Error('No se cargó la biblioteca de Supabase');
    }
    window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
} catch (error) {
    console.error('No se pudo inicializar el servicio de autenticación.');
}
