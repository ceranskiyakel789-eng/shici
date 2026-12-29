
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DefaultScheduler } from 'ts-fsrs';
import * as XLSX from 'xlsx';

const URL = process.env.URL || 'http://localhost:4173/';
const IMG = process.env.IMG || (fs.existsSync('tests/wordlist.png') ? 'tests/wordlist.png' : '../wordlist.png');
const OUT = process.env.OUT || 'tests/output';
fs.mkdirSync(OUT, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shici-'));
const results = [];
const errors = [];
const launch = (opts = {}) => chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  viewport: { width: 1280, height: 860 }, locale: 'zh-CN', acceptDownloads: true, permissions: ['microphone'], ...opts,
});
const hook = () => {
  window.__plays = [];
  const orig = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const rec = { rate: this.playbackRate, src: this.src, ok: false, dur: 0 };
    window.__plays.push(rec);
    const p = orig.call(this);
    p.then(() => { rec.ok = true; rec.dur = this.duration; rec.rate = this.playbackRate; }).catch((e) => { rec.err = e.name; });
    return p;
  };
};
let ctx, page;
async function open(opts) {
  ctx = await launch(opts);
  await ctx.addInitScript(hook);
  page = ctx.pages()[0] || await ctx.newPage();
  wire(page);
}
function wire(p) {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
}
const T = (id) => page.locator('[data-testid=' + id + ']');
const go = async (r) => { await page.evaluate((r) => { location.hash = '#/' + r; }, r); await page.waitForTimeout(250); };
function ok(c, m) { if (!c) throw new Error('断言失败: ' + m); }
async function step(n, name, fn) {
  const t = Date.now();
  try { const note = await fn(); results.push({ n, name, pass: true, note, ms: Date.now() - t }); console.log('PASS', n, name, note); }
  catch (e) { results.push({ n, name, pass: false, note: String(e.message || e), ms: Date.now() - t }); console.log('FAIL', n, name, e.stack); await page.screenshot({ path: OUT + '/fail-' + n + '.png' }).catch(() => {}); }
}
const dbAll = (store) => page.evaluate((store) => new Promise((res, rej) => {
  const r = indexedDB.open('shici-vocab');
  r.onsuccess = () => { const q = r.result.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { res(q.result); r.result.close(); }; q.onerror = rej; };
}), store);
const kv = (k) => page.evaluate((k) => new Promise((res) => {
  const r = indexedDB.open('shici-vocab');
  r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => { res(q.result); r.result.close(); }; };
}), k);
const cur = async () => { const s = await kv('session'); return s && { s, it: s.queue[s.pos] }; };
async function waitPos(pos) { for (let i = 0; i < 100; i++) { const s = await kv('session'); if (s.pos !== pos) return s; await page.waitForTimeout(50); } throw new Error('进度未前进'); }
async function importText(text, title) {
  await go('import');
  await T('paste').fill(text);
  await T('parse').click();
  await T('preview').waitFor();
  if (title) await page.getByLabel('批次名称').fill(title);
}
async function answerCurrent(grade = 3) {
  const { s, it } = await cur();
  const w = (await dbAll('words')).find((x) => x.id === it.wordId);
  if (it.mode === 'learn') { await T('next').click(); }
  else if (['zh2en', 'dictation', 'cloze'].includes(it.mode)) {
    const ans = it.mode === 'cloze' ? w.dict.ex[3] : w.text.split('/')[0];
    await T('answer').fill(ans); await T('submit').click();
    await T('grade-' + grade).click();
  } else { await T('reveal').click(); await T('grade-' + grade).click(); }
  return waitPos(s.pos);
}

const W50 = 'think people thing child become state group number family company problem student service place country party small start point different large member follow during right social night today which would their there about other because after those three through woman still great where never another while again under american always'.split(' ');

await open();
await page.goto(URL);
await T('go-import').waitFor();

