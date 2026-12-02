// README screenshots with fictional demo data, in Spanish and English.
// Usage: npm run dev (another terminal) && node scripts/screenshots.mjs   (E2E_CHANNEL=chrome to use installed Chrome)
// Pass --hero-only to rebuild the banners from the saved dashboards.
// Writes assets/screenshots/{es,en}/*.png and assets/brand/readme-hero-{es,en}.png. No real data is used.
import { createRequire } from 'node:module';
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const URL = process.env.E2E_URL ?? 'http://127.0.0.1:1420/';
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL });
const staging = mkdtempSync(join(tmpdir(), 'monto-readme-'));

const T = {
  es: { start: 'Comenzar', cont: 'Continuar', next: 'Siguiente', skip: 'No tengo este gasto', result: 'Ver resultado', go: 'Ir a mi panel', name: 'Ej. Carlos', family: 'Familia', household: 'Ej. Familia Rodríguez', other: 'Nombre 1', employer: 'Ej. Empresa Ejemplo, S.A.', first: 'Primera quincena', housing: 'Vivienda (alquiler o hipoteca)', balance: 'Saldo inicial', ready: 'Saldo disponible',
    d: { rent: 'Alquiler apartamento', grocery: 'Super 99', fuel: 'Gasolina Puma', power: 'ENSA electricidad', net: 'Cable Onda internet', cinema: 'Cinépolis', food: 'Restaurante El Trapiche', pharmacy: 'Farmacia Arrocha', netflix: 'Netflix', emergency: 'Fondo de emergencia', trip: 'Viaje a Boquete', car: 'Préstamo de auto', card: 'Visa Banco General', cash: 'Efectivo', school: 'Colegiatura', freelance: 'Diseño web freelance' } },
  en: { start: 'Get started', cont: 'Continue', next: 'Next', skip: "I don't have this expense", result: 'See result', go: 'Go to my dashboard', name: 'E.g. Carlos', family: 'Family', household: 'E.g. The Rodríguez Family', other: 'Name 1', employer: 'E.g. Example Company Inc.', first: 'First payday', housing: 'Housing (rent or mortgage)', balance: 'Opening balance', ready: 'Available balance',
    d: { rent: 'Apartment rent', grocery: 'Super 99 groceries', fuel: 'Puma fuel', power: 'ENSA electricity', net: 'Cable Onda internet', cinema: 'Cinépolis', food: 'El Trapiche restaurant', pharmacy: 'Arrocha pharmacy', netflix: 'Netflix', emergency: 'Emergency fund', trip: 'Trip to Boquete', car: 'Car loan', card: 'Banco General Visa', cash: 'Cash', school: 'School tuition', freelance: 'Freelance web design' } },
};

