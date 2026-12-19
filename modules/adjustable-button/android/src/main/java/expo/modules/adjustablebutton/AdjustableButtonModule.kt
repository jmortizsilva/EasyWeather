package expo.modules.adjustablebutton

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Los mismos nombres que la parte de iOS (ios/AdjustableButtonModule.swift). */
class AdjustableButtonModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AdjustableButton")

    View(AdjustableButtonView::class) {
      Events(
        "onAccessibilityIncrement",
        "onAccessibilityDecrement",
        "onAccessibilityActivate",
        "onAccessibilityScrollNext",
        "onAccessibilityScrollPrevious",
      )

      Prop("label") { view: AdjustableButtonView, label: String -> view.etiqueta = label }

      Prop("esBoton") { view: AdjustableButtonView, esBoton: Boolean? ->
        view.esBoton = esBoton ?: true
      }

      // En iOS obliga a VoiceOver a volver a mirar la pantalla. En Android no hace falta: TalkBack
      // no guarda una copia de los elementos.
      Prop("refrescoAccesibilidad") { _: AdjustableButtonView, _: Int? -> }

      Prop("value") { view: AdjustableButtonView, value: String -> view.valor = value }

      Prop("valueOnIncrement") { view: AdjustableButtonView, value: String ->
        view.valorAlSubir = value
      }

      Prop("valueOnDecrement") { view: AdjustableButtonView, value: String ->
        view.valorAlBajar = value
      }

      Prop("hint") { view: AdjustableButtonView, hint: String -> view.pista = hint }

      Prop("rol") { view: AdjustableButtonView, rol: String? -> view.rol = rol ?: "" }
    }
  }
}
