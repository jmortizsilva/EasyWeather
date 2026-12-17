package expo.modules.widgettiempo

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import androidx.glance.appwidget.updateAll
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Lo que JavaScript le pide al widget: guardar los datos y volver a dibujarse, y si está puesto. */
class WidgetTiempoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WidgetTiempo")

    AsyncFunction("guardar") Coroutine { json: String ->
      val contexto = requireNotNull(appContext.reactContext) { "Sin contexto de Android" }
      Almacen.guardar(contexto, json)
      WidgetTiempo().updateAll(contexto)
    }

    // El widget enseña el primer lugar, que es la ubicación actual cuando la hay.
    AsyncFunction("hayWidgetDeUbicacion") {
      val contexto = requireNotNull(appContext.reactContext) { "Sin contexto de Android" }
      val ids =
        AppWidgetManager.getInstance(contexto)
          .getAppWidgetIds(ComponentName(contexto, ReceptorWidgetTiempo::class.java))
      ids.isNotEmpty() && Almacen.leer(contexto)?.lugares?.firstOrNull()?.id == ID_UBICACION_ACTUAL
    }
  }
}