await step(1, '批量导入 50 个单词', async () => {
  ok((await dbAll('words')).length === 0, '初始为空');
  const text = W50.map((w, i) => (i + 1) + '. ' + w + (i < 25 ? '  释义' + (i + 1) : '')).join('\n');
  await importText(text, '第一批');
  ok(await T('pv-row').count() === 50, '预览 50 行');
  ok(await T('pv-word').first().inputValue() === 'think', '去掉序号');
  ok(await T('pv-mean').first().inputValue() === '释义1', '保留老师释义');
  const ph = await T('pv-mean').nth(30).getAttribute('placeholder');
  ok(ph.startsWith('自动补全'), '自动补全释义');
  await T('pv-mean').first().fill('思考');
  await T('commit').click();
  await T('m-added').waitFor();
  ok(await T('m-added').textContent() === '50', '首页今日新增 50');
  const ws = await dbAll('words');
  ok(ws.length === 50 && ws.find((w) => w.id === 'think').teacher === '思考', '人工修改已保存');
  ok(ws.every((w) => w.dict && w.dict.u), '全部补全词典和音标');
  const bs = await dbAll('batches');
  ok(bs.length === 1 && bs[0].wordIds.length === 50, '建立一个批次');
  return '50 个带序号单词全部进入预览并导入；序号已去除；前 25 个保留老师释义，后 25 个自动补全；预览中的人工修改已保存；生成 1 个日期批次 ' + bs[0].date;
});

