// Vai buscar os preços diários (Yahoo Finance) e grava-os em dados.js.
// Correr:  node atualizar.mjs
import { readFile, writeFile } from 'node:fs/promises';

const SERIES = {
  sp500: 'SXR8.DE',    // iShares Core S&P 500 (Acc), em euros
  world: 'EUNL.DE',    // iShares Core MSCI World (Acc), em euros
  bonds: 'EUNA.DE',    // iShares Core Global Aggregate Bond EUR Hedged (Acc)
  sp500usd: 'CSPX.L',  // o mesmo fundo S&P 500, cotado em dólares
};

const hoje = new Date().toISOString().slice(0, 10);
const dados = { atualizado: hoje, series: {} };

for (const [chave, ticker] of Object.entries(SERIES)) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}` +
    `?period1=0&period2=${Math.floor(Date.now() / 1000)}&interval=1d&events=div`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${ticker}: HTTP ${res.status}`);
  const r = (await res.json()).chart.result[0];
  const precos = r.indicators.adjclose?.[0].adjclose ?? r.indicators.quote[0].close;
  const pontos = [];
  let anterior = null, saltos = 0;
  r.timestamp.forEach((t, i) => {
    const p = precos[i];
    if (!(p > 0)) return;
    const d = new Date((t + r.meta.gmtoffset) * 1000).toISOString().slice(0, 10);
    // um salto diário acima de 20% nestes fundos é quase certamente um erro de dados
    if (anterior && Math.abs(p / anterior - 1) > 0.2) { saltos++; return; }
    pontos.push([d, +p.toFixed(5)]);
    anterior = p;
  });
  if (pontos.length < 250) throw new Error(`${ticker}: poucos dados (${pontos.length})`);
  dados.series[chave] = pontos;
  console.log(`${ticker.padEnd(8)} ${pontos[0][0]} -> ${pontos.at(-1)[0]}  ${pontos.length} dias  ${saltos} ignorados`);
}

await writeFile(new URL('./dados.js', import.meta.url), `window.DADOS = ${JSON.stringify(dados)};\n`);
console.log('dados.js atualizado.');

// tabela de ETFs do painel (lista em etfs.json), grava etfs.js
const lista = JSON.parse(await readFile(new URL('./etfs.json', import.meta.url), 'utf8'));
const dadosEtf = [], falhas = [];
for (const f of lista) {
  try { dadosEtf.push(await etf(f)); }
  catch (e) { falhas.push(f.t); console.log(`falhou ${f.t}: ${e.message}`); }
}
if (dadosEtf.length < lista.length / 2) throw new Error('Falharam demasiados ETFs; mantive os dados anteriores.');
await writeFile(new URL('./etfs.js', import.meta.url),
  `window.ETFS = ${JSON.stringify({ atualizado: new Date().toISOString(), dados: dadosEtf, falhas })};\n`);
console.log(`etfs.js atualizado: ${dadosEtf.length} ETFs.`);

async function etf(f) {
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${f.t}?range=5y&interval=1d&events=div`,
    { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const r = (await res.json()).chart.result[0];
  const ajust = r.indicators.adjclose?.[0].adjclose ?? r.indicators.quote[0].close;
  const dia = s => new Date((s + r.meta.gmtoffset) * 1000).toISOString().slice(0, 10);
  const h = [];
  r.timestamp.forEach((s, i) => {
    const p = ajust[i];
    if (p > 0 && !(h.length && Math.abs(p / h.at(-1)[1] - 1) > 0.2)) h.push([dia(s), p]);
  });
  // o Yahoo por vezes ainda não tem a barra da última sessão: acrescenta o último preço
  const { regularMarketTime: hora, regularMarketPrice: preco, currency: moeda } = r.meta;
  if (hora && preco > 0 && dia(hora) > h.at(-1)[0]) h.push([dia(hora), preco]);
  if (h.length < 250) throw new Error(`poucos dados (${h.length})`);

  const fim = h.at(-1)[0], ultimo = h.at(-1)[1];
  const haAnos = a => { const d = new Date(fim); d.setFullYear(d.getFullYear() - a); return d.toISOString().slice(0, 10); };
  const fechoEm = data => { for (let i = h.length - 1; i >= 0; i--) if (h[i][0] <= data) return h[i][1]; return null; };
  const desde = base => base ? ultimo / base - 1 : null;
  const ano = h.filter(x => x[0] >= haAnos(1));
  const ret = ano.slice(1).map((x, i) => x[1] / ano[i][1] - 1);
  const media = ret.reduce((a, b) => a + b, 0) / ret.length;
  let topo = 0, queda = 0;
  for (const [, p] of h) { topo = Math.max(topo, p); queda = Math.min(queda, p / topo - 1); }
  const pagos = Object.values(r.events?.dividends ?? {}).filter(d => dia(d.date) > haAnos(1)).reduce((a, d) => a + d.amount, 0);
  return {
    ...f, moeda, preco, data: fim,
    d1: desde(h.at(-2)[1]), d5: desde(h.at(-6)[1]), ytd: desde(fechoEm(`${+fim.slice(0, 4) - 1}-12-31`)),
    a1: desde(fechoEm(haAnos(1))), a3: desde(fechoEm(haAnos(3))), a5: h[0][0] <= haAnos(5).slice(0, 8) + '31' ? desde(h[0][1]) : null,
    vol: Math.sqrt(ret.reduce((a, b) => a + (b - media) ** 2, 0) / (ret.length - 1) * 252),
    queda, desdeData: h[0][0],
    abaixoMax: ultimo / Math.max(...ano.map(x => x[1])) - 1,
    rend: f.paga && pagos ? pagos / preco : null,
    hist: h.filter(x => x[0] >= haAnos(3)).filter((_, i, a) => i % 5 === 0 || i === a.length - 1).map(x => [x[0], +x[1].toPrecision(6)]),
  };
}
