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

export function debeOfrecerPermisoPorWidget(s: SituacionPermisoWidget): boolean {
  return s.hayWidgetDeUbicacion && !s.permisoConcedido && s.sePuedePedir && !s.yaOfrecido;
}
