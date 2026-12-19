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
   * Cómo nombra TalkBack el rol de las filas de los días. Solo en Android: un elemento tiene un solo
   * rol, y como deslizable («deslizable») no se sabía que el doble toque abre el día. Con este texto
   * sigue funcionando como deslizable. En iOS no hace falta: VoiceOver dice ajustable y botón.
   */
  rolDia?: string;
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
  /**
   * La explicación al abrir la app con un widget de «Mi ubicación» puesto y sin el permiso de segundo
   * plano. Sale una sola vez (Jose, 2026-12-17). En Android hace también de la explicación que exige
   * Google Play, así que dice lo mismo que `explicacionFondo`: que se recoge con la app cerrada y
   * adónde va.
   */
  explicacionWidget: { titulo: string; texto: string };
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
  explicacionWidget: {
    titulo: 'El widget y tu ubicación',
    texto:
      'Para que el widget de Mi ubicación cambie de sitio cuando te mueves, aunque no abras la app, EasyWeather necesita el permiso de ubicación «Siempre». Para el widget, la ubicación no sale del teléfono.\n\n' +
      'A continuación iOS te preguntará.',
  },
};

/**
 * Cómo se llama la opción si el teléfono no lo dice: solo pasa en Android 10, que no tiene forma
 * de preguntarlo y la llamaba así.
 */
export const OPCION_SIEMPRE_POR_DEFECTO = 'Permitir todo el tiempo';

// La ruta de Ajustes es la de un Pixel; en otras marcas cambia algo, pero «Aplicaciones» y
// «Permisos» suelen estar. El nombre de la opción lo da el teléfono (`nombreOpcionSiempre`):
// cambia con la versión y la marca, y uno fijo mandaba a buscar una opción que no estaba.
const android = (opcion: string): TextosPlataforma => ({
  pistaCompartir: 'Abre las opciones para compartir',
  sinPermisoFondo: `Sin el permiso de ubicación «${opcion}», los avisos usarán la última ubicación conocida. Puedes concederlo en Ajustes, Aplicaciones, EasyWeather, Permisos, Ubicación.`,
  quienPregunta: 'A continuación Android te preguntará por esos permisos.',
  notificacionesBloqueadas:
    'Android tiene bloqueadas las notificaciones de EasyWeather. Puedes permitirlas en Ajustes, Aplicaciones, EasyWeather, Notificaciones.',
  avisoSinPermisoFondo: `Sin el permiso de ubicación «${opcion}», los avisos usarán tu última ubicación conocida.`,
  pistaDia: 'abrir la ficha completa del día',
  rolDia: 'botón ajustable',
  explicacionFondo: {
    titulo: 'Ubicación en segundo plano',
    texto:
      'EasyWeather recoge tu ubicación aunque la app esté cerrada o no la estés usando, para que los avisos de temperatura, los avisos oficiales y el resumen te lleguen del sitio donde estás. La ubicación se envía al servidor de los avisos solo mientras tengas algún aviso activado, y no se comparte con nadie más. El widget de Mi ubicación también la usa, sin que salga del teléfono.\n\n' +
      `En la pantalla siguiente, elige «${opcion}».`,
  },
  explicacionWidget: {
    titulo: 'El widget y tu ubicación',
    texto:
      'Para que el widget de Mi ubicación cambie de sitio cuando te mueves, EasyWeather recoge tu ubicación aunque la app esté cerrada o no la estés usando. Para el widget, la ubicación no sale del teléfono.\n\n' +
      `En la pantalla siguiente, elige «${opcion}».`,
  },
});

/**
 * @param opcionSiempre en Android, cómo llama el teléfono a la opción de ubicación en segundo
 *   plano. En iOS no se usa.
 */
export function textosDePlataforma(
  plataforma: string,
  opcionSiempre: string = OPCION_SIEMPRE_POR_DEFECTO,
): TextosPlataforma {
  return plataforma === 'android' ? android(opcionSiempre) : IOS;
}
