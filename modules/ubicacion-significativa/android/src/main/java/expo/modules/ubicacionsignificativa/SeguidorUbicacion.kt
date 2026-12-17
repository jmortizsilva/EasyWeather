package expo.modules.ubicacionsignificativa

import android.Manifest
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Address
import android.location.Geocoder
import android.location.Location
import android.os.Build
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.TimeZone
import org.json.JSONObject

/**
 * Sigue la ubicación para que los avisos y los resúmenes hablen del sitio donde está el usuario y no
 * del último que abrió la app. Es la parte de Android del módulo; la de iOS usa el servicio de
 * cambios significativos (ios/SeguidorUbicacion.swift) y esta hace lo más parecido que hay aquí.
 *
 * Se piden ubicaciones con poco consumo (por antenas y Wi-Fi, sin GPS) y solo tras moverse 1,5 km,
 * a un `PendingIntent`: así Android las entrega aunque la app esté cerrada, sin servicio en primer
 * plano ni notificación fija. Con la app en segundo plano, Android las limita a unas pocas por hora,
 * que para el tiempo de un sitio sobra.
 *
 * Android olvida la petición al reiniciar el teléfono o actualizar la app: `ReceptorArranque` la
 * vuelve a hacer. Y también al forzar la detención de la app, hasta que se vuelve a abrir.
 *
 * El reporte se hace aquí, en Kotlin, como en iOS: con la app cerrada no hay JavaScript.
 *
 * Sirve a dos: al servidor, si hay avisos (`empezar`), y al widget de «Mi ubicación», si hay permiso
 * «Permitir todo el tiempo» (`paraElWidget`). Lo del widget no sale del teléfono.
 */
object SeguidorUbicacion {
  private const val AJUSTES = "tiempo.seguimiento"

  private object Clave {
    const val ACTIVO = "activo"
    const val URL = "url"
    const val APP_KEY = "appKey"
    const val TOKEN = "token"
    const val ULTIMA_LAT = "ultimaLat"
    const val ULTIMA_LON = "ultimaLon"
    const val PARA_WIDGET = "paraWidget"
  }

  /**
   * Donde lee el widget (modules/widget-tiempo, `Almacen`). Son dos módulos sin dependencia entre
   * ellos, así que el contrato son estos nombres: si cambian allí, cambian aquí.
   */
  private const val AJUSTES_WIDGET = "widget_tiempo"
  private const val CLAVE_UBICACION_WIDGET = "ubicacionWidget"
  private const val RECEPTOR_WIDGET = "expo.modules.widgettiempo.ReceptorWidgetTiempo"

  /** Menos que esto no cambia ni el tiempo ni el barrio que enseña el widget. Como en iOS. */
  private const val METROS_WIDGET = 500f

  /**
   * Distancia mínima para volver a molestar al servidor: la misma que en iOS y que
   * `MISMO_SITIO_METROS` en utils/distancia.ts. Por debajo, el tiempo y el nombre del sitio son los
   * mismos.
   */
  private const val METROS_MINIMOS = 1500f

  private const val INTERVALO_MS = 15 * 60 * 1000L

  /**
   * Lo que se espera a la red y al nombre del sitio. Android da unos diez segundos a un receptor que
   * despierta con la app cerrada; pasado eso lo mata, así que todo tiene que caber.
   */
  private const val ESPERA_RED_MS = 4000
  private const val ESPERA_NOMBRE_MS = 3000L

  private fun ajustes(contexto: Context) =
    contexto.getSharedPreferences(AJUSTES, Context.MODE_PRIVATE)

  fun configurar(contexto: Context, url: String, appKey: String, token: String) {
    ajustes(contexto)
      .edit()
      .putString(Clave.URL, url)
      .putString(Clave.APP_KEY, appKey)
      .putString(Clave.TOKEN, token)
      .apply()
  }

  fun empezar(contexto: Context) {
    ajustes(contexto).edit().putBoolean(Clave.ACTIVO, true).apply()
    pedirUbicaciones(contexto)
  }

  /** Deja de reportar al servidor. Las ubicaciones siguen llegando si el widget las necesita. */
  fun parar(contexto: Context) {
    ajustes(contexto)
      .edit()
      .putBoolean(Clave.ACTIVO, false)
      .remove(Clave.ULTIMA_LAT)
      .remove(Clave.ULTIMA_LON)
      .apply()
    seguirOApagar(contexto)
  }

