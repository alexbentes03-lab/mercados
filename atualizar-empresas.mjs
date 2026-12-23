// Lê empresas.json, vai buscar os dados ao Yahoo Finance e grava empresas.js.
// Correr:  node atualizar-empresas.mjs
import { readFile, writeFile } from 'node:fs/promises';

const UA = { 'User-Agent': 'Mozilla/5.0' };
const setores = JSON.parse(await readFile(new URL('./empresas.json', import.meta.url), 'utf8'));
const tickers = [...new Set(Object.values(setores).flat())];

const c = await fetch('https://fc.yahoo.com', { headers: UA });
const cookie = c.headers.getSetCookie().map(x => x.split(';')[0]).join('; ');
const crumb = await (await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', { headers: { ...UA, cookie } })).text();

async function json(url) {
  const r = await fetch(url, { headers: { ...UA, cookie } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function historico(t) {
  const r = (await json(`https://query1.finance.yahoo.com/v8/finance/chart/${t}?range=5y&interval=1d`)).chart.result[0];
  const p = r.indicators.adjclose?.[0].adjclose ?? r.indicators.quote[0].close;
  const dia = s => new Date((s + r.meta.gmtoffset) * 1000).toISOString().slice(0, 10);
  const h = r.timestamp.map((s, i) => [dia(s), p[i]]).filter(x => x[1] > 0);
  // o Yahoo por vezes ainda não tem a barra da última sessão: acrescenta o último preço
  const { regularMarketTime: hora, regularMarketPrice: ultimo } = r.meta;
  if (hora && ultimo > 0 && dia(hora) > h.at(-1)[0]) h.push([dia(hora), ultimo]);
  return h;
}

// o Yahoo só lista análises individuais para cotações nos EUA: usa a cotação americana destas empresas
const COTACAO_EUA = { 'ASML.AS':'ASML', '2330.TW':'TSM', 'HSBA.L':'HSBC', 'BARC.L':'BCS', 'LLOY.L':'LYG',
  'SAN.MC':'SAN', 'BBVA.MC':'BBVA', 'UBSG.SW':'UBS', 'DBK.DE':'DB', 'INGA.AS':'ING' };

// análises publicadas nos últimos 60 dias
async function analisesRecentes(t, historico) {
  if (COTACAO_EUA[t]) {
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${COTACAO_EUA[t]}?modules=upgradeDowngradeHistory&crumb=${encodeURIComponent(crumb)}`;
    historico = (await json(url)).quoteSummary.result[0].upgradeDowngradeHistory;
  }
  const limite = Date.now() / 1000 - 60 * 86400;
  return (historico?.history ?? []).filter(a => a.epochGradeDate >= limite).map(a => ({
    d: new Date(a.epochGradeDate * 1000).toISOString().slice(0, 10), casa: a.firm, nota: a.toGrade,
    acao: a.action, alvoAcao: a.priceTargetAction ?? '',
    alvo: COTACAO_EUA[t] ? null : a.currentPriceTarget || null,      // o alvo da cotação americana está noutra moeda
  }));
}

// quantas unidades da moeda valem 1 euro
const cambios = { EUR: 1 };
async function cambio(moeda) {
  if (!(moeda in cambios)) cambios[moeda] = (await historico(`EUR${moeda}=X`)).at(-1)[1];
  return cambios[moeda];
}

async function empresa(t) {
  const q = (await json(`https://query1.finance.yahoo.com/v10/finance/quoteSummary/${t}?modules=price,summaryDetail,defaultKeyStatistics,financialData,assetProfile,upgradeDowngradeHistory,earningsTrend&crumb=${encodeURIComponent(crumb)}`)).quoteSummary.result[0];
  const h = await historico(t);
  const { price: pr, summaryDetail: sd = {}, defaultKeyStatistics: ks = {}, financialData: fd = {}, assetProfile: ap = {} } = q;
  const n = v => Number.isFinite(v?.raw) ? v.raw : null;
  const preco = n(pr.regularMarketPrice);
  const hoje = h.at(-1)[0];
  // fecho na data indicada (ou o último antes dela)
  const fechoEm = data => { for (let i = h.length - 1; i >= 0; i--) if (h[i][0] <= data) return h[i][1]; return null; };
  const haAnos = a => { const d = new Date(hoje); d.setFullYear(d.getFullYear() - a); return d.toISOString().slice(0, 10); };
  const desde = base => base ? h.at(-1)[1] / base - 1 : null;
  const haMeses = m => { const d = new Date(hoje); d.setMonth(d.getMonth() - m); return d.toISOString().slice(0, 10); };
  const ano = h.filter(x => x[0] >= haAnos(1));
  const ret = ano.slice(1).map((x, i) => x[1] / ano[i][1] - 1);
  const media = ret.reduce((a, b) => a + b, 0) / ret.length;
  const vol = ret.length > 100 ? Math.sqrt(ret.reduce((a, b) => a + (b - media) ** 2, 0) / (ret.length - 1) * 252) : null;
  const max52 = n(sd.fiftyTwoWeekHigh);
  const moeda = pr.currency;                       // GBp = pence
  const capLocal = n(pr.marketCap);
  const taxa = await cambio(moeda === 'GBp' ? 'GBP' : moeda);
  const semanal = h.filter(x => x[0] >= haAnos(3)).filter((_, i, a) => i % 5 === 0 || i === a.length - 1);

  // lucro por ação previsto para o próximo ano: hoje comparado com há 90 dias
  const prev = q.earningsTrend?.trend?.find(x => x.period === '+1y')?.epsTrend;
  const agora = n(prev?.current), antes = n(prev?.['90daysAgo']);

  return {
    revisao: agora != null && antes ? (agora - antes) / Math.abs(antes) : null,
    vendas: n(fd.revenueGrowth),
    analises: await analisesRecentes(t, q.upgradeDowngradeHistory),
    t, nome: pr.longName || pr.shortName || t, pais: ap.country ?? '', moeda, preco, data: hoje,
    capEur: capLocal ? capLocal / taxa : null,
    capLc: capLocal,
    alvo: n(fd.targetMeanPrice), analistas: n(fd.numberOfAnalystOpinions), consenso: fd.recommendationKey ?? null,
    pe: n(sd.trailingPE), eps: n(ks.trailingEps), ev: n(ks.enterpriseToEbitda),
    div: n(sd.dividendRate), rend: n(sd.dividendYield),
    d1: n(pr.regularMarketChangePercent),          // variação oficial da última sessão
    d5: desde(h.at(-6)?.[1]),
    m3: desde(fechoEm(haMeses(3))), m6: desde(fechoEm(haMeses(6))),
    ytd: desde(fechoEm(`${+hoje.slice(0, 4) - 1}-12-31`)),
    a1: desde(fechoEm(haAnos(1))), a3: desde(fechoEm(haAnos(3))),
    vol, abaixoMax: max52 ? preco / max52 - 1 : null,
    hist: semanal.map(x => [x[0], +x[1].toPrecision(6)]),
  };
}

const dados = {}, falhas = [];
for (let i = 0; i < tickers.length; i += 5) {
  await Promise.all(tickers.slice(i, i + 5).map(async t => {
    try { dados[t] = await empresa(t); }
    catch (e) { falhas.push(t); console.log(`falhou ${t}: ${e.message}`); }
  }));
  process.stdout.write(`\r${Math.min(i + 5, tickers.length)}/${tickers.length} empresas `);
}
if (Object.keys(dados).length < tickers.length / 2) throw new Error('Falharam demasiadas empresas; mantive os dados anteriores.');

await writeFile(new URL('./empresas.js', import.meta.url),
  `window.EMPRESAS = ${JSON.stringify({ atualizado: new Date().toISOString(), setores, dados, falhas })};\n`);
console.log(`\nempresas.js atualizado. Falhas: ${falhas.join(', ') || 'nenhuma'}`);
