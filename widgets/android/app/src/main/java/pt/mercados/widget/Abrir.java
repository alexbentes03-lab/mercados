package pt.mercados.widget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** A app: mostra o painel dentro dela própria. Só as ligações para outros sites abrem no browser. */
public class Abrir extends Activity {
    private WebView vista;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        final String site = getString(R.string.site);
        vista = new WebView(this);
        vista.setBackgroundColor(Color.parseColor("#0F1113"));
        vista.getSettings().setJavaScriptEnabled(true);
        vista.getSettings().setDomStorageEnabled(true);   // guarda as estrelas
        vista.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
                if (pedido.getUrl().toString().startsWith(site)) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, pedido.getUrl()));
                } catch (ActivityNotFoundException e) {
                    // não há nada que abra esta ligação
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest pedido, WebResourceError erro) {
                if (!pedido.isForMainFrame()) return;
                v.loadDataWithBaseURL(site, "<body style='background:#0f1113;color:#eceeef;font:18px sans-serif;text-align:center;padding-top:40vh'>"
                        + "Sem ligação à internet.<br><br><a style='color:#3edc81' href='" + site + "painel.html'>Tentar outra vez</a></body>",
                        "text/html", "UTF-8", null);
            }
        });
        setContentView(vista);
        vista.loadUrl(site + "painel.html");
    }

    @Override
    public void onBackPressed() {
        if (vista.canGoBack()) vista.goBack();
        else super.onBackPressed();
    }
}