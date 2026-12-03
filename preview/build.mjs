import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'..'),stage=path.join(here,'.stage');
const read=name=>fs.readFile(path.join(root,name),'utf8');
const put=async(name,content)=>{const file=path.join(stage,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,content);};
await fs.rm(stage,{recursive:true,force:true});
await fs.mkdir(stage,{recursive:true});

const aliases={'bar-chart-2':'chart-no-axes-column','file-bar-chart-2':'file-chart-column','alert-triangle':'triangle-alert'};
async function inlineIcons(html){
 const regex=/<i\b([^>]*\bdata-lucide="([^"]+)"[^>]*)><\/i>/g;
 let out='',last=0;
 for(const m of html.matchAll(regex)){
  let svg;
  for(const icon of [m[2],aliases[m[2]]].filter(Boolean)){
   if(!/^[a-z0-9-]+$/.test(icon))throw Error('Icono inválido');
   try{svg=await fs.readFile(path.join(here,'node_modules/lucide-static/icons',icon+'.svg'),'utf8');break;}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  if(!svg)throw Error('Icono no encontrado: '+m[2]);
  const cls=m[1].match(/\bclass="([^"]*)"/)?.[1]||'';
  svg=svg.replace(/<svg\b([^>]*)>/,(_,attrs)=>'<svg'+attrs.replace(/\sclass="[^"]*"/g,'')+' class="lucide lucide-'+m[2]+' '+cls+'" aria-hidden="true" focusable="false">');
  out+=html.slice(last,m.index)+svg;last=m.index+m[0].length;
 }
 return out+html.slice(last);
}
let index=await read('index.html'),recover=await read('recuperar.html'),login=await read('js/login.js');
const loginMarkup=login.match(/const loginHTML = \x60([\s\S]*?)\x60;/);
if(!loginMarkup)throw Error('No se encontró el formulario de acceso');
let markup=loginMarkup[1].replace('id="btn-submit-login"','id="btn-submit-login" disabled').replace('id="btn-recover"','id="btn-recover" disabled');
index=index.replace(/<\/body>/,markup+'\n</body>');
login=login.replace(loginMarkup[0],'').replace("document.body.insertAdjacentHTML('beforeend', loginHTML);","if (!document.getElementById('pantalla-login')) throw Error('Formulario ausente');");
login=login.replace('if (window.supabaseClient) {',"if (window.supabaseClient) {\n        document.getElementById('btn-submit-login').disabled=false;\n        document.getElementById('btn-recover').disabled=false;");
// La URL experimental no está autorizada para recibir correos de recuperación.
// Mantener el destino oficial existente, sin modificar Supabase.
login=login.replace("new URL('recuperar.html',location.href).href","'https://hombre-fishman.github.io/GESTOR-DE-INVENTARIOS/recuperar.html'");
const stripScripts=html=>html.replace(/<script\b[^>]*\bsrc="[^"]+"[^>]*>\s*<\/script>/g,'');
index=stripScripts(index).replace(/<link rel="stylesheet" href="css\/style\.css[^"]*">/,'<link rel="stylesheet" href="./app.css">')
 .replace(/@import url\('https:\/\/fonts\.googleapis\.com[^']*'\);/,'')
 .replace("font-family: 'Inter', sans-serif","font-family: 'Inter', system-ui, sans-serif")
 .replace('</head>','<meta name="description" content="PROSTOCK: acceso al sistema de gestión de inventario."><meta name="robots" content="noindex,nofollow"></head>')
 .replace('</body>','<script type="module" src="./main.js"></script></body>');
recover=stripScripts(recover).replace('</head>','<meta name="robots" content="noindex,nofollow"></head>').replace('</body>','<script type="module" src="./recover-entry.js"></script></body>');
index=await inlineIcons(index);
let operations=await read('js/operaciones.js');
const oldChart="if(!window.Chart||!$('seccion-inicio').classList.contains('seccion-activa'))return;";
if(!operations.includes(oldChart))throw Error('No se encontró la carga de gráficas');
operations=operations.replace(oldChart,"if(!$('seccion-inicio').classList.contains('seccion-activa'))return;\n if(!window.Chart){loadDashboardCharts();return;}");
const chartLoader=String.raw`let chartImport=null;
function loadDashboardCharts(){
 if(chartImport)return;
 chartImport=import('./chart-module.js').then(({Chart})=>{
  window.Chart=Chart;
  if(staff()&&state.loaded&&$('seccion-inicio').classList.contains('seccion-activa'))renderDashboardCharts();
 }).catch(()=>{chartImport=null;console.warn('No se pudieron cargar las gráficas; los datos de texto siguen disponibles.');});
}
`;
if(!operations.includes("'use strict';"))throw Error('No se encontró el ámbito de operaciones');
operations=operations.replace("'use strict';","'use strict';\n"+chartLoader);
const supabase="import {createClient} from '@supabase/supabase-js';\nwindow.supabase={createClient};\n"+await read('js/supabase.js');
const users=await read('js/usuarios.js');
const recoveryJs=await read('js/recuperar.js');
await put('index.html',index);await put('recuperar.html',recover);
await put('js/login.js',login);await put('js/operaciones.js',operations);
await put('js/supabase.js',supabase);await put('js/usuarios.js',users);await put('js/recuperar.js',recoveryJs);
await put('js/chart-module.js',"import {Chart,LineController,LineElement,PointElement,CategoryScale,LinearScale,DoughnutController,ArcElement,Legend,Tooltip,Filler} from 'chart.js';\nChart.register(LineController,LineElement,PointElement,CategoryScale,LinearScale,DoughnutController,ArcElement,Legend,Tooltip,Filler);\nexport {Chart};\n");
await put('main.js',[
 ...[300,400,500,600,700].map(weight=>"import '@fontsource/inter/latin-"+weight+".css';"),
 "import './js/supabase.js';","import './js/operaciones.js';","import './js/usuarios.js';","import './js/login.js';"
].join('\n')+'\n');
// La recuperación captura el fragmento antes de inicializar el SDK.
await put('recover-entry.js',"import './js/recuperar.js';\nimport './js/supabase.js';\n");
const content=[{raw:index,extension:'html'},{raw:recover,extension:'html'},... [login,operations,users,recoveryJs].map(raw=>({raw,extension:'js'}))];
const result=await postcss([tailwindcss({content})]).process('@tailwind base;\n@tailwind components;\n@tailwind utilities;\n',{from:undefined});
await put('app.css',result.css+'\n'+await read('css/style.css'));
await build({configFile:false,root:stage,base:'./',publicDir:false,build:{outDir:path.join(here,'dist'),emptyOutDir:true,target:'safari15',cssTarget:'safari15',manifest:true,sourcemap:false,rollupOptions:{input:{index:path.join(stage,'index.html'),recuperar:path.join(stage,'recuperar.html')}}}});
const final=await fs.readFile(path.join(here,'dist/index.html'),'utf8');
if(/cdn\.tailwindcss|unpkg\.com|cdn\.jsdelivr|fonts\.googleapis/.test(final)||!final.includes('id="pantalla-login"'))throw Error('La compilación conserva recursos de bloqueo o falta el formulario');
console.log('Compilación experimental: formulario estático, CSS precompilado, SVG locales y gráficas diferidas.');
