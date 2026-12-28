import { ThresholdAlert } from '../types';
import { numeroEs } from './text';

// Si el aviso de temperatura tiene algo por guardar, y cómo se dice encima del botón. Sin esto el
// botón estaba siempre activo y no había forma de saber si lo de la pantalla estaba ya guardado (un
// probador, 2026-12-28).

type Limites = Pick<ThresholdAlert, 'maxThreshold' | 'minThreshold'>;

// Algo más de lo que se ha medido nunca en España (47,6 y -32), para que quepa casi cualquier sitio.
// Está para cazar erratas: con «530» se guardaba un aviso que no podía llegar.
export const GRADOS_MIN = -50;
export const GRADOS_MAX = 60;

/** Los grados tecleados, con coma o con punto. `undefined` si no es un número o está vacío. */
export function leerGrados(texto: string): number | undefined {
  const limpio = texto.trim().replace(',', '.');
  // Number('') es 0: borrar el campo guardaba cero grados.
  const valor = limpio === '' ? NaN : Number(limpio);
  return Number.isFinite(valor) ? valor : undefined;
}

function problemaDeUno(nombre: string, valor: number | undefined): string | undefined {
  if (valor === undefined) {
    return `Escribe los grados del ${nombre}`;
  }
  if (valor < GRADOS_MIN || valor > GRADOS_MAX) {
    return `El ${nombre} tiene que estar entre ${GRADOS_MIN} y ${GRADOS_MAX} grados`;
  }
  return undefined;
}

/** Los límites tecleados, o por qué no se pueden guardar. */
export function revisarLimites(
  textoMax: string,
  textoMin: string,
): { limites: Limites; problema?: undefined } | { limites?: undefined; problema: string } {
  const max = leerGrados(textoMax);
  const min = leerGrados(textoMin);
  const problema = problemaDeUno('máximo', max) ?? problemaDeUno('mínimo', min);
  if (problema !== undefined || max === undefined || min === undefined) {
    return { problema: problema ?? '' };
  }
  if (max <= min) {
    return { problema: 'El máximo tiene que ser mayor que el mínimo' };
  }
  return { limites: { maxThreshold: max, minThreshold: min } };
}

/** El borrador es siempre de un aviso encendido: al apagarlo se guarda solo. */
export function hayCambios(guardado: ThresholdAlert, borrador: Limites): boolean {
  return (
    !guardado.enabled ||
    guardado.maxThreshold !== borrador.maxThreshold ||
    guardado.minThreshold !== borrador.minThreshold
  );
}

export function textoEstadoTemperatura(guardado: ThresholdAlert, borrador: Limites): string {
  if (hayCambios(guardado, borrador)) {
    return 'Hay cambios sin guardar';
  }
  const max = guardado.maxThreshold;
  const unidad = max === 1 ? 'grado' : 'grados';
  return `Guardado: por encima de ${numeroEs(max)} ${unidad} o por debajo de ${numeroEs(guardado.minThreshold)}`;
}
