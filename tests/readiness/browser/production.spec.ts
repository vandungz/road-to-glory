import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
type Fixture={email:string;password:string;gameId:string;playerId:string;cookie:string};
const runtimeErrors=new WeakMap<Page,string[]>();
const consoleErrors=new WeakMap<Page,string[]>();
const abortedPrefetches=new WeakMap<Page,Set<string>>();
async function user(index:number):Promise<Fixture>{const users=JSON.parse(await readFile('output/playwright/readiness-secrets/users.private.json','utf8'));return users[index];}
test.beforeEach(async({page})=>{
  const errors:string[]=[];runtimeErrors.set(page,errors);page.on('pageerror',error=>errors.push(error.message));
  const logs:string[]=[];consoleErrors.set(page,logs);page.on('console',async message=>{
    if(message.type()!=='error')return;
    const errors=await Promise.all(message.args().map(arg=>arg.evaluate(value=>value instanceof Error?{name:value.name,message:value.message}:null).catch(()=>null)));
    logs.push(message.text()+' '+JSON.stringify(errors.filter(Boolean)));
  });
  const aborted=new Set<string>();abortedPrefetches.set(page,aborted);
  page.on('requestfailed',request=>{
    if(request.headers().rsc==='1'&&/NS_BINDING_ABORTED|ERR_ABORTED/.test(request.failure()?.errorText||''))aborted.add(request.url().split('?')[0]);
  });
  await page.addInitScript(()=>{
    try {for(const id of ['home','classic','squad','quickSetup','quickPlay','quickSummary'])localStorage.setItem('football-life:guide:'+id+':v1','seen');
    localStorage.setItem('football-life:guide:settings:v3','seen');}catch{}
  });
});
test.afterEach(async({page},info)=>{
  expect(runtimeErrors.get(page)||[],'No uncaught browser exceptions').toEqual([]);
  const logs=consoleErrors.get(page)||[];
  // Full document navigation deliberately cancels background Next prefetches in Firefox.
  const activeLogs=logs.filter(text=>{
    const target=text.match(/^Failed to fetch RSC payload for (\S+)\./)?.[1];
    return !target||!abortedPrefetches.get(page)?.has(target.split('?')[0]);
  });
  const unexpected=info.title.startsWith('Quick network interruption')?activeLogs.filter(text=>!/Failed to (?:fetch|load resource)|NetworkError|Load failed|Fetch API cannot load/i.test(text)):activeLogs;
  expect(unexpected,'No unexpected console errors').toEqual([]);
});
for(const path of ['/','/en','/login','/quick','/settings','/privacy','/terms']){
  test(`${path}: real production route, security headers, keyboard and automatic accessibility`,async({page},info)=>{
    // Scan the readable, settled state; motion behavior has separate regression coverage.
    await page.emulateMedia({reducedMotion:'reduce'});
    const response=await page.goto(path);expect(response?.status()).toBe(200);
    expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response?.headers()['content-security-policy']).not.toContain('unsafe-eval');
    await page.locator('.football-landing-startup').waitFor({state:'hidden'});
    await page.locator('h1').first().waitFor();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(()=>document.activeElement!==document.body)).toBe(true);
    const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    await info.attach('accessibility',{body:JSON.stringify(result.violations,null,2),contentType:'application/json'});
    expect(result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
}
test('production never exposes dev fixtures and unknown routes have genuine 404 status',async({request})=>{
  const marker=await request.get('/__qa/metrics');expect((await marker.json()).fixture).toBe('rtg-readiness');
  const missing=await request.get('/qa-intentionally-missing');expect(missing.status()).toBe(404);
  const dev=await request.get('/dev/design-preview',{maxRedirects:0});expect(dev.status()).toBe(307);
});
test('auth transport rejects cross-origin and malformed requests before credentials',async({request})=>{
  const cross=await request.post('/auth/session',{headers:{Origin:'https://foreign.invalid'},data:{operation:'login'}});expect(cross.status()).toBe(403);
  const wrongType=await request.post('/auth/session',{headers:{Origin:'https://localhost:3443','Content-Type':'text/plain'},data:'{}'});expect(wrongType.status()).toBe(415);
  const invalid=await request.post('/auth/session',{headers:{Origin:'https://localhost:3443'},data:{operation:'admin'}});expect(invalid.status()).toBe(400);
});
test('real session reads only its own squad, tabs respond and logout clears auth cookies',async({page,context},info)=>{
  const owner=await user(500+['chromium','firefox','webkit'].indexOf(info.project.name));
  await page.goto('/login?next=/classic');
  await page.getByLabel('Email',{exact:true}).fill(owner.email);await page.getByLabel('Mật khẩu',{exact:true}).fill(owner.password);
  const loginResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/auth/session');
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForURL(url=>url.pathname==='/classic');
  const cookieHeaders=await (await loginResponse).headerValues('set-cookie');
  expect(cookieHeaders.some(value=>/auth-token=/.test(value)&&/HttpOnly/i.test(value)&&/Secure/i.test(value)&&/SameSite=Lax/i.test(value))).toBe(true);
  const authCookies=(await context.cookies()).filter(c=>/auth-token/.test(c.name));expect(authCookies.length).toBeGreaterThan(0);
  expect(authCookies.every(c=>c.httpOnly&&c.secure)).toBe(true);
  // WebKit's localhost cookie inspection reports None; assert the actual wire policy above.
  if(info.project.name!=='webkit')expect(authCookies.every(c=>c.sameSite==='Lax')).toBe(true);
  await page.goto('/classic/'+owner.gameId);await expect(page.locator('.football-squad-dashboard')).toBeVisible();
  const other=await user(499);const forbidden=await context.request.get('/classic/'+other.gameId);
  const body=await forbidden.text();
  // Next can flush a streamed 200 shell before an async notFound; the payload must still deny access.
  expect([200,404]).toContain(forbidden.status());expect(body).toContain('NEXT_HTTP_ERROR_FALLBACK;404');expect(body).not.toContain('Readiness squad 499');
  await page.goto('/classic/'+owner.gameId+'/draft/0');await expect(page.getByRole('tab',{name:'Thẻ cầu thủ',exact:true})).toBeVisible();
  for(const tab of ['Hợp đồng','Mùa giải','Thẻ cầu thủ'])await page.getByRole('tab',{name:tab,exact:true}).click();
  await page.goto('/settings');
  for(const tab of ['audio','language','security','profile']){await page.locator('#settings-tab-'+tab).click();await expect(page.locator('#settings-panel-'+tab)).toBeVisible();}
  await page.goto('/');await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await expect(page).toHaveURL(/\/login$/);
  expect((await context.cookies()).filter(c=>/auth-token/.test(c.name))).toHaveLength(0);
});
test('Quick network interruption preserves save and retry produces a server result',async({page})=>{
  await page.goto('/quick');await page.getByRole('combobox',{name:'Vị trí',exact:true}).click();await expect(page.getByRole('option',{name:'ST',exact:true})).toBeVisible();await page.keyboard.press('Escape');
  await page.getByLabel('Tên cầu thủ',{exact:true}).fill('Network Fixture');await page.locator('.football-quick-setup__footer button').click();
  const spin=page.locator('.football-quick-mode__action > button');await expect(spin).toBeEnabled();
  const before=await page.evaluate(()=>sessionStorage.getItem('football-life:quick-mode:v5'));
  let fail=true;await page.route('**/quick/play',route=>{if(fail&&route.request().method()==='POST'){fail=false;return route.abort('failed');}return route.continue();});
  const alert=page.locator('.football-quick-mode__action [role=alert]');
  await spin.click();await expect(alert).toBeVisible();expect(await page.evaluate(()=>sessionStorage.getItem('football-life:quick-mode:v5'))).toBe(before);
  await alert.getByRole('button').click();await expect(spin).toBeEnabled();await spin.click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('football-life:quick-mode:v5')!).setupStep)).toBe(1);
  await page.reload();await expect(page.locator('.football-quick-mode__action > button')).toBeEnabled();
});

