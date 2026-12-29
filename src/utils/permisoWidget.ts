// Cuándo se ofrece el permiso de ubicación en segundo plano por el widget de «Mi ubicación». Sin él,
// quien usa el widget y no tiene avisos nunca veía la petición, y el widget se quedaba en el sitio
// donde se abrió la app por última vez. Se decidió pedirlo aquí y no al abrir la app por primera
// vez (Jose, 2026-12-17): Google Play exige pedirlo ligado a la función que lo usa, y al inicio
// serían tres o cuatro diálogos seguidos antes de ver el tiempo.
//
// Lógica pura: la fontanería está en ubicacionFondo.ts y src/widget/widgetDeUbicacion.ts.

export interface SituacionPermisoWidget {
  /** Si hay puesto un widget que enseña la ubicación actual. */
  hayWidgetDeUbicacion: boolean;
  /** Si el permiso de segundo plano ya está concedido. */
  permisoConcedido: boolean;
  /** Si el sistema todavía enseña el diálogo. Si no, solo queda Ajustes, y no se insiste. */
  sePuedePedir: boolean;
  /** Si ya se ofreció alguna vez. Se ofrece una sola, se conteste lo que se conteste. */
  yaOfrecido: boolean;
}

/**
 * Si hay que seguir la posición para el widget. Con un lugar predeterminado fijo solo hace falta si
 * hay un widget de «Mi ubicación», y eso solo se sabe de fijo en Android. En iOS lo apunta el propio
 * widget, y el de la 1.2.0 y la 1.2.1 todavía no lo hace: que no conste no quiere decir que no esté,
 * y apagarlo dejaría de mover un widget que sí está puesto.
 */
export function haceFaltaSeguirParaWidget(s: {
  plataforma: string;
  hayWidgetDeUbicacion: boolean;
  predeterminadoFijo: boolean;
}): boolean {
  return s.plataforma === 'ios' || s.hayWidgetDeUbicacion || !s.predeterminadoFijo;
}

export function debeOfrecerPermisoPorWidget(s: SituacionPermisoWidget): boolean {
  return s.hayWidgetDeUbicacion && !s.permisoConcedido && s.sePuedePedir && !s.yaOfrecido;
}
