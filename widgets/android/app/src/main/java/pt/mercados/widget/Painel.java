package pt.mercados.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Widget: lê widget.json do site. Toque: abre a app. Toque em ↻: atualiza. */
public class Painel extends AppWidgetProvider {
    private static final int VERDE = 0xFF3EDC81, VERMELHO = 0xFFFF7A7A;
    private static final Locale PT = new Locale("pt", "PT");

    @Override
    public void onUpdate(Context c, AppWidgetManager gestor, int[] ids) {
        atualizar(c, gestor, ids);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager gestor, int id, Bundle opcoes) {
        atualizar(c, gestor, new int[]{id});
    }

    private void atualizar(Context c, AppWidgetManager gestor, int[] ids) {
        final PendingResult pendente = goAsync();
        new Thread(() -> {
            try {
                SharedPreferences guardado = c.getSharedPreferences("widget", Context.MODE_PRIVATE);
                String json = guardado.getString("json", null);
                boolean semLigacao = false;
                try {
                    String novo = descarregar(c.getString(R.string.site) + "widget.json?" + System.currentTimeMillis());
                    new JSONObject(novo);
                    guardado.edit().putString("json", novo).apply();
                    json = novo;
                } catch (Exception e) {
                    semLigacao = true;   // fica com os últimos dados guardados
                }
                for (int id : ids) gestor.updateAppWidget(id, desenhar(c, gestor, id, json, semLigacao));
            } finally {
                pendente.finish();
            }
        }).start();
    }

    private RemoteViews desenhar(Context c, AppWidgetManager gestor, int id, String json, boolean semLigacao) {
        String pacote = c.getPackageName();
        RemoteViews v = new RemoteViews(pacote, R.layout.painel);
        v.setOnClickPendingIntent(R.id.fundo, PendingIntent.getActivity(c, 0,
                new Intent(c, Abrir.class), PendingIntent.FLAG_IMMUTABLE));
        Intent de_novo = new Intent(c, Painel.class).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS,
                        gestor.getAppWidgetIds(new ComponentName(c, Painel.class)));
        v.setOnClickPendingIntent(R.id.atualizar, PendingIntent.getBroadcast(c, 0, de_novo,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        v.removeAllViews(R.id.meus);
        v.removeAllViews(R.id.top);
        try {
            JSONObject d = new JSONObject(json);
            int altura = gestor.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 250);
            JSONArray meus = d.getJSONArray("meus");
            int quantosMeus = Math.min(altura < 180 ? 1 : 2, meus.length());
            for (int i = 0; i < quantosMeus; i++) {
                JSONObject e = meus.getJSONObject(i);
                RemoteViews l = new RemoteViews(pacote, R.layout.linha_meu);
                double dia = e.optDouble("dia", 0);
                l.setTextViewText(R.id.nome, e.getString("nome"));
                l.setTextViewText(R.id.preco, String.format(PT, "%,.2f %s", e.optDouble("preco", 0), e.optString("moeda")));
                l.setTextViewText(R.id.dia, pct(dia));
                l.setTextColor(R.id.dia, dia >= 0 ? VERDE : VERMELHO);
                JSONArray graf = e.optJSONArray("graf");
                if (graf != null && graf.length() > 1) l.setImageViewBitmap(R.id.grafico, grafico(graf));
                v.addView(R.id.meus, l);
            }
            JSONArray top = d.getJSONArray("top");
            int linhas = Math.max(0, Math.min(top.length(), (altura - 70 - 44 * quantosMeus) / 26));
            v.setViewVisibility(R.id.titulo_top, linhas > 0 ? View.VISIBLE : View.GONE);
            for (int i = 0; i < linhas; i++) {
                JSONObject e = top.getJSONObject(i);
                RemoteViews l = new RemoteViews(pacote, R.layout.linha_top);
                l.setTextViewText(R.id.nome, e.getString("nome"));
                l.setTextViewText(R.id.queda, pct(e.optDouble("queda", 0)));
                l.setTextViewText(R.id.subida, pct(e.optDouble("subida", 0)));
                v.addView(R.id.top, l);
            }
            String quando = DateTimeFormatter.ofPattern("dd/MM HH:mm").withZone(ZoneId.systemDefault())
                    .format(Instant.parse(d.getString("atualizado")));
            v.setTextViewText(R.id.hora, (semLigacao ? "sem ligação · " : "") + quando);
        } catch (Exception e) {
            v.setTextViewText(R.id.hora, "sem dados, toca em ↻");
            v.setViewVisibility(R.id.titulo_top, View.GONE);
        }
        return v;
    }

    /** Linha do último ano, verde se subiu e vermelha se desceu. */
    private static Bitmap grafico(JSONArray p) {
        int largura = 240, altura = 90, n = p.length();
        double min = p.optDouble(0), max = min;
        for (int i = 1; i < n; i++) {
            min = Math.min(min, p.optDouble(i));
            max = Math.max(max, p.optDouble(i));
        }
        double amplitude = max > min ? max - min : 1;
        Path linha = new Path();
        for (int i = 0; i < n; i++) {
            float x = 4 + (largura - 8f) * i / (n - 1);
            float y = (float) (altura - 6 - (altura - 12) * (p.optDouble(i) - min) / amplitude);
            if (i == 0) linha.moveTo(x, y);
            else linha.lineTo(x, y);
        }
        int cor = p.optDouble(n - 1) >= p.optDouble(0) ? VERDE : VERMELHO;
        Bitmap imagem = Bitmap.createBitmap(largura, altura, Bitmap.Config.ARGB_8888);
        Canvas tela = new Canvas(imagem);
        Paint tinta = new Paint(Paint.ANTI_ALIAS_FLAG);
        Path area = new Path(linha);
        area.lineTo(largura - 4, altura);
        area.lineTo(4, altura);
        area.close();
        tinta.setShader(new LinearGradient(0, 0, 0, altura, (cor & 0x00FFFFFF) | 0x55000000, cor & 0x00FFFFFF, Shader.TileMode.CLAMP));
        tela.drawPath(area, tinta);
        tinta.setShader(null);
        tinta.setColor(cor);
        tinta.setStyle(Paint.Style.STROKE);
        tinta.setStrokeWidth(5);
        tinta.setStrokeJoin(Paint.Join.ROUND);
        tinta.setStrokeCap(Paint.Cap.ROUND);
        tela.drawPath(linha, tinta);
        return imagem;
    }

    private static String descarregar(String endereco) throws Exception {
        HttpURLConnection liga = (HttpURLConnection) new URL(endereco).openConnection();
        liga.setConnectTimeout(4000);
        liga.setReadTimeout(4000);
        StringBuilder corpo = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(liga.getInputStream(), "UTF-8"))) {
            for (String l; (l = r.readLine()) != null; ) corpo.append(l);
        }
        return corpo.toString();
    }

    private static String pct(double x) {
        return String.format(PT, "%+.1f%%", x * 100);
    }
}