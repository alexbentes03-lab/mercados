package pt.mercados.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/** Widget: lê widget.json do site e mostra-o em texto. Toque no widget: atualiza e abre o painel. */
public class Painel extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager gestor, int[] ids) {
        final PendingResult pendente = goAsync();
        new Thread(() -> {
            String texto;
            try {
                texto = resumo(c.getString(R.string.site) + "widget.json?" + System.currentTimeMillis());
            } catch (Exception e) {
                texto = "Sem ligação aos dados.";
            }
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.painel);
            v.setTextViewText(R.id.texto, texto);
            v.setOnClickPendingIntent(R.id.texto, PendingIntent.getActivity(c, 0,
                    new Intent(c, Abrir.class), PendingIntent.FLAG_IMMUTABLE));
            gestor.updateAppWidget(ids, v);
            pendente.finish();
        }).start();
    }

    private static String resumo(String endereco) throws Exception {
        HttpURLConnection liga = (HttpURLConnection) new URL(endereco).openConnection();
        liga.setConnectTimeout(4000);
        liga.setReadTimeout(4000);
        StringBuilder corpo = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(liga.getInputStream(), "UTF-8"))) {
            for (String l; (l = r.readLine()) != null; ) corpo.append(l);
        }
        JSONObject d = new JSONObject(corpo.toString());
        StringBuilder s = new StringBuilder();
        JSONArray meus = d.getJSONArray("meus");
        for (int i = 0; i < Math.min(2, meus.length()); i++) {
            JSONObject e = meus.getJSONObject(i);
            s.append(e.getString("nome")).append("  ").append(pct(e.getDouble("dia"))).append('\n');
        }
        s.append("\nTOP (caíram, subida prevista)\n");
        JSONArray top = d.getJSONArray("top");
        for (int i = 0; i < top.length(); i++) {
            JSONObject e = top.getJSONObject(i);
            s.append(e.getString("nome")).append("  ").append(pct(e.getDouble("subida"))).append('\n');
        }
        String quando = d.getString("atualizado");   // 2026-12-23T15:00:00Z
        s.append("Dados: ").append(quando, 8, 10).append('/').append(quando, 5, 7)
         .append(' ').append(quando, 11, 16).append(" UTC");
        return s.toString();
    }

    private static String pct(double x) {
        return String.format(new Locale("pt", "PT"), "%+.1f%%", x * 100);
    }
}