const captureLanguages = process.argv.includes('--hero-only') ? [] : ['es', 'en'];
for (const lang of captureLanguages) {
  const t = T[lang];
  const out = join(staging, lang);
  mkdirSync(out, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 980 }, locale: lang === 'es' ? 'es-PA' : 'en-US', reducedMotion: 'reduce' });
  await ctx.addInitScript((language) => {
    localStorage.setItem('monto:lang', language);
    localStorage.setItem('monto:tour-done', '1');
    localStorage.setItem('monto:nav-pinned', '1');
  }, lang);
  const page = await ctx.newPage();
  const shot = async (name, wait = 1200) => {
    await page.mouse.move(5, 5);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: join(out, `${name}.png`) });
  };
  const btn = (name) => page.getByRole('button', { name, exact: true }).first().click();
  const reportFailure = async (error) => {
    await page.screenshot({ path: join(out, 'error.png') });
    console.error((await page.locator('body').innerText()).slice(-2200));
    await browser.close();
    throw error;
  };

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.getByRole('button', { name: t.start }).waitFor({ timeout: 60_000 }).catch(reportFailure);
  if (lang === 'es') await shot('onboarding-welcome');
  await btn(t.start);
  await btn(t.cont);
  await page.getByPlaceholder(t.name).fill('Carlos Rodríguez');
  await page.getByText(t.family, { exact: true }).first().click();
  await page.getByPlaceholder(t.household).fill(lang === 'es' ? 'Familia Rodríguez' : 'The Rodríguez Family');
  await page.getByPlaceholder(t.other).fill('Ana');
  await btn(t.cont);
  await btn(t.cont);
  await page.getByPlaceholder(t.employer).fill(lang === 'es' ? 'Empresa Ejemplo, S.A.' : 'Example Company Inc.');
  await page.getByRole('textbox', { name: t.first }).fill('1250');
  if (lang === 'es') await shot('onboarding-salary');
  await btn(t.cont);
  await page.getByRole('textbox', { name: t.housing }).fill('650');
  await btn(t.next);
  // Wait for each question's enter animation so the value lands in the right field.
  for (const v of ['85', '30', '7', '55', '520', '140']) { await page.waitForTimeout(450); await page.getByRole('textbox').first().fill(v); await btn(t.next); }
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(450); await btn(t.skip); }
  await page.waitForTimeout(450);
  await btn(t.next); // subscriptions: none
  await btn(t.result);
  if (lang === 'es') await shot('onboarding-expenses');
  await btn(t.cont);
  await page.getByRole('textbox', { name: t.balance }).fill('3480');
  await btn(t.cont);
  await btn(t.cont);
  await btn(t.go);
  await page.getByText(t.ready).waitFor({ timeout: 30_000 }).catch(reportFailure);

  // Seed months of fictional activity through the app's own data layer.
  await page.evaluate(async ({ lang, d }) => {
    const { useApp } = await import('/src/store/app.ts');
    const fin = await import('/src/db/repo/finance.ts');
    const pl = await import('/src/db/repo/planning.ts');
    const { saveQuote } = await import('/src/db/repo/quotes.ts');
    const { payOccurrences } = await import('/src/domain/salary.ts');
    const { addMonths, addDays, today } = await import('/src/lib/dates.ts');
    const { engine: e, actor: a } = useApp.getState();
    const cat = (icon) => e.get('SELECT id FROM categories WHERE icon = ? AND parent_id IS NULL', [icon])?.id ?? null;
    const main = fin.listAccounts(e)[0];
    const card = fin.createAccount(e, a, { name: d.card, type: 'credit_card', currency: 'PAB', initialBalance: 0, creditLimit: 250000, institution: 'Banco General' });
    fin.createAccount(e, a, { name: d.cash, type: 'cash', currency: 'USD', initialBalance: 18000 });
    const ana = e.get("SELECT id FROM members WHERE is_owner = 0")?.id;
    const now = today();
    const src = pl.listIncomeSources(e)[0];
    const from = addMonths(now, -6);
    pl.updateIncomeSource(e, a, src.id, { startDate: from });
    for (const o of payOccurrences(src.config, from, now)) if (o.date <= now) pl.markPaymentReceived(e, a, src, o, { date: o.date });
    // The next payday arrived early (allowed: received today, never with a future date).
    const nextPay = payOccurrences(src.config, addDays(now, 1), addDays(now, 20))[0];
    if (nextPay) pl.markPaymentReceived(e, a, src, nextPay, { date: now });
    const tx = (date, description, amount, icon, extra = {}) => fin.createTransaction(e, a, { type: 'expense', description, amount, currency: 'PAB', date, categoryId: cat(icon), accountId: main.id, paymentMethod: 'debit', ...extra });
    for (let m = 5; m >= 0; m--) {
      const base = addMonths(`${now.slice(0, 7)}-01`, -m);
      const elapsed = Number(now.slice(8, 10));
      // Current month: fit the month's activity into the days already elapsed so the dashboard isn't empty.
      const day = (n) => addDays(base, (m === 0 ? ((n - 1) % elapsed) + 1 : n) - 1);
      const j = (n) => 1 + ((m * 7 + n * 3) % 9) / 10;
      const add = (n, ...r) => { const x = day(n); if (x) tx(x, ...r); };
      add(1, d.rent, 65000, 'home', { paymentMethod: 'ach' });
      add(3, d.grocery, Math.round(11850 * j(1)), 'food');
      add(10, d.grocery, Math.round(9640 * j(2)), 'food', { scope: 'family' });
      add(17, d.grocery, Math.round(10220 * j(3)), 'food', { scope: 'family', memberId: ana });
      add(24, d.grocery, Math.round(8760 * j(4)), 'food');
      add(6, d.fuel, Math.round(4500 * j(5)), 'transport', { accountId: card.id, paymentMethod: 'credit' });
      add(20, d.fuel, Math.round(4200 * j(6)), 'transport', { accountId: card.id, paymentMethod: 'credit' });
      add(12, d.power, Math.round(8500 * j(7)), 'utilities', { paymentMethod: 'ach' });
      add(15, d.net, 5499, 'internet', { paymentMethod: 'ach' });
      add(14, d.food, Math.round(3850 * j(8)), 'food', { accountId: card.id, paymentMethod: 'credit' });
      add(22, d.cinema, 2400, 'fun', { paymentMethod: 'yappy' });
      if (m % 2 === 0) add(8, d.pharmacy, Math.round(2275 * j(9)), 'health');
      add(5, d.school, 18000, 'education', { scope: 'family', memberId: ana, paymentMethod: 'ach' });
      if (m % 3 === 1 || m === 0) { const x = day(18); if (x) fin.createTransaction(e, a, { type: 'income', description: d.freelance, amount: 45000, currency: 'PAB', date: x, categoryId: cat('freelance'), accountId: main.id, paymentMethod: 'yappy' }); }
    }
    for (const [icon, amt] of [['food', 45000], ['transport', 15000], ['fun', 8000], ['utilities', 15000]]) pl.upsertBudget(e, a, { categoryId: cat(icon), amount: amt, scope: icon === 'food' ? 'family' : 'personal' });
    const g1 = pl.createGoal(e, a, { name: d.emergency, kind: 'emergency', target: 300000, currency: 'PAB', targetDate: addMonths(now, 10), scope: 'personal' });
    const g2 = pl.createGoal(e, a, { name: d.trip, kind: 'vacation', target: 120000, currency: 'PAB', targetDate: addMonths(now, 4), scope: 'family' });
    for (let m = 5; m >= 0; m--) { const x = addDays(addMonths(`${now.slice(0, 7)}-01`, -m), 15); if (x <= now) { pl.contributeToGoal(e, a, g1.id, 20000, x); pl.contributeToGoal(e, a, g2.id, 12000, x); } }
    const car = pl.createDebt(e, a, { name: d.car, kind: 'auto', principal: 1450000, currency: 'PAB', annualRate: 7.5, termMonths: 60, startDate: addMonths(now, -14), paymentDay: 10, lender: 'Banistmo', accountId: main.id, scope: 'personal' });
    for (let m = 13; m >= 0; m--) { const x = addDays(addMonths(`${now.slice(0, 7)}-01`, -m), 9); if (x <= now) pl.payDebt(e, a, car.id, { amount: 29055, date: x, accountId: main.id }); }
    pl.createRecurring(e, a, { kind: 'expense', description: d.netflix, amount: 1599, currency: 'PAB', categoryId: cat('fun'), accountId: card.id, paymentMethod: 'credit', frequency: 'monthly', startDate: addDays(now, 3), autoPost: true, scope: 'family' });
    pl.createRecurring(e, a, { kind: 'expense', description: d.rent, amount: 65000, currency: 'PAB', categoryId: cat('home'), accountId: main.id, paymentMethod: 'ach', frequency: 'monthly', startDate: addMonths(`${now.slice(0, 7)}-01`, 1), autoPost: false, scope: 'family' });
    pl.createReminder(e, a, { title: d.net, amount: 5499, currency: 'PAB', date: addDays(now, 7) });
    const plan = [
      { name: d.rent, amount: 65000, dueDay: 14 },
      { name: d.net, amount: 5499, dueDay: 16 },
      { name: d.power, amount: 8500, dueDay: 22 },
      { name: lang === 'es' ? 'Seguro del hogar' : 'Home insurance', amount: 12500, dueDay: 4 },
    ];
    const month = now.slice(0, 7);
    pl.saveExpensePlan(e, a, plan, a.id, month);
    pl.setPlanPaid(e, a, plan[3], { paid: true, deduct: false, month });
    saveQuote(e, a, {
      company: lang === 'es' ? 'Estudio Ejemplo, S.A.' : 'Example Studio Inc.',
      companyId: 'DEMO-2026-01', phone: '+507 0000-0000', email: 'studio@example.com',
      terms: { kind: 'split', percent: 50 }, issuer: 'Carlos Rodríguez', cedula: 'DEMO-001', ruc: '',
      bank: lang === 'es' ? 'Banco Ejemplo' : 'Example Bank', accountType: 'savings', account: '000-000000-0',
      lines: [{ description: d.freelance, cents: 7500, basis: 'hour', hundredths: 800 }],
    });
    await e.flush();
  }, { lang, d: t.d });

  const go = (route) => page.evaluate(async (r) => { const { useApp } = await import('/src/store/app.ts'); useApp.getState().go(r); }, route);
  const routes = ['dashboard', 'transactions', 'income', 'budgets', 'goals', 'family', 'reports', 'quotes'];
  if (lang === 'es') routes.push('accounts', 'debts', 'calendar', 'insights');
  for (const r of routes) { await go(r); await shot(r, 1100); }
  await go('plan');
  await page.getByRole('tab', { name: lang === 'es' ? 'Próximos pagos' : 'Upcoming payments', exact: true }).waitFor();
  await shot('plan');
  await page.getByRole('tab', { name: lang === 'es' ? 'Calendario' : 'Calendar', exact: true }).click();
  await shot('plan-calendar');
  const appearance = (theme, palette) => page.evaluate(async (prefs) => {
    const { useApp } = await import('/src/store/app.ts');
    const { setPrefs } = await import('/src/db/repo/core.ts');
    setPrefs(useApp.getState().engine, prefs);
  }, { theme, palette });
  await go('settings');
  await btn(lang === 'es' ? 'Apariencia' : 'Appearance');
  await shot('appearance');
  await appearance('dark', 'mica');
  await page.waitForFunction(() => document.documentElement.matches('.dark.theme-mica'));
  await go('dashboard');
  await shot('dashboard-dark');
  if (lang === 'es') {
    await go('plan');
    await shot('plan-dark');
  }
  await ctx.close();
  console.log(`Capturas preparadas: ${lang}`);
}

