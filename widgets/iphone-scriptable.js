// Widget do Painel de mercados para iPhone, com a app gratuita Scriptable.
// Toque no widget: abre o painel em ecrã inteiro, dentro do Scriptable.
const SITE = 'https://alexbentes03-lab.github.io/mercados/';

const pct = x => (x > 0 ? '+' : '') + (x * 100).toFixed(1).replace('.', ',') + '%';
const verde = new Color('#3edc81'), vermelho = new Color('#ff7a7a'), cinza = new Color('#8b979e');

async function abrirPainel() {
  const vista = new WebView();
  await vista.loadURL(SITE + 'painel.html');
  await vista.present(true);
}

function texto(onde, t, fonte, cor) {
  const x = onde.addText(t);
  x.font = fonte; x.textColor = cor; x.lineLimit = 1; x.minimumScaleFactor = 0.8;
  return x;
}

// linha do último ano
function grafico(p) {
  const L = 180, A = 70, min = Math.min(...p), max = Math.max(...p);
  const d = new DrawContext();
  d.size = new Size(L, A); d.opaque = false; d.respectScreenScale = true;
  const caminho = new Path();
  p.forEach((v, i) => {
    const ponto = new Point(3 + (L - 6) * i / (p.length - 1), A - 5 - (A - 10) * (v - min) / (max - min || 1));
    if (i === 0) caminho.move(ponto); else caminho.addLine(ponto);
  });
  d.addPath(caminho);
  d.setStrokeColor(p[p.length - 1] >= p[0] ? verde : vermelho);
  d.setLineWidth(4);
  d.strokePath();
  return d.getImage();
}

async function criarWidget() {
  const w = new ListWidget();
  const fundo = new LinearGradient();
  fundo.colors = [new Color('#162429'), new Color('#0d1114')];
  fundo.locations = [0, 1];
  w.backgroundGradient = fundo;
  w.setPadding(12, 14, 12, 14);
  w.url = URLScheme.forRunningScript();

  const tamanho = config.widgetFamily || 'medium';
  const pequeno = tamanho === 'small', grande = tamanho === 'large';

  try {
    const d = await new Request(SITE + 'widget.json?' + Date.now()).loadJSON();
    const cabecalho = w.addStack();
    cabecalho.centerAlignContent();
    texto(cabecalho, 'Mercados', Font.boldSystemFont(13), Color.white());
    cabecalho.addSpacer();
    texto(cabecalho, new Date(d.atualizado).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), Font.systemFont(9), cinza);
    w.addSpacer(6);

    for (const e of d.meus.slice(0, grande ? 2 : 1)) {
      const cor = e.dia >= 0 ? verde : vermelho;
      if (pequeno) {
        texto(w, e.nome, Font.systemFont(11), cinza);
        texto(w, pct(e.dia), Font.boldSystemFont(24), cor);
      } else {
        const s = w.addStack();
        s.centerAlignContent();
        const nome = s.addStack();
        nome.layoutVertically();
        texto(nome, e.nome, Font.mediumSystemFont(12), Color.white());
        texto(nome, e.preco.toFixed(2).replace('.', ',') + ' ' + e.moeda, Font.systemFont(10), cinza);
        s.addSpacer();
        if (e.graf && e.graf.length > 1) {
          const imagem = s.addImage(grafico(e.graf));
          imagem.imageSize = new Size(60, 24);
          s.addSpacer(8);
        }
        texto(s, pct(e.dia), Font.boldSystemFont(15), cor);
      }
      w.addSpacer(4);
    }

    w.addSpacer(4);
    texto(w, pequeno ? 'TOP · previsão' : 'TOP 10 · quanto caiu e quanto preveem subir', Font.boldSystemFont(9), cinza);
    w.addSpacer(3);
    for (const e of d.top.slice(0, grande ? 5 : pequeno ? 2 : 3)) {
      const s = w.addStack();
      s.centerAlignContent();
      texto(s, e.nome, Font.systemFont(12), Color.white());
      s.addSpacer();
      if (!pequeno) {
        texto(s, pct(e.queda), Font.systemFont(11), vermelho);
        s.addSpacer(10);
      }
      texto(s, pct(e.subida), Font.boldSystemFont(12), verde);
      w.addSpacer(2);
    }
    w.addSpacer();
  } catch (e) {
    texto(w, 'Sem ligação aos dados.', Font.systemFont(12), cinza);
  }

  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  return w;
}

if (config.runsInWidget) Script.setWidget(await criarWidget());
else await abrirPainel();
Script.complete();