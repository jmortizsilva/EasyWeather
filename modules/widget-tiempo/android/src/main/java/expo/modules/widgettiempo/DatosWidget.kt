package expo.modules.widgettiempo

import android.content.Context
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONObject

// Lo que la app deja para el widget. Es el contrato con src/widget/datosWidget.ts, el mismo que lee
// el widget de iOS (targets/widget/Datos.swift): los textos llegan ya escritos y aquí no se decide
// ninguno. Si cambia el formato, cambian los tres.

data class TextoDato(val visible: String, val hablado: String)

data class Aviso(val nivel: String, val corto: String, val visible: String, val hablado: String)

data class LugarWidget(
  val id: String,
  val nombre: String,
  val lat: Double,
  val lon: Double,
  val estacion: String?,
  /** Milisegundos. Falta si la app aún no ha cargado el lugar. */
  val actualizadoEn: Long?,
  val aviso: Aviso?,
  val datos: Map<String, TextoDato>,
)

data class Servidor(val url: String, val clave: String)

data class DatosWidget(val lugares: List<LugarWidget>, val servidor: Servidor?)

private fun JSONObject.textoODefecto(clave: String): String? =
  if (has(clave) && !isNull(clave)) getString(clave) else null

private fun textoDato(o: JSONObject) = TextoDato(o.getString("visible"), o.getString("hablado"))

fun lugarDeJson(o: JSONObject): LugarWidget {
  val datos = mutableMapOf<String, TextoDato>()
  o.optJSONObject("datos")?.let { d -> d.keys().forEach { datos[it] = textoDato(d.getJSONObject(it)) } }
  val aviso =
    o.optJSONObject("aviso")?.let {
      Aviso(it.getString("nivel"), it.getString("corto"), it.getString("visible"), it.getString("hablado"))
    }
  return LugarWidget(
    id = o.getString("id"),
    nombre = o.getString("nombre"),
    lat = o.getDouble("lat"),
    lon = o.getDouble("lon"),
    estacion = o.textoODefecto("estacion"),
    actualizadoEn = if (o.has("actualizadoEn") && !o.isNull("actualizadoEn")) o.getLong("actualizadoEn") else null,
    aviso = aviso,
    datos = datos,
  )
}

fun datosDeJson(texto: String): DatosWidget? =
  try {
    val o = JSONObject(texto)
    val lista = o.getJSONArray("lugares")
    val servidor = o.optJSONObject("servidor")?.let { Servidor(it.getString("url"), it.getString("clave")) }
    DatosWidget((0 until lista.length()).map { lugarDeJson(lista.getJSONObject(it)) }, servidor)
  } catch (_: Exception) {
    null
  }

/**
 * La última posición que dejó el seguidor de ubicación al moverte, con la app cerrada
 * (modules/ubicacion-significativa, `avisarAlWidget`). Mismo formato que en iOS.
 */
data class UbicacionGuardada(val lat: Double, val lon: Double, val nombre: String?, val en: Long)

fun ubicacionDeJson(texto: String): UbicacionGuardada? =
  try {
    val o = JSONObject(texto)
    UbicacionGuardada(o.getDouble("lat"), o.getDouble("lon"), o.textoODefecto("nombre"), o.getLong("en"))
  } catch (_: Exception) {
    null
  }

/**
 * Dónde lo guarda la app y lo lee el widget. Es el mismo proceso, así que basta con esto. El
 * seguidor de ubicación escribe aquí también: si cambian estos nombres, hay que cambiarlos allí.
 */
object Almacen {
  private const val AJUSTES = "widget_tiempo"
  private const val CLAVE = "datosWidget"
  private const val CLAVE_UBICACION = "ubicacionWidget"

  fun guardar(contexto: Context, json: String) {
    contexto.getSharedPreferences(AJUSTES, Context.MODE_PRIVATE).edit().putString(CLAVE, json).apply()
  }

  fun leer(contexto: Context): DatosWidget? =
    contexto.getSharedPreferences(AJUSTES, Context.MODE_PRIVATE).getString(CLAVE, null)?.let(::datosDeJson)

  fun leerUbicacion(contexto: Context): UbicacionGuardada? =
    contexto.getSharedPreferences(AJUSTES, Context.MODE_PRIVATE)
      .getString(CLAVE_UBICACION, null)
      ?.let(::ubicacionDeJson)
}

/**
 * El lugar al día desde el servidor, o null si no contesta a tiempo o contesta otra cosa. Nunca
 * lanza: sin servidor, el widget se queda con lo que dejó la app. Va en un hilo de fondo.
 */
fun pedirAlServidor(lugar: LugarWidget, servidor: Servidor): LugarWidget? {
  fun cod(texto: String) = URLEncoder.encode(texto, "UTF-8")
  val consulta =
    listOfNotNull(
        "lat=${lugar.lat}",
        "lon=${lugar.lon}",
        "id=${cod(lugar.id)}",
        "nombre=${cod(lugar.nombre)}",
        lugar.estacion?.let { "estacion=${cod(it)}" },
      )
      .joinToString("&")
  val conexion = URL("${servidor.url}?$consulta").openConnection() as HttpURLConnection
  return try {
    conexion.connectTimeout = 8000
    conexion.readTimeout = 8000
    conexion.setRequestProperty("x-app-key", servidor.clave)
    if (conexion.responseCode != 200) return null
    val fresco = lugarDeJson(JSONObject(conexion.inputStream.bufferedReader().readText()))
    fresco.takeIf { it.actualizadoEn != null }
  } catch (_: Exception) {
    null
  } finally {
    conexion.disconnect()
  }
}

/** Los datos que salen activados la primera vez, en el orden en que se pintan. Como en iOS. */
val datosDeFabrica = listOf("temperatura", "cielo", "maxMin", "lluvia")

/** Hasta aquí el dato se da por reciente. */
private const val MARGEN_FRESCO_MS = 2 * 60 * 60 * 1000L

private val ESPANOL = Locale.forLanguageTag("es-ES")

/** «A las 17:40», «Datos de las 11:10», «Datos de ayer, 17:40» o «Datos del 19 de octubre». Como en iOS. */
fun textoHora(fecha: Long, ahora: Long, zona: ZoneId = ZoneId.systemDefault()): String {
  val momento = Instant.ofEpochMilli(fecha).atZone(zona)
  val hoy = Instant.ofEpochMilli(ahora).atZone(zona).toLocalDate()
  val hora = momento.format(DateTimeFormatter.ofPattern("HH:mm", ESPANOL))
  val dia: LocalDate = momento.toLocalDate()
  return when {
    dia == hoy -> if (ahora - fecha <= MARGEN_FRESCO_MS) "A las $hora" else "Datos de las $hora"
    dia == hoy.minusDays(1) -> "Datos de ayer, $hora"
    else -> "Datos del ${momento.format(DateTimeFormatter.ofPattern("d 'de' MMMM", ESPANOL))}"
  }
}

/** Los datos que caben en el pequeño, en orden. El aviso ocupa el sitio de uno. Como en iOS. */
fun datosQueCaben(datos: List<TextoDato>, conAviso: Boolean): List<TextoDato> =
  datos.take(3 - if (conAviso) 1 else 0)

/** Lo que lee TalkBack: lo mismo que se ve, en el mismo orden. Como VoiceOver en iOS. */
fun etiquetaAccesible(nombre: String, aviso: String?, datos: List<TextoDato>, hora: String): String =
  (listOfNotNull(nombre, aviso) + datos.map { it.hablado } + hora).joinToString(". ")
