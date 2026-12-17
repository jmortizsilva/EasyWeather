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
    val alServidor = SeguidorUbicacion.debeReportar(app, sitio)
    val alWidget = SeguidorUbicacion.debeAvisarAlWidget(app, sitio)
    if (!alServidor && !alWidget) return
    // La red no puede ir en el hilo principal. `goAsync` mantiene vivo el receptor mientras tanto,
    // y los tiempos límite del nombre y de `reportar` caben en los diez segundos que da Android.
    val pendiente = goAsync()
    Thread {
        try {
          // El nombre se busca una vez para los dos.
          val nombre = SeguidorUbicacion.nombreDelSitio(app, sitio)
          if (alWidget) SeguidorUbicacion.avisarAlWidget(app, sitio, nombre)
          if (alServidor) SeguidorUbicacion.reportar(app, sitio, nombre)
        } finally {
          pendiente.finish()
        }
      }
      .start()
  }
}