  /** Para el widget, con o sin avisos. Lo enciende la app si hay permiso «Permitir todo el tiempo». */
  fun paraElWidget(contexto: Context, encendido: Boolean) {
    ajustes(contexto).edit().putBoolean(Clave.PARA_WIDGET, encendido).apply()
    if (!encendido) {
      contexto.getSharedPreferences(AJUSTES_WIDGET, Context.MODE_PRIVATE)
        .edit()
        .remove(CLAVE_UBICACION_WIDGET)
        .apply()
    }
    seguirOApagar(contexto)
  }

  private fun paraWidget(contexto: Context) = ajustes(contexto).getBoolean(Clave.PARA_WIDGET, false)

  /** Pide de nuevo (cambia la distancia según a quién se sirve) o deja de pedir si nadie lo usa. */
  private fun seguirOApagar(contexto: Context) {
    if (estaActivo(contexto) || paraWidget(contexto)) {
      pedirUbicaciones(contexto)
    } else {
      LocationServices.getFusedLocationProviderClient(contexto)
        .removeLocationUpdates(destino(contexto))
    }
  }

  /** Si se reporta al servidor (hay avisos). Es lo que enseña la app en «Estado de la ubicación». */
  fun estaActivo(contexto: Context) = ajustes(contexto).getBoolean(Clave.ACTIVO, false)

  /** Tras reiniciar el teléfono o actualizar la app, si estaba encendido. */
  fun rearmarSiTocaba(contexto: Context) {
    if (estaActivo(contexto) || paraWidget(contexto)) pedirUbicaciones(contexto)
  }

  private fun tienePermiso(contexto: Context): Boolean {
    fun concedido(permiso: String) =
      contexto.checkSelfPermission(permiso) == PackageManager.PERMISSION_GRANTED
    val alguna =
      concedido(Manifest.permission.ACCESS_COARSE_LOCATION) ||
        concedido(Manifest.permission.ACCESS_FINE_LOCATION)
    // Desde Android 10, sin «Permitir todo el tiempo» no llega nada con la app cerrada.
    val fondo =
      Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
        concedido(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
    return alguna && fondo
  }

  private fun pedirUbicaciones(contexto: Context) {
    if (!tienePermiso(contexto)) return
    // El widget cambia de barrio antes de que cambie el tiempo del aviso: con él, la distancia menor.
    // Al servidor se sigue reportando solo cada 1,5 km (`debeReportar`).
    val metros = if (paraWidget(contexto)) METROS_WIDGET else METROS_MINIMOS
    val peticion =
      LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, INTERVALO_MS)
        .setMinUpdateDistanceMeters(metros)
        .build()
    try {
      // Con el mismo PendingIntent, una petición nueva sustituye a la anterior: llamarlo cada vez
      // que se abre la app no las acumula.
      LocationServices.getFusedLocationProviderClient(contexto)
        .requestLocationUpdates(peticion, destino(contexto))
    } catch (_: SecurityException) {
      // Se quitó el permiso entre medias: no hay nada que pedir.
    }
  }

