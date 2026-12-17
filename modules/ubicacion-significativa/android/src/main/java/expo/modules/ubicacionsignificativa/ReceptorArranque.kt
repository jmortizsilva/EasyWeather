package expo.modules.ubicacionsignificativa

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Android olvida las peticiones de ubicación al reiniciar el teléfono y al actualizar la app. Sin
 * esto, el seguimiento moriría en silencio hasta la siguiente vez que se abriera la app.
 */
class ReceptorArranque : BroadcastReceiver() {
  override fun onReceive(contexto: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED ->
        SeguidorUbicacion.rearmarSiTocaba(contexto.applicationContext)
    }
  }
}