await step(2, '导入包含重复单词的数据', async () => {
  await importText('abandon 放弃\nability 能力\nabandon 放弃\nthink\nacurate 准确的\nlook after 照顾\nrecord v. 记录\nlead n. 铅', '第二批');
  const pv = await T('preview').textContent();
  ok(pv.includes('列表重复 1'), '列表内重复');
  ok(pv.includes('已在词库'), '词库重复');
  ok(pv.includes('疑似拼写错误 1'), '拼写错误');
  await page.getByRole('button', { name: '改为 accurate' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=pv-word]')].some((i) => i.value === 'accurate'));
  await T('commit').click();
  await T('m-added').waitFor();
  const ws = await dbAll('words');
  ok(ws.length === 56, '词库 56 个，实际 ' + ws.length);
  const which = ws.find((w) => w.id === 'think');
  ok(which.batchIds.length === 2 && which.teacher === '思考', '关联新批次并保留原释义');
  ok(ws.some((w) => w.id === 'look after'), '短语导入');
  return '列表内重复的 abandon 被标出并默认取消勾选；已在词库的 think 关联到新批次且保留原释义；acurate 被识别为疑似拼写错误并可一键改为 accurate；短语 look after 正常导入';
});

await step(3, '从图片识别并校对单词', async () => {
  await go('import');
  await page.getByRole('radio', { name: '图片' }).click();
  const t0 = Date.now();
  await T('image-input').setInputFiles(IMG);
  await T('preview').waitFor({ timeout: 240000 });
  const ms = Date.now() - t0;
  const rows = await page.$$eval('[data-testid=pv-row]', (rs) => rs.map((r) => [...r.querySelectorAll('input:not([type=checkbox])')].map((i) => i.value)));
  fs.writeFileSync(OUT + '/ocr.json', JSON.stringify({ ms, rows }, null, 1));
  const truth = 'survive|v.|幸免、存活;brave|adj.|勇敢的，无畏的;sail|v.|航行;animal|n.|动物；兽类;Internet|n.|互联网;science|n.|科学;act|v.|行动;shower|n.|淋浴;airline|n.|航空公司;extremely|adv.|极度;sell|v.|售卖;plant|n.|植物、工厂;video|n.|录像;but|conj.|而，相反；但是;happen|v.|发生;during|prep.|在期间;sneaker|n.|运动鞋;chore|n.|家庭杂务;republic|n.|共和国;horrible|adj.|可怕的、讨厌的;range|n.|范围;judge|n.|法官；v.判断、裁判;race|n.|比赛、种族;fine|adj.|好的；n.罚款;suspect|v.|怀疑，猜想;madam|n.|夫人;ATM/Automatic Teller Machine|n.|自动取款机;greedy|adj.|贪婪的;pumpkin|n.|南瓜;arrange|v.|安排，筹备'.split(';').map((x) => x.split('|'));
  let wOk = 0, mOk = 0, pOk = 0;
  truth.forEach((t, i) => { const r = rows[i] || []; if (r[0] === t[0]) wOk++; if (r[1] === t[1]) pOk++; if (r[2] === t[2]) mOk++; });
  ok(rows.length === 30, '30 行');
  ok(rows[16][0] === 'sneaker' && rows[16][2] === '运动鞋', '第 167 条 sneaker');
  await T('pv-mean').nth(16).fill('运动鞋（已校对）');
  await page.getByLabel('批次名称').fill('超基础词汇（六）');
  await T('commit').click();
  await T('m-added').waitFor();
  const sn = (await dbAll('words')).find((w) => w.id === 'sneaker');
  ok(sn.teacher === '运动鞋（已校对）', '校对结果保存');
  const cached = await page.evaluate(async () => { const c = await caches.open('data-v1'); return (await c.keys()).map((k) => k.url).filter((u) => u.includes('/ocr/')).length; });
  ok(cached >= 4, 'OCR 模型已缓存');
  return '识别 30 行，用时 ' + (ms / 1000).toFixed(1) + ' 秒；英文 ' + wOk + '/30、词性 ' + pOk + '/30、中文释义 ' + mOk + '/30 与原图一致；第 167 条为 sneaker 运动鞋；校对后的释义已保存；识别模型已写入本地缓存（' + cached + ' 个文件）';
});

await step(4, '播放英式和美式发音', async () => {
  await go('word/family');
  await T('audio-src').waitFor();
  ok(await T('audio-src').textContent() === '真人发音', '美式真人');
  const ipaUs = await page.locator('.ipa').textContent();
  await page.evaluate(() => { window.__plays = []; });
  await T('speak').click();
  await T('engine').waitFor();
  ok((await T('engine').textContent()).includes('真人发音'), '美式播放完成');
  await T('other-accent').click();
  await page.waitForFunction(() => window.__plays.length >= 2 && window.__plays[1].ok);
  await page.waitForTimeout(300);
  ok((await T('accent').textContent()).includes('英'), '切换英式');
  ok(await T('audio-src').textContent() === '真人发音', '英式真人');
  const ipaUk = await page.locator('.ipa').textContent();
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__plays = []; });
  await T('slow').click();
  await page.waitForFunction(() => window.__plays[0]?.ok);
  const rate = await page.evaluate(() => window.__plays[0].rate);
  ok(rate === 0.75, '0.75 倍速');
  await page.waitForTimeout(2200);
  await page.evaluate(() => { window.__plays = []; });
  await T('repeat').click();
  await page.waitForFunction(() => window.__plays.length >= 2 && window.__plays[1].ok, null, { timeout: 10000 });
  // phoneme
  await page.locator('.ph').first().click();
  await page.locator('.sheet').waitFor();
  const guide = await page.locator('.ph-guide').textContent();
  await page.keyboard.press('Escape');
  // recording
  await page.getByRole('button', { name: '跟读录音' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: '停止录音' }).click();
  await page.evaluate(() => { window.__plays = []; });
  await page.getByRole('button', { name: '原音对比' }).click();
  await page.waitForFunction(() => window.__plays.length >= 2 && window.__plays[1].ok, null, { timeout: 10000 });
  // heteronym
  await go('word/record');
  await page.locator('.variants .chip.on').waitFor();
  const rv = await page.locator('.variants .chip.on').textContent();
  const ripa = await page.locator('.ipa').textContent();
  await go('word/lead');
  await page.locator('.variants .chip.on').waitFor();
  const lv = await page.locator('.variants .chip.on').textContent();
  const lipa = await page.locator('.ipa').textContent();
  ok(rv.includes('动词') && lipa.includes('e'), '多音词匹配');
  // synth fallback
  await go('word/shower');
  await T('audio-src').waitFor();
  ok(await T('audio-src').textContent() === '合成发音', '合成标注');
  await T('speak').click();
  await T('engine').waitFor();
  ok((await T('engine').textContent()).includes('合成发音'), '合成播放');
  // neural sentence
  await go('settings');
  await T('dl-tts').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=dl-tts]').textContent === '已就绪', null, { timeout: 120000 });
  await go('word/family');
  await page.evaluate(() => { window.__plays = []; });
  await T('speak-ex').click();
  await page.waitForFunction(() => window.__plays[0]?.ok, null, { timeout: 90000 });
  const exd = await page.evaluate(() => window.__plays[0].dur);
  ok(exd > 0.8, '例句朗读');
  return 'family 美式 ' + ipaUs + ' 与英式 ' + ipaUk + ' 均为真人发音并成功播放；慢速 playbackRate=0.75；重复播放 2 次；点击音素弹出读法说明（' + guide + '）；跟读录音与原音对比依次播放两段音频；record v. 匹配“' + rv + '”' + ripa + '，lead 铅 匹配“' + lv + '”' + lipa + '；无真人录音的 shower 标注为合成发音；例句由离线神经网络合成朗读（' + exd.toFixed(1) + ' 秒）';
});

