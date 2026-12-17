// Los textos que dependen del sistema: cómo se llama el permiso, dónde están los ajustes y quién
// pregunta. En iOS se quedan como estaban; los de Android los aprobó Jose el 2026-11-21.
//
// Lógica pura: la plataforma se pasa, no se lee aquí, para poder probar las dos.

import { CONTROL_PAGINAS_HINT } from './paginasLugar';

export type Plataforma = 'ios' | 'android';

export interface TextosPlataforma {
  /** Pista del botón Compartir de la ficha del lugar. */
  pistaCompartir: string;
  /** Estado de la ubicación en Avisos cuando falta el permiso de segundo plano. */
  sinPermisoFondo: string;
  /** Última frase de la explicación antes de pedir los permisos de los avisos. */
  quienPregunta: string;
  /** Diálogo «Notificaciones bloqueadas». */
  notificacionesBloqueadas: string;
  /** Aviso al activar un aviso sin conceder la ubicación en segundo plano. */
  avisoSinPermisoFondo: string;
  /**
   * Lo que se dice de las filas de los días, que se abren. En iOS es la pista de VoiceOver, entera.
   * En Android es el NOMBRE de la acción de tocar: TalkBack le pone delante «Toca dos veces para» y
   * lo dice al final, tras una pausa. Como pista se leía antes que el día, en cada fila, porque la
   * fila no tiene nombre y TalkBack toma la pista por nombre (Jose, 2026-12-16).
   */
  pistaDia: string;
  /**
   * Pista del control que pasa de un lugar a otro en Hoy. Solo en iOS: en Android se leía antes que
   * el lugar, por lo mismo que la de los días, y TalkBack ya anuncia el control como deslizante.
   */
  pistaControlLugares?: string;
  /**
   * La explicación previa a pedir la ubicación en segundo plano. Solo en Android: Google Play exige
   * que la app diga, justo antes y con sus palabras, que la recoge con la app cerrada, para qué y
   * adónde va, y que se acepte con un botón. iOS no la pide y allí no sale.
   */
  explicacionFondo?: { titulo: string; texto: string };
}

const IOS: TextosPlataforma = {
  pistaCompartir: 'Abre la hoja para compartir de iOS',
  sinPermisoFondo:
    'Sin el permiso de ubicación «Siempre», los avisos usarán la última ubicación conocida. Puedes concederlo en Ajustes de iOS, en EasyWeather.',
  quienPregunta: 'A continuación iOS te preguntará por esos permisos.',
  notificacionesBloqueadas:
    'iOS tiene bloqueadas las notificaciones de EasyWeather. Puedes permitirlas en Ajustes de iOS, en EasyWeather, Notificaciones.',
  avisoSinPermisoFondo:
    'Sin permiso de ubicación siempre, los avisos usarán tu última ubicación conocida.',
  pistaDia: 'Toca dos veces para abrir la ficha completa del día',
  pistaControlLugares: CONTROL_PAGINAS_HINT,
};

// La ruta de Ajustes es la de un Pixel; en otras marcas cambia algo, pero «Aplicaciones» y
// «Permisos» suelen estar. «Permitir todo el tiempo» es como lo llama Android en español.
const ANDROID: TextosPlataforma = {
  pistaCompartir: 'Abre las opciones para compartir',
  sinPermisoFondo:
    'Sin el permiso de ubicación «Permitir todo el tiempo», los avisos usarán la última ubicación conocida. Puedes concederlo en Ajustes, Aplicaciones, EasyWeather, Permisos, Ubicación.',
  quienPregunta: 'A continuación Android te preguntará por esos permisos.',
  notificacionesBloqueadas:
    'Android tiene bloqueadas las notificaciones de EasyWeather. Puedes permitirlas en Ajustes, Aplicaciones, EasyWeather, Notificaciones.',
  avisoSinPermisoFondo:
    'Sin permiso de ubicación todo el tiempo, los avisos usarán tu última ubicación conocida.',
  pistaDia: 'abrir la ficha completa del día',
  explicacionFondo: {
    titulo: 'Ubicación en segundo plano',
    texto:
      'EasyWeather recoge tu ubicación aunque la app esté cerrada o no la estés usando, para que los avisos de temperatura, los avisos oficiales y el resumen te lleguen del sitio donde estás. La ubicación se envía al servidor de los avisos y no se comparte con nadie más. Solo se usa mientras tengas algún aviso activado.\n\n' +
      'En la pantalla siguiente, elige «Permitir todo el tiempo».',
  },
};

export function textosDePlataforma(plataforma: string): TextosPlataforma {
  return plataforma === 'android' ? ANDROID : IOS;
}