test('Quick identity waits for initialization and retains the first typed name',async({page})=>{
  let release!:()=>void;const ready=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/quick',async route=>{
    if(route.request().method()==='POST')await ready;
    await route.continue();
  });
  try{
    await page.goto('/quick');const name=page.getByLabel('Tên cầu thủ',{exact:true});
    await expect(name).toBeDisabled();release();await name.fill('First input retained');
    await expect(page.locator('.football-quick-setup__footer button')).toBeEnabled();
    await expect(name).toHaveValue('First input retained');
  }finally{release();}
});
test('stored Quick name is rendered as text rather than executable markup',async({page})=>{
  let dialogs=0;page.on('dialog',dialog=>{dialogs++;void dialog.dismiss();});
  const name='<img src=x onerror=alert(1)>';
  await page.goto('/quick');await page.getByRole('combobox',{name:'Vị trí',exact:true}).click();await expect(page.getByRole('option',{name:'ST',exact:true})).toBeVisible();await page.keyboard.press('Escape');
  await page.getByLabel('Tên cầu thủ',{exact:true}).fill(name);await page.locator('.football-quick-setup__footer button').click();
  await expect(page.getByText(name,{exact:true})).toBeVisible();expect(dialogs).toBe(0);expect(await page.locator('img[src=x]').count()).toBe(0);
});
test('small screens show the supported-device notice without leaking desktop controls',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/quick');
  await expect(page.locator('.football-desktop-notice')).toBeVisible();await expect(page.locator('.football-desktop-content')).toBeHidden();
});