await step(5, '完成一轮新词学习', async () => {
  await go('settings');
  for (let i = 0; i < 7; i++) { await page.getByLabel('减少新词上限').click(); await page.waitForTimeout(60); }
  await page.getByLabel('减少每组数量').click(); await page.waitForTimeout(100);
  const st = await kv('settings');
  ok(st.dailyNew === 5 && st.groupSize === 5, '设置生效 ' + st.dailyNew + ' ' + st.groupSize);
  await go('home');
  await T('start').click();
  await T('learn-card').waitFor();
  const modes = [];
  for (let i = 0; i < 40; i++) {
    const { s, it } = await cur();
    if (s.finished) break;
    modes.push(it.mode);
    if (it.mode === 'en2zh') ok(await page.locator('.meaning').count() === 0, '英译中先隐藏释义');
    if (it.mode === 'listen') ok(await T('word').count() === 0, '听音辨义隐藏单词');
    await answerCurrent(3);
  }
  await T('finish').waitFor();
  ok(modes.slice(0, 5).every((m) => m === 'learn') && modes.length === 20, '5 个新词后 15 次测试');
  await T('finish').click();
  const ws = (await dbAll('words')).filter((w) => w.learnedAt);
  const cards = await dbAll('cards');
  ok(ws.length === 5 && cards.length === 15 && cards.every((c) => c.fsrs.reps === 1), '三项能力分别记录');
  const before = JSON.stringify(cards.find((c) => c.id === ws[0].id + '|read'));
  await importText(ws[0].text, '重复导入');
  await T('commit').click(); await T('m-added').waitFor();
  const after = JSON.stringify((await dbAll('cards')).find((c) => c.id === ws[0].id + '|read'));
  const w2 = (await dbAll('words')).find((w) => w.id === ws[0].id);
  ok(before === after && w2.learnedAt === ws[0].learnedAt && w2.batchIds.length === ws[0].batchIds.length + 1, '重复导入保留记忆');
  return '学习 5 个新词后依次进行英译中、听音辨义、中译英各 5 题；测试题在作答前隐藏答案；每个词生成认读、听辨、拼写 3 张独立记忆卡；再次导入已学的 ' + ws[0].text + ' 后记忆卡保持不变，并关联到新批次';
});

