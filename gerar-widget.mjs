// Gera widget.json: o resumo pequeno que os widgets do telemóvel leem.  Correr depois de atualizar os dados.
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const ler = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const ctx = vm.createContext({ window: {} });
vm.runInContext(ler('./empresas.js'), ctx);
vm.runInContext(ler('./etfs.js'), ctx);
vm.runInContext('const E = window.EMPRESAS;\n' + ler('./regras.js'), ctx);
const { empresas, etfs, top } = vm.runInContext('({ empresas: E, etfs: window.ETFS, top: top10() })', ctx);

const curto = n => n.replace(/,? (Inc\.|Corporation|Company Limited|Incorporated|& Co\.|plc|S\.A\.)/g, '').trim();
const todos = { ...empresas.dados, ...Object.fromEntries(etfs.dados.map(e => [e.t, e])) };
const meus = JSON.parse(ler('./meus.json')).map(t => todos[t]).filter(Boolean)
  .map(e => ({ nome: curto(e.nome), preco: e.preco, moeda: e.moeda, dia: e.d1,
    graf: (e.hist ?? []).slice(-53).map(p => p[1]) }));

writeFileSync(new URL('./widget.json', import.meta.url), JSON.stringify({
  atualizado: empresas.atualizado, meus,
  top: top.slice(0, 5).map(e => ({ nome: curto(e.nome), queda: Math.min(e.m3 ?? 0, e.m6 ?? 0), subida: e.alvo / e.preco - 1 })),
}));
console.log(`widget.json: ${meus.length} meus, ${Math.min(top.length, 5)} do Top`);