// Stage images outside Vite's watched files until both browser sessions are done.
const logo = readFileSync('assets/brand/app-icon.svg', 'utf8');
const shotB64 = (lang, n) => readFileSync(captureLanguages.length ? join(staging, lang, `${n}.png`) : `assets/screenshots/${lang}/${n}.png`).toString('base64');
const heroFont = readFileSync('node_modules/@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2').toString('base64');
for (const lang of ['es', 'en']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 560 } });
  const tag = lang === 'es' ? ['Tus finanzas,', 'en orden.', 'Organiza ingresos, gastos y ahorros en un solo lugar.'] : ['Your finances,', 'in order.', 'Organize income, expenses and savings in one place.'];
  await page.setContent(`<!doctype html><html><head><style>
    @font-face{font-family:Inter Tight;src:url(data:font/woff2;base64,${heroFont});font-weight:100 900}
    *{box-sizing:border-box;margin:0}
    body{width:1280px;height:560px;overflow:hidden;position:relative;font-family:Inter Tight,'Segoe UI',sans-serif;color:#EDF8F2;background:radial-gradient(ellipse at 82% 105%,#36786B 0%,transparent 53%),radial-gradient(ellipse at 0% 0%,#1B514A 0%,#102C29 45%,#0B1F1D 88%)}
    .left{position:absolute;left:64px;top:0;bottom:0;width:420px;display:flex;flex-direction:column;justify-content:center}
    .brand{display:flex;align-items:center;gap:14px}.brand svg{width:54px;height:54px}.brand b{font-size:42px;letter-spacing:-.06em;font-weight:750}
    h1{font-size:65px;line-height:.99;letter-spacing:-.06em;font-weight:650;margin-top:33px}h1 span{color:#FFD388}
    p{max-width:295px;margin-top:23px;font-size:23px;line-height:1.35;color:#C4DCD2}
    .shot{position:absolute;left:510px;top:49px;width:724px;border-radius:19px;border:1px solid #82AA9F;overflow:hidden;background:#E8F1EE;box-shadow:0 28px 64px #071C1890;transform:perspective(1600px) rotateY(-6deg) rotateX(2deg);transform-origin:left center}
    .shot img{display:block;width:100%}
    .bar{height:29px;background:#182D29;color:#C9DCD4;display:flex;align-items:center;justify-content:space-between;padding:0 16px;font-size:11px}
    .controls{font-size:13px;letter-spacing:6px}
  </style></head><body>
    <div class="left"><div class="brand">${logo}<b>monto</b></div><h1>${tag[0]}<br><span>${tag[1]}</span></h1><p>${tag[2]}</p></div>
    <div class="shot"><div class="bar"><span>Monto</span><span class="controls">− □ ×</span></div><img src="data:image/png;base64,${shotB64(lang, 'dashboard')}"></div>
  </body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(staging, `readme-hero-${lang}.png`) });
  await page.close();
}
await browser.close();
for (const lang of captureLanguages) cpSync(join(staging, lang), `assets/screenshots/${lang}`, { recursive: true });
for (const lang of ['es', 'en']) cpSync(join(staging, `readme-hero-${lang}.png`), `assets/brand/readme-hero-${lang}.png`);
console.log('Capturas listas');
