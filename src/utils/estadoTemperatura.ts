import { ThresholdAlert } from '../types';
import { numeroEs } from './text';

// Si el aviso de temperatura tiene algo por guardar, y cómo se dice encima del botón. Sin esto el
// botón estaba siempre activo y no había forma de saber si lo de la pantalla estaba ya guardado (un
// probador, 2026-12-28).

type Limites = Pick<ThresholdAlert, 'maxThreshold' | 'minThreshold'>;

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
