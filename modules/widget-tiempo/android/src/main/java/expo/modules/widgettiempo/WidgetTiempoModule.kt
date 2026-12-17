package expo.modules.widgettiempo

import androidx.glance.appwidget.updateAll
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Lo que JavaScript le pide al widget: guardar los datos y volver a dibujarse. */
class WidgetTiempoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WidgetTiempo")

    AsyncFunction("guardar") Coroutine { json: String ->
      val contexto = requireNotNull(appContext.reactContext) { "Sin contexto de Android" }
      Almacen.guardar(contexto, json)
      WidgetTiempo().updateAll(contexto)
    }
  }
}