await step(6, '完成听写和拼写测试', async () => {
  await go('home');
  await T('mode-dictation').click();
  await T('answer').waitFor();
  ok(await T('word').count() === 0, '听写隐藏拼写');
  let { s, it } = await cur();
  const w = it.wordId;
  await T('answer').fill(w.slice(0, -1) + 'q');
  await T('submit').click();
  await T('diff').waitFor();
  const marks = await page.locator('.diff-row span').evaluateAll((xs) => xs.map((x) => x.className));
  ok(marks.some((m) => m !== 'd-ok'), '逐字母标记');
  ok(await T('grade-1').count() === 0, '需要重新拼写');
  await T('retry').fill('qq'); await T('retry').press('Enter');
  await page.getByText('还不正确').waitFor();
  await T('retry').fill(w); await T('retry').press('Enter');
  await T('grade-1').click();
  await waitPos(s.pos);
  await go('home');
  await T('mode-zh2en').click();
  await T('answer').waitFor();
  ({ s, it } = await cur());
  await T('answer').fill(it.wordId.toUpperCase());
  await T('submit').click();
  ok((await T('verdict').textContent()).includes('拼写正确'), '中译英判对');
  await T('grade-3').click(); await waitPos(s.pos);
  await go('home');
  await T('mode-cloze').click();
  await T('answer').waitFor();
  ({ s, it } = await cur());
  for (let i = 0; i < 4; i++) {
    const x = (await dbAll('words')).find((y) => y.id === it.wordId);
    if (Object.keys(x.dict.x || {}).length || x.dict.ex[3].toLowerCase() !== x.id) break;
    await answerCurrent(3); ({ s, it } = await cur());
  }
  const cw = (await dbAll('words')).find((x) => x.id === it.wordId);
  const form = cw.dict.ex[3];
  const alt = [cw.text, ...Object.values(cw.dict.x || {})].find((f) => f.toLowerCase() !== form.toLowerCase());
  await T('answer').fill(alt || form);
  await T('submit').click();
  const v = await T('verdict').textContent();
  ok(alt && v.includes('拼写正确') && v.includes('词形不同'), '填空接受变形 ' + form + ' ' + alt);
  await T('grade-3').click(); await waitPos(s.pos);
  // quiz
  await go('quiz');
  const boxes = page.locator('.checks input');
  ok(await boxes.count() === 4, '列出全部批次');
  await page.getByRole('button', { name: '全不选' }).click();
  ok(await T('q-start').isDisabled(), '未选批次时不能开始');
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await T('q-count').fill('3'); await T('q-limit').fill('2');
  ok((await T('q-start').textContent()).includes('3 题'), '多批次共 3 题');
  await T('q-start').click();
  await page.locator('.timer').waitFor();
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-testid=q-show],[data-testid=q-submit]').first().waitFor();
    if (await T('q-show').count()) { await T('q-show').click(); await T('q-no').click(); }
    else { await T('q-answer').fill('zzz'); await T('q-submit').click(); }
    await page.waitForTimeout(300);
  }
  await T('quiz-report').waitFor();
  ok((await T('quiz-report').textContent()).includes('错题（3）'), '错题报告');
  return '听写答错后逐字母标出错误，并要求重新正确拼写后才能继续；中译英正确拼写判对；例句填空原句为 ' + form + '，输入 ' + (alt || form) + ' 被接受；模拟抽查选择 2 个批次、3 题、限时 2 分钟，结束后生成含 3 道错题的报告';
});

await step(7, '验证答错单词的重新学习机制', async () => {
  await go('home');
  await T('only-new').click();
  await T('learn-card').waitFor();
  for (let i = 0; i < 5; i++) await answerCurrent();
  let { s, it } = await cur();
  ok(it.mode === 'en2zh', '进入测试');
  const wid = it.wordId;
  await T('reveal').click(); await T('grade-1').click();
  const n = await waitPos(s.pos);
  const idx = n.queue.findIndex((q, i) => i >= n.pos && q.wordId === wid && q.mode === 'en2zh' && q.attempt === 1);
  ok(idx - s.pos >= 3, '隔几个词后重现');
  const card = (await dbAll('cards')).find((c) => c.id === wid + '|read');
  ok(card.due - card.updatedAt < 3600e3, '短期再复习');
  while ((await cur()).s.pos < idx) await answerCurrent(3);
  ok((await page.locator('.mode-line').textContent()).includes('再练一次'), '再次出现');
  await answerCurrent(3);
  const card2 = (await dbAll('cards')).find((c) => c.id === wid + '|read');
  ok(card2.due - card2.updatedAt >= 864e5 * 0.9, '答对后安排到后续日期');
  return wid + ' 选“忘记”后，在间隔 ' + (idx - s.pos - 1) + ' 道其他题后重新出现；再次答对后 FSRS 将其安排到 ' + new Date(card2.due).toLocaleDateString('zh-CN') + ' 继续复习';
});

