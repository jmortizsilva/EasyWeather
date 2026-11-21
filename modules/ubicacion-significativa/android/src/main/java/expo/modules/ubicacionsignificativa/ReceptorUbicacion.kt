package expo.modules.ubicacionsignificativa

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.google.android.gms.location.LocationResult

/** Recibe las ubicaciones que pide `SeguidorUbicacion`, también con la app cerrada. */
class ReceptorUbicacion : BroadcastReceiver() {
  override fun onReceive(contexto: Context, intent: Intent) {
    val sitio = LocationResult.extractResult(intent)?.lastLocation ?: return
    val app = contexto.applicationContext
    if (!SeguidorUbicacion.debeReportar(app, sitio)) return
    // La red no puede ir en el hilo principal. `goAsync` mantiene vivo el receptor mientras tanto,
    // y los tiempos límite de `reportar` caben en los diez segundos que da Android.
    val pendiente = goAsync()
    Thread {
        try {
          SeguidorUbicacion.reportar(app, sitio)
        } finally {
          pendiente.finish()
        }
      }
      .start()
  }
}
