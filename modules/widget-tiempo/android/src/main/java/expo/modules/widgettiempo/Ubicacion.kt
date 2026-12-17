package expo.modules.widgettiempo

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Address
import android.location.Geocoder
import android.location.Location
import android.os.Build
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.gms.tasks.Task
import java.util.Locale
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

// Dónde está el teléfono, para el widget de «Mi ubicación». Sin esto el widget usaba el sitio que
// dejó la app la última vez que se abrió, aunque te hubieras ido a otra ciudad: lo vio una probadora
// en diciembre de 2026. Es lo mismo que targets/widget/Ubicacion.swift en iOS.
//
// De dónde sale, por orden:
//   1. La posición que deja el seguidor de la app al moverte (modules/ubicacion-significativa), que
//      además pide que se redibuje el widget en ese momento, sin esperar al refresco de media hora.
//   2. Si no hay una reciente, la que pide el propio widget, solo con «Permitir todo el tiempo»: el
//      widget se dibuja con la app en segundo plano, y sin ese permiso Android no da la ubicación.
//   3. Si nada de eso, lo que dejó la app, con su nombre y su hora.

/** El id de la ubicación actual en la app (CURRENT_LOCATION_ID, src/types.ts). */
const val ID_UBICACION_ACTUAL = "current"

/** Más cerca que esto del sitio que dejó la app, se da por el mismo y se quedan su nombre y sus datos. */
const val MISMO_SITIO_METROS = 500f

/** La estación elegida a mano deja de valer a esta distancia, como en la app (src/utils/estaciones.ts). */
const val LEJOS_DE_LA_ESTACION_METROS = 25_000f

/** Una posición así de reciente vale sin pedir otra. */
const val POSICION_RECIENTE_MS = 30 * 60 * 1000L

/** Lo que se espera a la posición y al nombre. Pasado eso, mejor quedarse con lo que hay. */
private const val ESPERA_POSICION_MS = 5000L
private const val ESPERA_NOMBRE_MS = 4000L

/**
 * Qué posición guardada usar, sin tocar el sistema. `deLaApp` es la fecha de lo que dejó la app.
 * Null si hay que pedirla.
 */
fun posicionSinPedir(guardada: UbicacionGuardada?, deLaApp: Long?, ahora: Long): UbicacionGuardada? {
  if (guardada == null) return null
  val reciente = ahora - guardada.en < POSICION_RECIENTE_MS
  val posteriorALaApp = guardada.en > (deLaApp ?: Long.MIN_VALUE)
  return if (reciente && posteriorALaApp) guardada else null
}