await step(8, '验证 FSRS 是否正确生成复习日期', async () => {
  const sch = await DefaultScheduler({ version: 'FSRS-6', desiredRetention: 0.9, enableShortTerm: true, learningSteps: ['10m'], relearningSteps: ['10m'], enableFuzz: false, maximumInterval: 365 });
  const logs = (await dbAll('logs')).filter((l) => l.scheduled).sort((a, b) => a.at - b.at);
  const state = new Map(); let checked = 0;
  const sample = {};
  for (const l of logs) {
    const k = l.wordId + '|' + l.skill; const now = new Date(l.at);
    const c = state.get(k) || sch.newCard({ now });
    const r = sch.review({ card: c, grade: l.grade, now });
    state.set(k, r.card);
    ok(new Date(r.card.dueAt).getTime() === l.nextDue, '与 ts-fsrs 独立计算一致 ' + k);
    if (r.card.reps === 1) sample[l.grade] = Math.round((l.nextDue - l.at) / 60000);
    checked++;
  }
  const cards = await dbAll('cards');
  for (const c of cards) if (state.has(c.id)) ok(new Date(state.get(c.id).dueAt).getTime() === c.due, '卡片到期日一致');
  // retention change
  await go('settings');
  await T('retention').fill('0.95'); await page.waitForTimeout(200);
  ok((await kv('settings')).retention === 0.95, '保持率可调');
  await go('study');
  await T('reveal').or(T('answer')).first().waitFor();
  const { it } = await cur();
  if (await T('reveal').count()) await T('reveal').click(); else { await T('answer').fill(it.wordId); await T('submit').click(); }
  await page.waitForTimeout(300);
  const shown = await T('grade-4').locator('span').textContent();
  const c0 = (await dbAll('cards')).find((c) => c.id === it.wordId + '|' + it.skill);
  const s95 = await DefaultScheduler({ version: 'FSRS-6', desiredRetention: 0.95, enableShortTerm: true, learningSteps: ['10m'], relearningSteps: ['10m'], enableFuzz: false, maximumInterval: 365 });
  const now = new Date();
  const cc = { ...c0.fsrs, dueAt: new Date(c0.fsrs.dueAt), lastReviewAt: c0.fsrs.lastReviewAt ? new Date(c0.fsrs.lastReviewAt) : null };
  const d95 = [...s95.preview({ card: cc, now })].find((p) => p.grade === 4).card.dueAt;
  const d90 = [...sch.preview({ card: cc, now })].find((p) => p.grade === 4).card.dueAt;
  const days95 = Math.round((new Date(d95) - now) / 864e5), days90 = Math.round((new Date(d90) - now) / 864e5);
  ok(shown === days95 + '天', '界面间隔 ' + shown + ' vs ' + days95);
  await go('settings'); await T('retention').fill('0.9'); await page.waitForTimeout(200);
  return checked + ' 条复习记录的下次到期时间与独立调用 ts-fsrs 的计算结果逐条一致；新卡首次评分：忘记 ' + sample[1] + ' 分钟，记得 ' + sample[3] / 1440 + ' 天；保持率调到 95% 后“简单”按钮显示 ' + shown + '（90% 时为 ' + days90 + ' 天）';
});

await step(9, '刷新和关闭网页后检查学习进度', async () => {
  await go('study');
  const before = await kv('session');
  const nlog = (await dbAll('logs')).length;
  await page.reload();
  await T('progress').waitFor();
  ok(await T('progress').textContent() === (before.pos + 1) + '/' + before.queue.length, '刷新后位置不变');
  await ctx.close();
  await open();
  await page.goto(URL);
  await T('continue').waitFor();
  ok((await T('continue').textContent()).includes(before.pos + '/' + before.queue.length), '重开后继续按钮');
  await T('continue').click();
  await T('progress').waitFor();
  ok(await T('progress').textContent() === (before.pos + 1) + '/' + before.queue.length, '重开后位置不变');
  ok((await dbAll('logs')).length === nlog, '记录保留');
  await go('stats');
  ok(await T('k-learned').textContent() === '10', '统计累计学习 10');
  return '刷新页面和完全关闭浏览器后重新打开，学习进度都停在第 ' + (before.pos + 1) + '/' + before.queue.length + ' 项，' + nlog + ' 条作答记录完整保留';
});

