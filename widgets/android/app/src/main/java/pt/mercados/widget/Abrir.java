package pt.mercados.widget;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** O ícone da app abre o painel no browser. */
public class Abrir extends Activity {
    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.site) + "painel.html")));
        finish();
    }
}
