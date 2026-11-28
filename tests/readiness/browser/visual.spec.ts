import {test,expect} from '@playwright/test';
test('English hero has a repeatable settled layout',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/en');
 await page.locator('.football-landing-startup').waitFor({state:'hidden'});
 await page.locator('h1').first().waitFor();await page.evaluate(()=>document.fonts.ready);
 const hero=page.locator('.football-guest-landing__hero');
 await expect(hero.locator('img')).toBeVisible();
 await hero.locator('img').evaluate(async image=>{await (image as HTMLImageElement).decode();});
 await expect(hero).toHaveScreenshot('english-hero.png',{animations:'disabled',maxDiffPixelRatio:0.001});
});
