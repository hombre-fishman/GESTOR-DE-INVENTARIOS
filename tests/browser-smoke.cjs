// Prueba de navegador sin credenciales ni escrituras en Supabase.
const engines = require('playwright');
const browserName=process.env.PROSTOCK_BROWSER||'chromium';
if(!['chromium','firefox','webkit'].includes(browserName))throw Error('Navegador no soportado');
const chromium=engines[browserName];
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of [{width:1280,height:800},{width:375,height:812}]) {
      const context = await browser.newContext({viewport});
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://127.0.0.1:8000/', {waitUntil:'domcontentloaded',timeout:90000});
      await page.locator('#pantalla-login').waitFor({state:'visible'});
      await page.waitForFunction(() => window.supabaseClient !== null && typeof window.supabaseClient === 'object', {timeout:20000});
      assert.equal(await page.locator('#dashboard-app').isVisible(), false, 'El panel debe estar oculto sin sesión');
      assert.equal(await page.locator('#login-email').isVisible(), true);
      assert.equal(await page.locator('#login-password').isVisible(), true);
      await page.waitForFunction(()=>!document.getElementById('btn-submit-login').disabled);
      assert.equal(await page.locator('#btn-submit-login').isEnabled(), true, 'El SDK debe inicializarse');
      if(process.env.PROSTOCK_OPTIMIZED==='1')assert.equal(await page.evaluate(()=>typeof window.Chart),'undefined','Chart.js no debe cargarse antes de iniciar sesión');
      assert.equal(await page.locator('#btn-recover').isVisible(), true);
      assert.equal(await page.evaluate(() => typeof window.prostockInit), 'function');
      assert.equal(await page.evaluate(() => typeof window.prostockUsersSetRole), 'function');
      await page.locator('#login-email').focus();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'login-email');
      // Comprobar el panel con una sesión simulada, sin escribir ni autenticar en Supabase.
      await page.evaluate(async () => {
        const data = {
          perfiles:[{rol:'ADMIN'}],
          productos:[{id:1,nombre:'Producto simulado',codigo:'SIM-1',categoria_id:1,stock:10,stock_minimo:2,precio_venta:150,activo:true}],
          categorias:[{id:1,nombre:'Categoría simulada',activo:true}],
          proveedores:[],clientes:[],ventas:[],detalle_ventas:[],movimientos_inventario:[],actividad_inventario:[]
        };
        window.__prostockTestData=data;
        window.supabaseClient = {from(table){
          const rows=data[table];
          if(!rows)throw new Error('Consulta no prevista: '+table);
          const result={data:rows,error:null};let selected=rows;
          const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,gte:(key,value)=>{selected=selected.filter(r=>r[key]>=value);(window.__prostockQueryWindows??=[]).push({table,key,value});return q;},range:(from,to)=>Promise.resolve({data:selected.slice(from,to+1),error:null}),
            single:()=>Promise.resolve({data:rows[0],error:null}),maybeSingle:()=>Promise.resolve({data:rows[0]||null,error:null}),then:(resolve,reject)=>Promise.resolve(result).then(resolve,reject)};
          return q;
        }};
        document.getElementById('pantalla-login').classList.add('hidden');
        document.getElementById('dashboard-app').classList.remove('hidden');
        await window.prostockInit({id:'test-theme'});
        // Mantener el cliente simulado durante estas pruebas.
      });
      await page.waitForFunction(() => document.getElementById('dash-products').textContent === '1' && !!window.Chart?.getChart('chart-ventas'));
      const themeInfo=()=>page.evaluate(()=>{
        const rgb=x=>x.match(/[\d.]+/g).slice(0,3).map(Number);
        const luminance=x=>rgb(x).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
        const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
        const pairs=[...document.querySelectorAll('.metric-icon')].map(e=>ratio(getComputedStyle(e.querySelector('svg')||e).color,getComputedStyle(e).backgroundColor));
        const primary=[...document.querySelectorAll('header button.bg-indigo-600,header button.bg-emerald-700')].map(e=>ratio(getComputedStyle(e.querySelector('span')||e).color,getComputedStyle(e).backgroundColor));
        const chart=window.Chart.getChart('chart-ventas');
        return {icons:pairs,primary,chartInk:chart.options.scales.y.ticks.color,legend:window.Chart.getChart('chart-categorias').options.plugins.legend.labels.color,profile:getComputedStyle(document.querySelector('#prostock-sidebar > div:last-child')).backgroundColor};
      });
      await page.locator('#dark-toggle').click();
      let colors=await themeInfo();
      assert.equal(colors.icons.length,6);
      assert.ok(colors.icons.every(x=>x>=4.5),'Iconos legibles en modo oscuro');
      assert.ok(colors.primary.length===2&&colors.primary.every(x=>x>=4.5),'Botones principales legibles en modo oscuro');
      assert.equal(colors.chartInk,'#e2e8f0');
      assert.equal(colors.legend,'#e2e8f0');
      assert.equal(colors.profile,'rgb(31, 41, 55)');
      await page.locator('#dark-toggle').click();
      await page.locator('#contrast-toggle').click();
      colors=await themeInfo();
      assert.ok(colors.icons.every(x=>x>=4.5),'Iconos legibles en alto contraste');
      assert.ok(colors.primary.every(x=>x>=4.5),'Botones principales legibles en alto contraste');
      assert.equal(colors.chartInk,'#111111');
      assert.equal(colors.legend,'#111111');
      await page.locator('#contrast-toggle').click();
      console.log('Aprobado: temas, iconos, botones y gráficas con datos simulados');
      // Verificar los tres umbrales, prioridad crítica y resolución de la alarma.
      assert.equal(await page.locator('#stock-alarm').isVisible(),false,'Sin alarmas con stock suficiente');
      await page.evaluate(()=>{
        const data=window.__prostockTestData;
        const base=data.productos[0];
        data.productos=[
          {...base,id:1,nombre:'Agotado de prueba',stock:0,stock_minimo:5},
          {...base,id:2,nombre:'Bajo de prueba',stock:2,stock_minimo:5},
          {...base,id:3,nombre:'Mínimo de prueba',stock:5,stock_minimo:5},
          {...base,id:4,nombre:'Inactivo de prueba',stock:0,stock_minimo:5,activo:false}
        ];
      });
      await page.locator('#dashboard-refresh').click();
      await page.waitForFunction(()=>document.getElementById('dash-alerts').textContent==='3');
      assert.equal(await page.locator('#stock-alarm').getAttribute('data-level'),'agotado');
      assert.match(await page.locator('#stock-alarm-message').innerText(),/1 sin existencias.*1 por debajo del mínimo.*1 en el stock mínimo/);
      assert.equal(await page.locator('#dash-low-list .stock-level').count(),3);
      for(const level of ['agotado','bajo','minimo'])assert.equal(await page.locator('#dash-low-list .stock-level[data-level="'+level+'"]').count(),1);
      await page.evaluate(()=>mostrarSeccion('productos',document.querySelector('#nav-menu [onclick*="productos"]')));
      assert.equal(await page.locator('#stock-alarm').isVisible(),true,'Alarma visible fuera de Inicio');
      await page.evaluate(()=>{
        const p=window.__prostockTestData.productos;
        p[0].stock=10;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForFunction(()=>document.getElementById('stock-alarm').dataset.level==='bajo');
      await page.locator('#stock-alarm-open').click();
      await page.waitForFunction(()=>document.getElementById('seccion-inicio').classList.contains('seccion-activa')&&document.getElementById('dash-alerts').textContent==='2');
      await page.evaluate(()=>{window.__prostockTestData.productos[1].stock=10;});
      await page.locator('#dashboard-refresh').click();
      await page.waitForFunction(()=>document.getElementById('stock-alarm').dataset.level==='minimo');
      await page.evaluate(()=>{window.__prostockTestData.productos[2].stock=10;});
      await page.locator('#dashboard-refresh').click();
      await page.waitForFunction(()=>document.getElementById('stock-alarm').hidden&&document.getElementById('dash-alerts').textContent==='0');
      console.log('Aprobado: alarma, niveles de stock, consulta fuera de Inicio y resolución automática');

      // Inicio consulta únicamente ventanas recientes; el histórico sigue disponible en Reportes.
      await page.evaluate(async()=>{
        const d=window.__prostockTestData;
        d.ventas=[{id:99,cliente_id:null,total:40,metodo_pago:'EFECTIVO',estado:'COMPLETADA',created_at:'2020-01-01T12:00:00Z'}];
        d.movimientos_inventario=[{id:99,producto_id:1,tipo:'ENTRADA',cantidad:8,motivo:'Histórico',created_at:'2020-01-01T12:00:00Z'}];
        window.__prostockQueryWindows=[];
        await window.prostockHomeRefresh();
      });
      await page.waitForFunction(()=>['ventas','movimientos_inventario'].every(t=>window.__prostockQueryWindows.some(q=>q.table===t&&q.key==='created_at')));
      assert.equal(await page.locator('#dash-movements').innerText(),'0');
      await page.evaluate(async()=>{mostrarSeccion('reportes',document.querySelector('#nav-menu [onclick*="reportes"]'));await window.prostockReportsRefresh();});
      assert.match(await page.locator('#seccion-reportes').innerText(),/\$40\.00/);
      await page.evaluate(()=>{window.__prostockTestData.ventas=[];window.__prostockTestData.movimientos_inventario=[];mostrarSeccion('inicio',document.querySelector('#nav-menu [onclick*="inicio"]'));});
      console.log('Aprobado: ventana de consultas recientes e historial completo');

      // Navegación móvil y paginación: 45 productos, máximo 20 filas visibles.
      await page.evaluate(async()=>{
        const d=window.__prostockTestData,base=d.productos[0];
        d.productos=Array.from({length:45},(_,i)=>({...base,id:i+1,nombre:'Producto '+(i+1),codigo:'SIM-'+(i+1),stock:10}));
        await window.prostockInit({id:'test-theme-paging'});
      });
      if(viewport.width<768){
        await page.locator('#mobile-menu').click();
        assert.equal(await page.locator('#prostock-sidebar').isVisible(),true);
        assert.equal(await page.locator('#mobile-menu').getAttribute('aria-expanded'),'true');
        await page.locator('#nav-menu button').filter({hasText:'Productos'}).click();
        assert.equal(await page.locator('#mobile-menu').getAttribute('aria-expanded'),'false');
        assert.equal(await page.locator('#prostock-sidebar').isVisible(),false);
        await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
        assert.equal(await page.locator('#mobile-menu').isVisible(),true);
        assert.equal(await page.evaluate(()=>document.getElementById('mobile-menu').getBoundingClientRect().top>=0),true);
      }else await page.evaluate(()=>mostrarSeccion('productos',document.querySelector('#nav-menu [onclick*="productos"]')));
      const productTable=page.locator('#seccion-productos');
      assert.equal(await productTable.locator('tbody tr').count(),20);
      await productTable.getByRole('button',{name:'Siguiente',exact:true}).click();
      assert.equal(await productTable.locator('tbody tr').count(),20);
      assert.match(await productTable.locator('tbody tr').first().innerText(),/Producto 21/);
      await productTable.getByRole('searchbox').fill('SIM-45');
      assert.equal(await productTable.locator('tbody tr').count(),1);
      assert.match(await productTable.locator('tbody tr').first().innerText(),/Producto 45/);
      console.log('Aprobado: navegación móvil y búsqueda de productos paginados');

      // Reportes: canceladas no suman a ingresos ni al ranking.
      await page.evaluate(async()=>{
        const d=window.__prostockTestData;
        d.ventas=[{id:10,cliente_id:null,total:300,metodo_pago:'EFECTIVO',estado:'COMPLETADA',created_at:'2026-12-02T18:00:00Z'},{id:11,cliente_id:null,total:900,metodo_pago:'TARJETA',estado:'CANCELADA',created_at:'2026-12-02T19:00:00Z'}];
        d.detalle_ventas=[{id:1,venta_id:10,producto_id:1,cantidad:2,subtotal:300},{id:2,venta_id:11,producto_id:2,cantidad:6,subtotal:900}];
        d.movimientos_inventario=[{id:1,producto_id:1,tipo:'ENTRADA',cantidad:10,motivo:'Prueba',created_at:'2026-12-02T18:00:00Z'}];
        mostrarSeccion('reportes',document.querySelector('#nav-menu [onclick*="reportes"]'));
        await window.prostockReportsRefresh();
      });
      const report=page.locator('#seccion-reportes');
      await page.waitForFunction(()=>document.getElementById('seccion-reportes').textContent.includes('Detalle del ranking'));
      assert.match(await report.innerText(),/Importe de ventas completadas\s*\$300\.00/);
      assert.match(await report.innerText(),/Productos más vendidos/);
      assert.equal(await report.getByRole('button',{name:'Exportar ranking CSV'}).count(),1);
      await page.locator('#report-kind').selectOption('CANCELADA');
      assert.match(await report.innerText(),/Importe de ventas completadas\s*\$0\.00/);
      await page.locator('#report-kind').selectOption('');
      await page.locator('#report-from').fill('2026-12-03');
      await page.locator('#report-from').dispatchEvent('change');
      assert.match(await report.innerText(),/Importe de ventas completadas\s*\$0\.00/);
      await report.getByRole('button',{name:'Limpiar filtros'}).click();
      await page.locator('#report-mode').selectOption('inventario');
      assert.match(await report.innerText(),/Valor potencial a precio de venta/);
      await page.locator('#report-mode').selectOption('movimientos');
      assert.match(await report.innerText(),/Unidades de entrada\s*10/);
      console.log('Aprobado: reportes, filtros y exclusión de ventas canceladas');

      // Directorio y permisos visuales usando respuestas simuladas.
      await page.evaluate(async ()=>{
        window.supabaseClient.functions={invoke:async(_name,{body})=>({
          data:body.action==='list'?{canManageAccess:true,profiles:[
            {id:'admin',nombre:'Admin simulado',rol:'ADMIN',estado:'activo',email:'admin@example.com'},
            {id:'staff',nombre:'Empleado simulado',rol:'EMPLEADO',estado:'pendiente',email:'staff@example.com'},
            {id:'blocked',nombre:'Suspendido simulado',rol:'SUSPENDIDO',estado:'suspendido',email:'blocked@example.com'}
          ]}:{ok:true},error:null})};
        mostrarSeccion('usuarios',document.getElementById('nav-users'));
        await window.prostockUsersRefresh();
      });
      assert.equal(await page.locator('#header-new-product').isVisible(),true);
      assert.equal(await page.locator('#users-list article').count(),3);
      assert.equal(await page.locator('#users-list [data-user-action]').count(),2);
      await page.locator('#users-search').fill('staff@example.com');
      assert.equal(await page.locator('#users-list article').count(),1);
      await page.locator('#users-clear').click();
      await page.locator('#users-state-filter').selectOption('suspendido');
      assert.equal(await page.locator('#users-list article').count(),1);
      assert.equal(await page.locator('#users-list [data-user-action="reactivate"]').count(),1);
      await page.evaluate(async()=>{window.__prostockTestData.perfiles=[{rol:'EMPLEADO'}];await window.prostockInit({id:'staff'});});
      assert.equal(await page.locator('#header-new-product').isVisible(),false);
      assert.equal(await page.locator('#nav-users').isVisible(),false);
      assert.equal(await page.locator('header button[onclick="abrirModalVenta()"]').isVisible(),true);
      assert.equal(await page.locator('#users-list article').count(),0);
      await page.evaluate(async()=>{mostrarSeccion('reportes',document.querySelector('#nav-menu [onclick*="reportes"]'));await window.prostockReportsRefresh();});
      assert.equal(await report.getByRole('button',{name:'Exportar CSV',exact:true}).count(),0);
      assert.match(await report.innerText(),/Tus ventas/);
      console.log('Aprobado: directorio y visibilidad según rol');
      await page.evaluate(()=>{
        window.supabaseClient.auth={signOut:async()=>({error:null})};
        window.__prostockTestData.perfiles=[{rol:'SUSPENDIDO'}];
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForFunction(()=>document.getElementById('dashboard-app').classList.contains('hidden'));
      assert.match(await page.locator('#login-error').innerText(),/acceso está suspendido/);
      assert.equal(await page.locator('#dash-products').textContent(),'—');
      assert.equal(await page.locator('#users-list article').count(),0);
      console.log('Aprobado: suspensión de sesión abierta y limpieza del panel');

      await page.goto('http://127.0.0.1:8000/recuperar.html', {waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(() => document.getElementById('status').textContent.includes('Enlace inválido'));
      assert.equal(await page.locator('#password-form').isVisible(), false, 'No aceptar un enlace sin token');
      assert.deepEqual(errors, [], 'Errores JavaScript en navegador');
      await context.close();
      console.log('Aprobado: inicio de sesión y protección de recuperación en '+viewport.width+'px');
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
