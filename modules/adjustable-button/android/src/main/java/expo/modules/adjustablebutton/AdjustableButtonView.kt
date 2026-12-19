package expo.modules.adjustablebutton

import android.content.Context
import android.os.Bundle
import android.view.View
import androidx.core.view.AccessibilityDelegateCompat
import androidx.core.view.ViewCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat.AccessibilityActionCompat
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/**
 * La parte de Android de la fila ajustable: un control deslizante para TalkBack cuyo nombre es el
 * día (o el control de lugares) y cuyo ESTADO es el dato que se está oyendo.
 *
 * POR QUÉ HACE FALTA. Con React Native, el nombre y el valor van juntos en una sola descripción
 * («sábado 21, Temperatura: mínima…»); al cambiar el dato cambia la descripción entera, y TalkBack la
 * volvía a leer con el día delante cada vez (probado por Jose el 2026-11-21). Un control nativo
 * tiene el valor aparte, en el estado, y cuando solo cambia el estado TalkBack lee solo eso.
 *
 * EL DÍA VA DENTRO DEL ESTADO, no en el nombre. En un control deslizante TalkBack lee primero el
 * estado y después el nombre, y con el día en el nombre se oía «dato… día» al pasar de una fila a
 * otra (Jose, el mismo día). Así que mientras la fila no tiene el foco, el estado es «día, dato» y
 * el nombre va vacío; al ajustar con el foco dentro, el estado pasa a ser solo el dato, que es lo
 * único que se oye; y al salir de la fila vuelve a «día, dato» sin sonar, porque ya no tiene el foco.
 * Se queda como control deslizante porque es lo que hace que TalkBack ajuste al deslizar.
 *
 * El estado se fija aquí, dentro de la acción, con el valor que JavaScript mandó por adelantado,
 * igual que en iOS: así no hay que esperar al viaje de ida y vuelta a JavaScript.
 */
class AdjustableButtonView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext) {
  private val onAccessibilityIncrement by EventDispatcher()
  private val onAccessibilityDecrement by EventDispatcher()
  private val onAccessibilityActivate by EventDispatcher()

  var etiqueta: String = ""
    set(value) {
      field = value
      fijarEstado()
    }

  var valor: String = ""
    set(value) {
      field = value
      fijarEstado()
    }

  /** Si TalkBack tiene el foco en la fila y ya se ha ajustado: entonces se oye solo el dato. */
  private var ajustando = false

  var valorAlSubir: String = ""
  var valorAlBajar: String = ""

  /**
   * El NOMBRE de la acción de tocar dos veces («abrir la ficha completa del día»), no una pista
   * entera: TalkBack le pone delante «Toca dos veces para» y lo dice al final, tras una pausa.
   * No va en hintText: la fila no tiene nombre (el día va en el estado, ver arriba), y TalkBack
   * toma la sugerencia por nombre y la leía antes que el día, en cada fila (Jose, 2026-12-16).
   */
  var pista: String = ""

  /**
   * Cómo nombra TalkBack el rol («botón ajustable»). Sin esto decía «deslizable» y no se sabía que
   * la fila se abre (probadores, 2026-12-19). Un nodo tiene un solo rol: este texto solo cambia lo
   * que se dice, y el nodo sigue siendo un SeekBar para que TalkBack ajuste al deslizar.
   */
  var rol: String = ""

  /** Las filas de los días se abren; el control de lugares no tiene nada que activar. */
  var esBoton: Boolean = true

  init {
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    isFocusable = true
    ViewCompat.setAccessibilityDelegate(
      this,
      object : AccessibilityDelegateCompat() {
        override fun onInitializeAccessibilityNodeInfo(
          host: View,
          info: AccessibilityNodeInfoCompat,
        ) {
          super.onInitializeAccessibilityNodeInfo(host, info)
          info.className = "android.widget.SeekBar"
          if (rol.isNotEmpty()) info.roleDescription = rol
          info.addAction(AccessibilityActionCompat.ACTION_SCROLL_FORWARD)
          info.addAction(AccessibilityActionCompat.ACTION_SCROLL_BACKWARD)
          if (esBoton) {
            info.isClickable = true
            info.addAction(
              if (pista.isNotEmpty()) {
                AccessibilityActionCompat(AccessibilityNodeInfoCompat.ACTION_CLICK, pista)
              } else {
                AccessibilityActionCompat.ACTION_CLICK
              },
            )
          }
        }

        override fun performAccessibilityAction(host: View, action: Int, args: Bundle?): Boolean {
          when (action) {
            AccessibilityActionCompat.ACTION_SCROLL_FORWARD.id -> {
              ajustando = true
              if (valorAlSubir.isNotEmpty()) valor = valorAlSubir
              onAccessibilityIncrement(mapOf<String, Any>())
              return true
            }
            AccessibilityActionCompat.ACTION_SCROLL_BACKWARD.id -> {
              ajustando = true
              if (valorAlBajar.isNotEmpty()) valor = valorAlBajar
              onAccessibilityDecrement(mapOf<String, Any>())
              return true
            }
            AccessibilityActionCompat.ACTION_CLEAR_ACCESSIBILITY_FOCUS.id -> {
              ajustando = false
              fijarEstado()
            }
            AccessibilityActionCompat.ACTION_CLICK.id ->
              if (esBoton) {
                onAccessibilityActivate(mapOf<String, Any>())
                return true
              }
          }
          return super.performAccessibilityAction(host, action, args)
        }
      },
    )
  }

  /** Android solo avisa a TalkBack si el estado cambia de verdad, así que repetirlo no suena dos veces. */
  private fun fijarEstado() {
    val texto = if (ajustando || etiqueta.isEmpty()) valor else "$etiqueta, $valor"
    if (texto.isNotEmpty()) ViewCompat.setStateDescription(this, texto)
  }

  /** La fila entera es un solo elemento: sus textos no se recorren por separado. */
  override fun onViewAdded(child: View) {
    super.onViewAdded(child)
    child.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
  }
}
