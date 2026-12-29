import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const URL = process.env.URL || 'http://localhost:4173/';
const OUT = process.env.OUT || 'tests/output/shots';
fs.mkdirSync(OUT, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shots-'));
const launch = (o) => chromium.launchPersistentContext(profile, { executablePath: process.env.CHROME || '/usr/bin/google-chrome', locale: 'zh-CN', args: ['--autoplay-policy=no-user-gesture-required'], ...o });
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const LIST = '1. abandon v. 放弃\n2. ability n. 能力\n3. accurate adj. 准确的\n4. transport v. 运输\n5. record n. 记录\n6. look after 照顾\n7. brave\n8. journey';
const MORE = '9. survive v. 幸免、存活\n10. sail v. 航行\n11. acurate 准确的\n12. abandon 放弃';
async function run(tag, o) {
  const ctx = await launch(o);
  const page = ctx.pages()[0] || await ctx.newPage();
  const T = (id) => page.locator('[data-testid=' + id + ']');
  const go = async (r) => { await page.evaluate((r) => { location.hash = '#/' + r; }, r); await page.waitForTimeout(700); };
  const shot = async (n, full = false) => { if (full && !process.env.FULL) return; await page.evaluate(() => document.getAnimations().forEach((a) => { if (a.effect?.getTiming().iterations !== Infinity) a.finish(); })); await page.waitForTimeout(150); await page.screenshot({ path: OUT + '/' + tag + '-' + n + '.png', fullPage: full }); };
  await page.goto(URL);
  await T('go-import').waitFor();
  await page.waitForTimeout(800);
  if (tag === 'iphone') {
    await shot('empty');
    await go('import'); await T('paste').fill(LIST); await T('parse').click(); await T('preview').waitFor();
    await page.getByLabel('批次名称').fill('今日单词');
    await T('commit').click(); await T('m-added').waitFor();
    await T('start').click(); await T('learn-card').waitFor();
    for (let i = 0; i < 6; i++) { await T('next').click(); await page.waitForTimeout(150); }
    for (let i = 0; i < 18; i++) {
      const mode = await T('mode').getAttribute('data-mode');
      if (mode === 'zh2en') { await T('giveup').click(); const w = await T('word').textContent(); await T('retry').fill(w); await T('retry').press('Enter'); await T('grade-1').click(); }
      else { await T('reveal').click(); await T(i === 1 ? 'grade-1' : 'grade-3').click(); }
      await page.waitForTimeout(150);
    }
    await go('home');
    await T('restart').click(); await T('learn-card').or(T('test-card')).first().waitFor();
    await go('home');
  }
  await go('home'); await page.waitForTimeout(3300); await shot('home'); await shot('home-full', true);
  await go('import'); await T('paste').fill(MORE); await T('parse').click(); await T('preview').waitFor(); await page.waitForTimeout(900);
  await T('preview').evaluate((e) => e.scrollIntoView({ block: 'start' })); await page.waitForTimeout(300);
  await shot('import');
  await go('library/batch'); await page.locator('.batch').first().click(); await page.getByText('学习本批新词').click();
  await T('learn-card').waitFor(); await T('audio-src').waitFor(); await page.waitForTimeout(1200); await shot('learn');
  await page.locator('.more-btn').click(); await page.waitForTimeout(800); await shot('learn-more', true);
  await go('word/transport'); await T('audio-src').waitFor(); await page.locator('.more-btn').click(); await page.waitForTimeout(800); await shot('word', true);
  await page.locator('.ph').first().click(); await page.waitForTimeout(800); await shot('phoneme'); await page.keyboard.press('Escape');
  for (const r of ['stats', 'settings', 'library/all', 'quiz', 'phonics']) { await go(r); await page.waitForTimeout(500); await shot(r.split('/')[0], true); }
  await go('home'); await T('mode-dictation').click(); await T('answer').waitFor(); await page.waitForTimeout(600); await shot('dictation');
  await T('answer').fill('abc'); await T('submit').click(); await page.waitForTimeout(800); await shot('dictation-wrong', true);
  await go('home'); await T('mode-en2zh').click(); await T('reveal').click(); await page.waitForTimeout(800); await shot('en2zh');
  await go('settings'); await page.getByRole('radio', { name: '深色' }).click(); await go('home'); await shot('home-dark');
  await go('word/abandon'); await T('audio-src').waitFor(); await shot('word-dark');
  await go('settings'); await page.getByRole('radio', { name: '跟随系统' }).click(); await page.waitForTimeout(300);
  await ctx.close();
}
await run('iphone', mobile);
await run('desktop', desk);