private fun tienePermisoDeFondo(contexto: Context): Boolean {
  fun concedido(permiso: String) =
    contexto.checkSelfPermission(permiso) == PackageManager.PERMISSION_GRANTED
  val alguna =
    concedido(Manifest.permission.ACCESS_COARSE_LOCATION) ||
      concedido(Manifest.permission.ACCESS_FINE_LOCATION)
  val fondo =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      concedido(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
  return alguna && fondo
}

private suspend fun <T> Task<T>.esperar(): T? = suspendCancellableCoroutine { continuacion ->
  addOnCompleteListener { tarea ->
    if (continuacion.isActive) continuacion.resume(if (tarea.isSuccessful) tarea.result else null)
  }
}

/** La posición, o null si no hay permiso o no llega a tiempo. Sin GPS: antenas y Wi-Fi. */
@SuppressLint("MissingPermission") // Se comprueba en tienePermisoDeFondo.
private suspend fun pedirPosicion(contexto: Context, ahora: Long): Location? {
  if (!tienePermisoDeFondo(contexto)) return null
  val cliente = LocationServices.getFusedLocationProviderClient(contexto)
  return try {
    val ultima = cliente.lastLocation.esperar()
    if (ultima != null && ahora - ultima.time < POSICION_RECIENTE_MS) return ultima
    val cancelar = CancellationTokenSource()
    val peticion =
      CurrentLocationRequest.Builder()
        .setPriority(Priority.PRIORITY_BALANCED_POWER_ACCURACY)
        .setMaxUpdateAgeMillis(POSICION_RECIENTE_MS)
        .build()
    withTimeoutOrNull(ESPERA_POSICION_MS) {
      cliente.getCurrentLocation(peticion, cancelar.token).esperar()
    } ?: run {
      cancelar.cancel()
      null
    }
  } catch (_: SecurityException) {
    null
  }
}

/**
 * El nombre con la regla de la app (nombreUbicacion en src/utils/geocode.ts): «barrio, ciudad», o la
 * ciudad, o el barrio, o la comarca. La misma que `nombreDelSitio` en
 * modules/ubicacion-significativa: si cambia una, cambian las dos.
 */
private suspend fun nombreDe(contexto: Context, sitio: Location): String? {
  if (!Geocoder.isPresent()) return null
  // El geocodificador no tiene tiempo límite y no se puede cancelar: se le deja terminar solo.
  val direccion: Address? =
    withTimeoutOrNull(ESPERA_NOMBRE_MS) {
      withContext(Dispatchers.IO) {
        try {
          @Suppress("DEPRECATION")
          Geocoder(contexto, Locale.forLanguageTag("es-ES"))
            .getFromLocation(sitio.latitude, sitio.longitude, 1)
            ?.firstOrNull()
        } catch (_: Exception) {
          null
        }
      }
    }
  val d = direccion ?: return null
  fun limpio(texto: String?) = texto?.trim()?.takeIf { it.isNotEmpty() }
  val barrio = limpio(d.subLocality)
  val ciudad = limpio(d.locality)
  if (barrio != null && ciudad != null && barrio != ciudad) return "$barrio, $ciudad"
  return ciudad ?: barrio ?: limpio(d.subAdminArea)
}

/**
 * La ubicación actual movida a donde está ahora el teléfono, para pedírsela al servidor. Null si
 * sigue en el mismo sitio (se queda lo de la app) o si no se sabe dónde está.
 */
suspend fun ubicacionAlDia(contexto: Context, lugar: LugarWidget, ahora: Long): LugarWidget? {
  if (lugar.id != ID_UBICACION_ACTUAL) return null
  val guardada = Almacen.leerUbicacion(contexto)
  val deLaApp = lugar.actualizadoEn

  val usar = posicionSinPedir(guardada, deLaApp, ahora)
  var nombre: String? = null
  val posicion: Location =
    when {
      usar != null -> {
        nombre = usar.nombre
        ubicacion(usar.lat, usar.lon)
      }
      // La app se abrió hace poco y su posición es buena: no hace falta pedir otra.
      deLaApp != null && ahora - deLaApp < POSICION_RECIENTE_MS -> return null
      else ->
        pedirPosicion(contexto, ahora)
          ?: if (guardada != null && guardada.en > (deLaApp ?: Long.MIN_VALUE)) {
            // Vieja, pero más nueva que lo de la app: es lo último que se sabe.
            nombre = guardada.nombre
            ubicacion(guardada.lat, guardada.lon)
          } else {
            return null
          }
    }

  val distancia = posicion.distanceTo(ubicacion(lugar.lat, lugar.lon))
  if (distancia <= MISMO_SITIO_METROS) return null
  if (nombre == null) nombre = nombreDe(contexto, posicion)
  return LugarWidget(
    id = lugar.id,
    nombre = nombre ?: "Mi ubicación",
    lat = posicion.latitude,
    lon = posicion.longitude,
    estacion = if (distancia < LEJOS_DE_LA_ESTACION_METROS) lugar.estacion else null,
    actualizadoEn = null,
    aviso = null,
    datos = emptyMap(),
  )
}

private fun ubicacion(lat: Double, lon: Double) =
  Location("").apply {
    latitude = lat
    longitude = lon
  }
