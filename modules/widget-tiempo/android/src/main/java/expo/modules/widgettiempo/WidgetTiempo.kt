package expo.modules.widgettiempo

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Column
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.padding
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// El widget de Android, en tamaño pequeño y con el primer lugar de la lista: la ubicación actual si
// la hay, que sigue al teléfono con la app cerrada (Ubicacion.kt). Elegir el lugar y los datos y el
// tamaño mediano vienen después, como en iOS.

/** Los colores del widget de iOS (targets/widget/Assets.xcassets), claro y oscuro. */
private val FONDO = ColorProvider(day = Color(0xFFF2F5FA), night = Color(0xFF0D1A2B))
private val TEXTO = ColorProvider(day = Color(0xFF0F1C2E), night = Color(0xFFF4F8FF))
private val AVISO_NARANJA_FONDO = ColorProvider(day = Color(0xFFFFE8D4), night = Color(0xFF5A3512))
private val AVISO_NARANJA_TEXTO = ColorProvider(day = Color(0xFF4D2800), night = Color(0xFFFFF1E2))
private val AVISO_ROJO_FONDO = ColorProvider(day = Color(0xFFFDE3E3), night = Color(0xFF5C1F22))
private val AVISO_ROJO_TEXTO = ColorProvider(day = Color(0xFF5C1114), night = Color(0xFFFFE9E9))

class WidgetTiempo : GlanceAppWidget() {
  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val datos = Almacen.leer(context)
    var lugar = datos?.lugares?.firstOrNull()
    // Lo que dejó la app puede ser de ayer si no se ha abierto: se pide el lugar al servidor y se
    // usa si es más reciente. Si es la ubicación actual y el teléfono se ha movido, se pide el sitio
    // nuevo, y se usa aunque lo de la app sea más reciente, porque es de otro sitio. Si el servidor
    // no contesta, se queda lo de la app, con su nombre y su hora: viejo, pero dicho. Como en iOS.
    val servidor = datos?.servidor
    val ahora = System.currentTimeMillis()
    if (lugar != null && servidor != null) {
      val actual = lugar
      val movido = ubicacionAlDia(context, actual, ahora)
      val fresco = withContext(Dispatchers.IO) { pedirAlServidor(movido ?: actual, servidor) }
      if (fresco != null && (movido != null || (fresco.actualizadoEn ?: 0) > (actual.actualizadoEn ?: 0))) {
        lugar = fresco
      }
    }
    provideContent { Vista(context, datos != null, lugar, ahora) }
  }
}

class ReceptorWidgetTiempo : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = WidgetTiempo()
}

/** Tocarlo abre ese lugar en la app (src/widget/enlaceWidget.ts). Sin lugar, abre la app sin más. */
private fun abrir(contexto: Context, lugar: LugarWidget?): Intent {
  val paquete = contexto.packageName
  return if (lugar != null) {
    Intent(Intent.ACTION_VIEW, Uri.parse("$paquete://lugar/${Uri.encode(lugar.id)}")).setPackage(paquete)
  } else {
    contexto.packageManager.getLaunchIntentForPackage(paquete) ?: Intent()
  }
}

@Composable
private fun Vista(contexto: Context, hayDatos: Boolean, lugar: LugarWidget?, ahora: Long) {
  val base =
    GlanceModifier.fillMaxSize()
      .background(FONDO)
      .cornerRadius(16.dp)
      .padding(12.dp)
      .clickable(actionStartActivity(abrir(contexto, lugar)))
  val fecha = lugar?.actualizadoEn
  when {
    lugar == null ->
      Mensaje(base, null, if (hayDatos) "Este lugar ya no está en Mis lugares." else "Abre EasyWeather para cargar tus lugares.")
    fecha == null -> Mensaje(base, lugar.nombre, "Abre EasyWeather para cargar este lugar.")
    else -> Lugar(base, lugar, fecha, ahora)
  }
}

@Composable
private fun Mensaje(base: GlanceModifier, nombre: String?, mensaje: String) {
  val etiqueta = listOfNotNull(nombre, mensaje).joinToString(". ")
  Column(modifier = base.semantics { contentDescription = etiqueta }) {
    if (nombre != null) {
      Text(nombre, style = TextStyle(color = TEXTO, fontSize = 13.sp, fontWeight = FontWeight.Bold), maxLines = 1)
    }
    Text(mensaje, style = TextStyle(color = TEXTO, fontSize = 13.sp))
  }
}

@Composable
private fun Lugar(base: GlanceModifier, lugar: LugarWidget, fecha: Long, ahora: Long) {
  val datos = datosQueCaben(datosDeFabrica.mapNotNull { lugar.datos[it] }, conAviso = lugar.aviso != null)
  val hora = textoHora(fecha, ahora)
  // En el pequeño se ve «Aviso naranja» y no el fenómeno, así que es lo que se lee. Como en iOS.
  val etiqueta = etiquetaAccesible(lugar.nombre, lugar.aviso?.corto, datos, hora)
  Column(modifier = base.semantics { contentDescription = etiqueta }) {
    Text(lugar.nombre, style = TextStyle(color = TEXTO, fontSize = 13.sp, fontWeight = FontWeight.Bold), maxLines = 2)
    lugar.aviso?.let { aviso ->
      val rojo = aviso.nivel == "rojo"
      Text(
        aviso.corto,
        modifier =
          GlanceModifier.background(if (rojo) AVISO_ROJO_FONDO else AVISO_NARANJA_FONDO)
            .cornerRadius(6.dp)
            .padding(horizontal = 6.dp, vertical = 2.dp),
        style =
          TextStyle(
            color = if (rojo) AVISO_ROJO_TEXTO else AVISO_NARANJA_TEXTO,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
          ),
        maxLines = 1,
      )
    }
    datos.forEachIndexed { indice, dato ->
      // El primero en grande: suele ser la temperatura.
      Text(
        dato.visible,
        style =
          if (indice == 0) TextStyle(color = TEXTO, fontSize = 34.sp, fontWeight = FontWeight.Medium)
          else TextStyle(color = TEXTO, fontSize = 13.sp),
        maxLines = 1,
      )
    }
    Spacer(GlanceModifier.defaultWeight())
    // La hora no se cae nunca: un dato sin su hora podría pasar por actual.
    Text(hora, style = TextStyle(color = TEXTO, fontSize = 11.sp), maxLines = 1)
  }
}
