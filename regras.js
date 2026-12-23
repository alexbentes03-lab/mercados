// Regras das listas "Baixo risco" e "Top 10". Usam os dados em E (empresas.js).
const CONSENSO = { strong_buy:['COMPRAR +', 'up', 5], buy:['COMPRAR', 'up', 4], hold:['MANTER', '', 3], underperform:['VENDER', 'down', 2], sell:['VENDER', 'down', 1] };
const subida = e => e.alvo && e.preco ? e.alvo / e.preco - 1 : null;
const CALMAS = { volMax:0.25, quedaMax:-0.35, tamanhoMin:5e9, analistasMin:5 };
const OCULTA = 'Defensivas';   // candidatas extra para este separador; não têm separador próprio
function maiorQueda(e) {
  let topo = 0, q = 0;
  for (const [, p] of e.hist) { topo = Math.max(topo, p); q = Math.min(q, p / topo - 1); }
  return q;
}
const baixoRisco = () => Object.values(E.dados).map(e => ({ ...e, queda:maiorQueda(e) }))
  .filter(e => e.vol < CALMAS.volMax && e.queda > CALMAS.quedaMax && e.capEur >= CALMAS.tamanhoMin &&
    e.eps > 0 && e.a3 > 0 && e.analistas >= CALMAS.analistasMin)
  .sort((a, b) => a.vol - b.vol);

const REGRAS = { subidaMin:0.10, analistasMin:5, revisaoMin:-0.02 };
const COMPRA = /buy|outperform|overweight|positive|accumulate|^add$/i;
// análises dos últimos 60 dias: quantas recomendam comprar, quantas melhoraram e quantas pioraram
function recentes(e) {
  const a = e.analises ?? [];
  const compra = a.filter(x => COMPRA.test(x.nota) && (x.alvo == null || x.alvo > e.preco));
  return {
    compra:compra.length,
    sobe:compra.filter(x => x.alvoAcao === 'Raises' || x.acao === 'up' || x.acao === 'init').length,
    desce:a.filter(x => x.alvoAcao === 'Lowers' || x.acao === 'down').length,
  };
}
const queda36 = e => Math.min(e.m3 ?? 0, e.m6 ?? 0);
const setorDe = t => Object.keys(E.setores).find(n => E.setores[n].includes(t));

function top10() {
  const mediana = v => { v = v.filter(x => x > 0).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const peSetor = Object.fromEntries(Object.entries(E.setores).map(([n, ts]) => [n, mediana(ts.map(t => E.dados[t]?.pe))]));
  const minhasListas = new Set(Object.entries(E.setores).filter(([n]) => n !== OCULTA).flatMap(([, ts]) => ts));
  const candidatas = Object.values(E.dados).filter(e => minhasListas.has(e.t) && queda36(e) < 0 &&subida(e) >= REGRAS.subidaMin &&
    e.analistas >= REGRAS.analistasMin && !(e.eps < 0) && ['strong_buy', 'buy', 'hold'].includes(e.consenso) &&
    e.revisao >= REGRAS.revisaoMin && e.vendas >= 0 && recentes(e).sobe > recentes(e).desce);
  // cada critério vale de 0 (pior das candidatas) a 1 (melhor); os dois primeiros pesam mais
  const criterios = [
    [30, e => subida(e)],
    [25, e => -queda36(e)],
    [25, e => { const r = recentes(e); return r.sobe / (r.sobe + r.desce); }],
    [10, e => e.revisao],
    [5,  e => e.vol == null ? null : -e.vol],
    [5,  e => e.pe && peSetor[setorDe(e.t)] ? -e.pe / peSetor[setorDe(e.t)] : null],
  ];
  const notas = criterios.map(([peso, f]) => {
    const ordenados = candidatas.map(f).filter(x => x != null).sort((a, b) => a - b);
    return e => {
      const x = f(e);
      if (x == null || ordenados.length < 2) return peso / 2;
      const abaixo = ordenados.filter(y => y < x).length, iguais = ordenados.filter(y => y === x).length;
      return peso * (abaixo + (iguais - 1) / 2) / (ordenados.length - 1);
    };
  });
  return candidatas.map(e => ({ ...e, nota:notas.reduce((a, f) => a + f(e), 0) }))
    .sort((a, b) => b.nota - a.nota).slice(0, 10).map((e, i) => ({ ...e, lugar:i + 1 }));
}