  /** Mutable a la fuerza: Android mete la ubicación en él al entregarlo. */
  private fun destino(contexto: Context): PendingIntent =
    PendingIntent.getBroadcast(
      contexto,
      0,
      Intent(contexto, ReceptorUbicacion::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
    )

  fun debeReportar(contexto: Context, sitio: Location): Boolean {
    val a = ajustes(contexto)
    if (!a.getBoolean(Clave.ACTIVO, false)) return false
    if (!a.contains(Clave.ULTIMA_LAT)) return true // Nunca se reportó: hay que hacerlo.
    val anterior =
      Location("").apply {
        latitude = a.getFloat(Clave.ULTIMA_LAT, 0f).toDouble()
        longitude = a.getFloat(Clave.ULTIMA_LON, 0f).toDouble()
      }
    return sitio.distanceTo(anterior) >= METROS_MINIMOS
  }

  fun debeAvisarAlWidget(contexto: Context, sitio: Location): Boolean {
    if (!paraWidget(contexto)) return false
    val texto =
      contexto.getSharedPreferences(AJUSTES_WIDGET, Context.MODE_PRIVATE)
        .getString(CLAVE_UBICACION_WIDGET, null) ?: return true
    return try {
      val o = JSONObject(texto)
      val anterior =
        Location("").apply {
          latitude = o.getDouble("lat")
          longitude = o.getDouble("lon")
        }
      sitio.distanceTo(anterior) >= METROS_WIDGET
    } catch (_: Exception) {
      true
    }
  }

  /**
   * Deja la posición donde la lee el widget y le pide que se redibuje ya, sin esperar a su refresco de
   * media hora. El mismo formato que en iOS: lat, lon, nombre y la fecha en milisegundos.
   */
  fun avisarAlWidget(contexto: Context, sitio: Location, nombre: String?) {
    val ubicacion =
      JSONObject().put("lat", sitio.latitude).put("lon", sitio.longitude).put("en", sitio.time)
    if (nombre != null) ubicacion.put("nombre", nombre)
    contexto.getSharedPreferences(AJUSTES_WIDGET, Context.MODE_PRIVATE)
      .edit()
      .putString(CLAVE_UBICACION_WIDGET, ubicacion.toString())
      .apply()

    val receptor = ComponentName(contexto, RECEPTOR_WIDGET)
    val ids = AppWidgetManager.getInstance(contexto).getAppWidgetIds(receptor)
    if (ids.isEmpty()) return // No hay ningún widget puesto: la posición queda para cuando lo haya.
    contexto.sendBroadcast(
      Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
        .setComponent(receptor)
        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
    )
  }

  /**
   * Avisa al servidor, en un hilo aparte (no en el principal: hay red). Si algo falla no se anota
   * nada, y el próximo cambio volverá a intentarlo con la ubicación de entonces.
   */
  fun reportar(contexto: Context, sitio: Location, nombre: String?) {
    val a = ajustes(contexto)
    val url = a.getString(Clave.URL, null) ?: return // Todavía no se ha abierto la app para configurarlo.
    val appKey = a.getString(Clave.APP_KEY, null) ?: return
    val token = a.getString(Clave.TOKEN, null) ?: return

    // Sin nombre se envía igual: el servidor titula entonces «en tu ubicación», que es impreciso
    // pero cierto. Peor sería arrastrar el nombre de la ciudad anterior.
    val cuerpo =
      JSONObject()
        .put("token", token)
        .put("lat", sitio.latitude)
        .put("lon", sitio.longitude)
        .put("zonaHoraria", TimeZone.getDefault().id)
    if (nombre != null) cuerpo.put("nombre", nombre)

    val conexion = URL(url).openConnection() as HttpURLConnection
    try {
      conexion.requestMethod = "POST"
      conexion.connectTimeout = ESPERA_RED_MS
      conexion.readTimeout = ESPERA_RED_MS
      conexion.doOutput = true
      conexion.setRequestProperty("content-type", "application/json")
      conexion.setRequestProperty("x-app-key", appKey)
      conexion.outputStream.use { it.write(cuerpo.toString().toByteArray()) }
      if (conexion.responseCode in 200..299) {
        a.edit()
          .putFloat(Clave.ULTIMA_LAT, sitio.latitude.toFloat())
          .putFloat(Clave.ULTIMA_LON, sitio.longitude.toFloat())
          .apply()
      }
    } catch (_: Exception) {
      // Sin red o sin respuesta: se reintenta con el próximo cambio.
    } finally {
      conexion.disconnect()
    }
  }

  /**
   * Nombre del sitio con el MISMO criterio que `utils/geocode.ts` y que iOS: «barrio, ciudad» cuando
   * se sabe el barrio y no repite la ciudad; si no, la ciudad; y como último recurso la comarca. Hay
   * que mantenerlo a la par: si no, el título del resumen cambiaría según quién reportó.
   *
   * El geocodificador de Android no tiene tiempo límite, así que se le espera en otro hilo y como
   * mucho `ESPERA_NOMBRE_MS`.
   */
  fun nombreDelSitio(contexto: Context, sitio: Location): String? {
    if (!Geocoder.isPresent()) return null
    var direccion: Address? = null
    val hilo = Thread {
      try {
        @Suppress("DEPRECATION")
        direccion =
          Geocoder(contexto, Locale.forLanguageTag("es-ES"))
            .getFromLocation(sitio.latitude, sitio.longitude, 1)
            ?.firstOrNull()
      } catch (_: Exception) {
        // Sin red o sin servicio de nombres: se reporta sin nombre.
      }
    }
    hilo.start()
    hilo.join(ESPERA_NOMBRE_MS)
    val d = direccion ?: return null
    fun limpio(texto: String?) = texto?.trim()?.takeIf { it.isNotEmpty() }
    val barrio = limpio(d.subLocality)
    val ciudad = limpio(d.locality)
    val comarca = limpio(d.subAdminArea)
    if (barrio != null && ciudad != null && barrio != ciudad) return "$barrio, $ciudad"
    return ciudad ?: barrio ?: comarca
  }
}