await step(10, '测试数据导出及恢复', async () => {
  await go('settings');
  const counts = async () => { const o = {}; for (const s of ['words', 'batches', 'cards', 'logs', 'quizzes']) o[s] = (await dbAll(s)).length; return o; };
  const a = await counts();
  const [dl] = await Promise.all([page.waitForEvent('download'), T('export').click()]);
  const f = OUT + '/backup.json'; await dl.saveAs(f);
  await T('wipe').click();
  await page.waitForTimeout(500);
  ok((await dbAll('words')).length === 0, '已清空');
  await T('restore').setInputFiles(f);
  await page.getByText('已恢复备份').waitFor();
  const b = await counts();
  ok(JSON.stringify(a) === JSON.stringify(b), '恢复后数量一致');
  fs.writeFileSync(OUT + '/bad.json', '{"x":1}');
  await T('restore').setInputFiles(OUT + '/bad.json');
  await page.getByText('恢复失败').waitFor();
  ok((await dbAll('words')).length === a.words, '错误文件不影响数据');
  return '导出备份后清空数据，再恢复，单词 ' + b.words + '、批次 ' + b.batches + '、记忆卡 ' + b.cards + '、作答 ' + b.logs + '、抽查报告 ' + b.quizzes + ' 全部一致；无效备份文件被拒绝';
});

await step(11, '检查移动端布局和触摸操作', async () => {
  await ctx.close();
  await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(URL);
  await T('continue').waitFor();
  for (const r of ['home', 'import', 'library/all', 'library/wrong', 'library/fav', 'library/batch', 'stats', 'settings', 'quiz', 'phonics', 'word/family', 'word/' + encodeURIComponent('atm/automatic teller machine')]) {
    await go(r); await page.waitForTimeout(300);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(o <= 0, r + ' 横向溢出 ' + o);
    if (r.includes('atm')) ok((await T('word').textContent()).startsWith('ATM'), '带斜杠词条可打开');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(100);
    const gap = await page.evaluate(() => { const n = document.querySelector('.nav').getBoundingClientRect(); const p = document.querySelector('.page').getBoundingClientRect(); return n.top - p.bottom; });
    ok(gap >= 0, r + ' 底部内容被导航遮挡 ' + gap);
  }
  await go('home');
  await T('only-new').tap();
  await T('learn-card').waitFor();
  ok(await page.locator('.nav').count() === 0, '学习页无底部导航');
  const { s } = await cur();
  const box = await T('learn-card').boundingBox();
  const cdp = await ctx.newCDPSession(page);
  const y = box.y + 120;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y }] });
  for (let x = 280; x >= 100; x -= 45) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitPos(s.pos);
  await page.locator('.more-btn').tap();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(200);
  const g2 = await page.evaluate(() => document.querySelector('.actions').getBoundingClientRect().top - document.querySelector('.study-card').getBoundingClientRect().bottom);
  ok(g2 >= 0, '操作栏不遮挡卡片底部 ' + g2);
  await T('next').tap();
  await waitPos(s.pos + 1);
  return '390×844 触屏视口下 12 个页面均无横向溢出，滚到底部时内容不被底部导航遮挡；学习页不显示底部导航；左滑切换到下一张卡片；展开更多后卡片底部不被操作栏遮挡；点击按钮可继续';
});

