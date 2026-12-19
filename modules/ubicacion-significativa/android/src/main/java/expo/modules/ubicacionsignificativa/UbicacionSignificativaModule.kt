package expo.modules.ubicacionsignificativa

import android.content.Context
import android.os.Build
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

    // Cómo se llama en este teléfono la opción de ubicación en segundo plano: «Permitir siempre»
    // en un Pixel con Android 15, otra cosa en otras marcas o versiones. Existe desde Android 11.
    Function("nombreOpcionSiempre") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        contexto.packageManager.backgroundPermissionOptionLabel.toString()
      } else {
        null
      }
    }
  }
}
