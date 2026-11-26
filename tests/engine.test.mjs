import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import vm from 'node:vm'; import { createRequire } from 'node:module';
const E = createRequire(import.meta.url)('../engine.js');
const ctx = { window: {} }; vm.runInNewContext(readFileSync(new URL('../data/seed.js', import.meta.url), 'utf8'), ctx);
const D = ctx.window.AUDITLY_SEED;
test('audit finds duplicate + low-value tools and a saving', () => {
  const a = E.analyseTools(D.tools, D.today);
  assert.equal(a.rows.find(r => r.name === 'WriteWell Pro').action, 'Cancel');
  assert.equal(a.rows.find(r => r.name === 'InsightBoard').action, 'Cancel');
  assert.equal(a.saving, 170); assert.equal(a.spend, 505);
});
test('campaign totals match fixture', () => { const c = E.campaign(D.campaigns); assert.equal(c.total.spend, 2400); assert.equal(c.total.cpl, 21.05); assert.equal(c.total.roas, 5.33); });
test('invoices: overdue and open total', () => { const i = E.invoices(D.invoices, D.today); assert.equal(i.overdue.length, 1); assert.equal(i.totalOpen, 605.5); });
test('csv import builds valid tools', () => { const [t] = E.csvToRows('name,category,monthlyCost,seats,activeUsers,hoursSaved,renewal,owner,dataRisk,approved\nX,Y,10,2,1,3,2027-01-01,Ops,Low,yes').map(E.toTool); assert.equal(t.approved, true); assert.equal(t.monthlyCost, 10); });
test('agent + pdf work offline for every kind', () => { for (const p of ['run an ai audit', 'analyse campaign channels', 'summarise supplier invoices']) { const { report } = E.agent(p, D); assert.ok(E.makePdf(E.reportLines(report)).startsWith('%PDF')); } });
test('ask answers from data', () => { assert.match(E.ask('what can we cancel?', D), /WriteWell Pro/); });
test('process fit picks one tool per process and names what to drop', () => { const f = E.processFit(E.analyseTools(D.tools, D.today)); const g = f.find(x => x.process === 'General drafting'); assert.equal(g.tool, 'ChatBot Plus'); assert.deepEqual(g.drop, ['WriteWell Pro']); assert.ok(g.tip.length > 10); });
test('rating returns a score, grade and five components', () => { const a = E.analyseTools(D.tools, D.today); const r = E.rating(a, D.usage, E.riskRegister(a), D.tasks); assert.ok(r.score >= 0 && r.score <= 100); assert.match(r.grade, /^[A-E]$/); assert.equal(r.parts.length, 5); });
test('ROI rises as recommendations are implemented', () => { const a = E.analyseTools(D.tools, D.today); const items = [{ id: 'x', t: 'money', title: 'Cancel X', monthly: 95 }, { id: 'y', t: 'time', title: 'T', impact: { hours: 4, leads: 3, revenue: 250 } }]; const none = E.roiProgress(a, D.tasks, items, []), all = E.roiProgress(a, D.tasks, items, ['x', 'y']); assert.equal(none.roiNow, none.roiBase); assert.ok(all.roiNow > none.roiBase); assert.equal(all.now.leads, none.base.leads + 3); assert.equal(all.now.spend, 505 - 95); });