await step(12, '检查离线状态下的可用功能', async () => {
  await go('settings');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('button', { name: '缓存', exact: true }).click();
  await page.getByText('完成', { exact: true }).waitFor({ timeout: 60000 });
  await page.waitForTimeout(1000);
  await ctx.setOffline(true);
  await page.reload();
  await T('export').waitFor();
  const net = await page.evaluate(async () => { try { await fetch('./sw.js?probe=' + Date.now(), { cache: 'no-store' }); return true; } catch { return false; } });
  ok(!net, '网络确实已断开');
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service Worker 已接管');
  const banner = await page.locator('.offline').count();
  await go('home');
  await T('continue').click();
  await T('learn-card').waitFor();
  await page.evaluate(() => { window.__plays = []; });
  await T('speak').click();
  await page.waitForFunction(() => window.__plays[0]?.ok, null, { timeout: 30000 });
  await answerCurrent();
  await importText('zealous 热心的\nknowledge', '离线批次');
  ok((await T('pv-mean').nth(1).getAttribute('placeholder')).startsWith('自动补全'), '离线查词典');
  await T('commit').click();
  await T('m-added').waitFor();
  await go('import');
  await page.getByRole('radio', { name: '图片' }).click();
  await T('image-input').setInputFiles(IMG);
  await T('preview').waitFor({ timeout: 240000 });
  ok(await T('pv-row').count() === 30, '离线 OCR');
  await go('word/family');
  await page.evaluate(() => { window.__plays = []; });
  await T('speak-ex').click();
  await page.waitForFunction(() => window.__plays[0]?.ok, null, { timeout: 90000 });
  await go('stats');
  ok(+(await T('k-learned').textContent()) >= 10, '离线统计');
  await ctx.setOffline(false);
  return '断网后刷新可正常打开' + (banner ? '并显示离线提示' : '') + '；可继续学习并播放已缓存发音；离线导入新词时可查询词典补全释义；离线图片识别仍得到 30 行；例句离线合成朗读可用；统计页可用';
});

await step(13, '补充：文件导入、手动添加、快捷键与外观', async () => {
  await go('import');
  await page.getByRole('radio', { name: '文件' }).click();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['序号', '单词', '词性', '释义'], [1, 'brave', 'adj.', '勇敢的'], [2, 'journey', 'n.', '旅程']]), 'S');
  const xf = OUT + '/t.xlsx'; fs.writeFileSync(xf, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  await T('file-input').setInputFiles(xf);
  await T('preview').waitFor();
  ok(await T('pv-row').count() === 2 && await T('pv-word').nth(1).inputValue() === 'journey', 'Excel');
  fs.writeFileSync(OUT + '/t.csv', '1,honest,adj.,诚实的\n2,silent,adj.,安静的\n');
  await T('file-input').setInputFiles(OUT + '/t.csv');
  await page.waitForFunction(() => document.querySelector('[data-testid=pv-word]')?.value === 'honest');
  fs.writeFileSync(OUT + '/t.txt', '1. gentle /ˈdʒentl/ adj. 温柔的\n2. take part in 参加');
  await T('file-input').setInputFiles(OUT + '/t.txt');
  await page.waitForFunction(() => document.querySelector('[data-testid=pv-word]')?.value === 'gentle');
  ok(await T('pv-word').nth(1).inputValue() === 'take part in', 'TXT');
  await page.getByRole('radio', { name: '手动' }).click();
  await T('m-word').fill('courage'); await T('m-mean').fill('勇气'); await T('m-add').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=pv-row]').length === 3);
  await go('settings');
  await page.getByRole('radio', { name: '深色' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.getByRole('switch', { name: '减少动态效果' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.motion === 'reduce');
  await go('home');
  await T('mode-en2zh').click();
  await T('reveal').waitFor();
  const { s } = await cur();
  await page.keyboard.press('Space');
  await T('grade-3').waitFor();
  await page.evaluate(() => { window.__plays = []; });
  await page.keyboard.press('r');
  await page.waitForFunction(() => window.__plays[0]?.ok);
  await page.keyboard.press('3');
  await waitPos(s.pos);
  await page.setViewportSize({ width: 820, height: 1180 });
  for (const r of ['home', 'import', 'stats', 'settings', 'word/family']) {
    await go(r);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'iPad ' + r);
  }
  await go('word/family');
  await page.getByLabel('收藏', { exact: true }).click();
  await go('library/fav');
  ok(await T('lib-word').count() === 1, '收藏夹');
  await go('library/wrong');
  ok(await T('lib-word').count() > 0, '错词本');
  return 'Excel、CSV、TXT 文件与手动添加均可导入预览；深色模式和减少动态效果生效；空格显示答案、R 播放发音、数字键评分可用；收藏夹和错词本正常；820×1180 iPad 视口无横向溢出';
});

fs.writeFileSync(OUT + '/results.json', JSON.stringify({ results, errors }, null, 1));
console.log('errors', errors);
await ctx.close();
if (results.some((r) => !r.pass) || errors.length) process.exitCode = 1;
