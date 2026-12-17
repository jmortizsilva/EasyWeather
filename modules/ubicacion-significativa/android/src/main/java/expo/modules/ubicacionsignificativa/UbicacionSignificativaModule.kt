package expo.modules.ubicacionsignificativa

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Lo que JavaScript puede pedirle al seguidor. La lógica está en `SeguidorUbicacion`. */
class UbicacionSignificativaModule : Module() {
  private val contexto: Context
    get() = requireNotNull(appContext.reactContext) { "Sin contexto de Android" }

  override fun definition() = ModuleDefinition {
    Name("UbicacionSignificativa")

    // Dónde reportar. Se llama con la app abierta, para que el seguidor pueda avisar al servidor
    // sin JavaScript cuando Android le mande una ubicación con la app cerrada.
    AsyncFunction("configurar") { url: String, appKey: String, token: String ->
      SeguidorUbicacion.configurar(contexto, url, appKey, token)
    }

    AsyncFunction("empezar") { SeguidorUbicacion.empezar(contexto) }

    AsyncFunction("parar") { SeguidorUbicacion.parar(contexto) }

    // El seguimiento para el widget de «Mi ubicación», con o sin avisos.
    AsyncFunction("paraElWidget") { encendido: Boolean ->
      SeguidorUbicacion.paraElWidget(contexto, encendido)
    }

    AsyncFunction("estaActivo") { SeguidorUbicacion.estaActivo(contexto) }
  }
}
