// Prueba de navegador sin credenciales ni escrituras en Supabase.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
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
      assert.equal(await page.locator('#btn-submit-login').isEnabled(), true, 'El SDK debe inicializarse');
      assert.equal(await page.locator('#btn-recover').isVisible(), true);
      assert.equal(await page.evaluate(() => typeof window.prostockInit), 'function');
      assert.equal(await page.evaluate(() => typeof window.prostockUsersSetRole), 'function');
      await page.locator('#login-email').focus();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'login-email');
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
