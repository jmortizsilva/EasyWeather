import { CURRENT_LOCATION_ID, NotificationSettings, Place } from '../../types';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../ajustesAvisos';
import { construirPayload } from '../payloadAvisos';

const BADAJOZ: Place = { id: 'b', name: 'Badajoz', lat: 38.88, lon: -6.97 };
const AQUI = { lat: 41.38, lon: 2.17, nombre: 'Barcelona' };
const resolver = (id: string) => (id === 'b' ? BADAJOZ : undefined);

const resumen = (placeId: string): NotificationSettings => ({
  ...DEFAULT_NOTIFICATION_SETTINGS,
  threshold: { ...DEFAULT_NOTIFICATION_SETTINGS.threshold, enabled: true },
  summaries: [{ id: '1', placeId, hour: 8, minute: 0, fields: [], enabled: true }],
});

describe('construirPayload', () => {
  // De aquí salen el aviso de temperatura y los oficiales: sin ubicación, el servidor se los salta.
  it('con un lugar predeterminado fijo, la ubicación del teléfono es ese lugar', () => {
    const p = construirPayload(resumen('b'), resolver, null, {}, BADAJOZ);
    expect(p.ubicacion).toEqual({ lat: 38.88, lon: -6.97, nombre: 'Badajoz' });
    expect(p.umbral).not.toBeNull();
  });

  it('y la estación es la elegida para ese lugar, no la de Mi ubicación', () => {
    const estaciones = {
      b: { id: '4452', nombre: 'Badajoz', lat: 38.88, lon: -6.97 },
      [CURRENT_LOCATION_ID]: { id: '0076', nombre: 'El Prat' },
    };
    const p = construirPayload(resumen('b'), resolver, null, estaciones, BADAJOZ);
    expect(p.estacion?.idema).toBe('4452');
    expect(p.resumenes[0].estacion).toBe('4452');
  });

  it('un resumen de Mi ubicación con predeterminado fijo va con el sitio leído, sin seguir', () => {
    const [r] = construirPayload(
      resumen(CURRENT_LOCATION_ID),
      resolver,
      AQUI,
      {},
      BADAJOZ,
    ).resumenes;
    expect(r).toMatchObject({ seguirUbicacion: false, lat: 41.38, nombre: 'Barcelona' });
  });

  it('sin predeterminado fijo sigue como siempre', () => {
    const enCasa = () => ({ id: CURRENT_LOCATION_ID, name: 'Barcelona', lat: 41.38, lon: 2.17 });
    const p = construirPayload(resumen(CURRENT_LOCATION_ID), enCasa, AQUI, {}, undefined);
    expect(p.ubicacion).toEqual(AQUI);
    expect(p.resumenes[0].seguirUbicacion).toBe(true);
  });
});
