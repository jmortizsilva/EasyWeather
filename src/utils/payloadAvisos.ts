import { CURRENT_LOCATION_ID, NotificationSettings, Place } from '../types';
import { eleccionAplicable, EstacionElegida } from './estaciones';
import type { ResumenServidor, SincronizacionAvisos } from './push';
import { UbicacionConNombre } from './ubicacionAvisos';

// Lo que se le manda al servidor de avisos. Lógica pura.

// La estacion elegida para el lugar predeterminado ("Mi ubicacion" o uno fijo), tal y como la entiende el servidor. Viaja con el punto
// donde se eligio: sin el, el servidor no puede dormirla cuando el telefono se va lejos, y quien
// fijara la estacion de su pueblo recibiria en Valencia un aviso medido a 350 km.
function estacionDeLaUbicacion(
  elegida: EstacionElegida | undefined,
): { idema: string; lat?: number; lon?: number } | null {
  return elegida ? { idema: elegida.id, lat: elegida.lat, lon: elegida.lon } : null;
}

// Construye el estado completo de avisos para el servidor a partir de los ajustes. Los resumenes de
// "mi ubicacion" van con seguirUbicacion=true (el servidor usa la ubicacion viva del telefono); los
// de una ciudad fija llevan su lat/lon.
//
// El servidor guarda UNA ubicacion por telefono, y de ella salen el aviso de temperatura y los
// oficiales. Con un lugar predeterminado fijo va ese lugar, asi que un resumen de "mi ubicacion" se
// manda entonces como fijo, con el ultimo sitio leido: si fuera con seguirUbicacion, daria el tiempo
// del predeterminado.
// Un resumen sin lugar resoluble (ubicacion aun desconocida)
// se omite; se registrara cuando se sepa la ubicacion.
export function construirPayload(
  next: NotificationSettings,
  resolvePlace: (id: string) => Place | undefined,
  ubicacionActual: UbicacionConNombre | null,
  estacionPorLugar: Record<string, EstacionElegida>,
  predeterminadoFijo: Place | undefined,
): SincronizacionAvisos {
  const zonaHoraria = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const resumenes: ResumenServidor[] = [];
  for (const s of next.summaries) {
    if (!s.enabled) {
      continue;
    }
    const esUbicacion = s.placeId === CURRENT_LOCATION_ID;
    const place =
      esUbicacion && predeterminadoFijo && ubicacionActual
        ? { ...ubicacionActual, name: ubicacionActual.nombre ?? 'tu ubicación' }
        : resolvePlace(s.placeId);
    if (!place) {
      continue;
    }
    const seguirUbicacion = esUbicacion && !predeterminadoFijo;
    const elegida = estacionPorLugar[s.placeId];
    resumenes.push({
      id: s.id,
      hora: s.hour,
      minuto: s.minute,
      campos: s.fields,
      seguirUbicacion,
      lat: place.lat,
      lon: place.lon,
      nombre: place.name,
      // Solo en los de lugar fijo: los que te siguen usan la del dispositivo, que viaja abajo con
      // el punto donde se eligio para que el servidor pueda dormirla si te alejas.
      estacion: !seguirUbicacion && eleccionAplicable(elegida, place) ? elegida.id : null,
    });
  }
  return {
    zonaHoraria,
    ubicacion: predeterminadoFijo
      ? {
          lat: predeterminadoFijo.lat,
          lon: predeterminadoFijo.lon,
          nombre: predeterminadoFijo.name,
        }
      : ubicacionActual,
    umbral: next.threshold.enabled
      ? { maxThreshold: next.threshold.maxThreshold, minThreshold: next.threshold.minThreshold }
      : null,
    resumenes,
    avisosOficiales: next.avisosOficiales?.enabled
      ? {
          nivelMinimo: next.avisosOficiales.nivelMinimo,
          fenomenosSilenciados: next.avisosOficiales.fenomenosSilenciados ?? [],
        }
      : null,
    estacion: estacionDeLaUbicacion(
      estacionPorLugar[predeterminadoFijo?.id ?? CURRENT_LOCATION_ID],
    ),
  };
}
