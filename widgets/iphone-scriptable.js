// Widget do Painel de mercados para iPhone, com a app gratuita Scriptable.
// Troca o endereço abaixo pelo do teu site.
const SITE = 'https://alexbentes03-lab.github.io/mercados/';

const pct = x => (x > 0 ? '+' : '') + (x * 100).toFixed(1).replace('.', ',') + '%';
const verde = new Color('#3ec25a'), vermelho = new Color('#f07172'), cinza = new Color('#9aa3a9');

const w = new ListWidget();
w.backgroundColor = new Color('#0f1113');
w.url = SITE + 'painel.html';

function linha(nome, valor, cor) {
  const s = w.addStack();
  const n = s.addText(nome); n.font = Font.systemFont(12); n.textColor = Color.white(); n.lineLimit = 1;
  s.addSpacer();
  const v = s.addText(valor); v.font = Font.boldSystemFont(12); v.textColor = cor;
}
function titulo(texto) { const t = w.addText(texto); t.font = Font.systemFont(10); t.textColor = cinza; }

try {
  const d = await new Request(SITE + 'widget.json?' + Date.now()).loadJSON();
  for (const e of d.meus.slice(0, 2)) linha(e.nome, pct(e.dia), e.dia >= 0 ? verde : vermelho);
  w.addSpacer(6);
  titulo('TOP: caíram, analistas veem subida');
  const quantas = config.widgetFamily === 'small' ? 3 : 5;
  for (const e of d.top.slice(0, quantas)) linha(e.nome, pct(e.subida), verde);
  w.addSpacer();
  titulo('Dados de ' + new Date(d.atualizado).toLocaleString('pt-PT', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }));
} catch (e) {
  titulo('Sem ligação aos dados.');
}

w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
Script.setWidget(w);
if (!config.runsInWidget) await w.presentMedium();
Script.complete();
