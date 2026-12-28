import { CURRENT_LOCATION_ID, NotificationSettings, Place } from '../../types';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../ajustesAvisos';
import {
  debePedirUbicacion,
  notaOficiales,
  notaTemperatura,
  predeterminadoAlQuitar,
  resolverPredeterminado,
  usoDeUbicacion,
} from '../lugarPredeterminado';

const lugar = (id: string): Place => ({ id, name: id, lat: 0, lon: 0 });
const LISTA = [lugar('a'), lugar('b'), lugar('c')];

describe('resolverPredeterminado', () => {
  it('un lugar guardado manda, haya ubicación o no', () => {
    expect(resolverPredeterminado('b', LISTA, true)).toBe('b');
    expect(resolverPredeterminado('b', LISTA, false)).toBe('b');
  });

  it('quien da la ubicación y no ha elegido sigue como siempre', () => {
    expect(resolverPredeterminado(undefined, LISTA, true)).toBe(CURRENT_LOCATION_ID);
  });

  // El fallo que contó el probador: con su ciudad guardada, Hoy se abría vacía.
  it('sin ubicación se abre en el primer lugar de la lista', () => {
    expect(resolverPredeterminado(undefined, LISTA, false)).toBe('a');
    expect(resolverPredeterminado(CURRENT_LOCATION_ID, LISTA, false)).toBe('a');
  });

  it('un lugar que ya no está no vale', () => {
    expect(resolverPredeterminado('x', LISTA, true)).toBe(CURRENT_LOCATION_ID);
    expect(resolverPredeterminado('x', LISTA, false)).toBe('a');
  });

  it('sin ubicación ni lugares queda Mi ubicación', () => {
    expect(resolverPredeterminado(undefined, [], false)).toBe(CURRENT_LOCATION_ID);
  });
});

describe('debePedirUbicacion', () => {
  const base = { concedido: false, sinContestar: false, sePuedePedir: true };
  it('pregunta si nunca se ha preguntado, y no si ya está concedida', () => {
    expect(debePedirUbicacion({ ...base, sinContestar: true })).toBe(true);
    expect(debePedirUbicacion({ ...base, concedido: true, instalacion: '2' })).toBe(false);
  });
  // La copia de seguridad de Android trae la nota de «ya preguntado» de otra instalación.
  it('en Android pregunta una vez por instalación, aunque se haya restaurado una copia', () => {
    expect(debePedirUbicacion({ ...base, instalacion: '2', preguntadoEn: '1' })).toBe(true);
    expect(debePedirUbicacion({ ...base, instalacion: '2' })).toBe(true);
    expect(debePedirUbicacion({ ...base, instalacion: '2', preguntadoEn: '2' })).toBe(false);
  });
  it('no insiste si el sistema ya no enseña el diálogo, ni en iOS tras un no', () => {
    expect(debePedirUbicacion({ ...base, sePuedePedir: false, instalacion: '2' })).toBe(false);
    expect(debePedirUbicacion(base)).toBe(false);
  });
});

describe('predeterminadoAlQuitar', () => {
  it('quitar otro lugar no lo cambia', () => {
    expect(predeterminadoAlQuitar('a', 'b', LISTA, false)).toBe('b');
  });
  it('con permiso pasa a Mi ubicación', () => {
    expect(predeterminadoAlQuitar('b', 'b', LISTA, true)).toBe(CURRENT_LOCATION_ID);
  });
  it('sin permiso pasa al siguiente, y del último al primero', () => {
    expect(predeterminadoAlQuitar('b', 'b', LISTA, false)).toBe('c');
    expect(predeterminadoAlQuitar('c', 'c', LISTA, false)).toBe('a');
  });
  it('sin nada que elegir queda Mi ubicación', () => {
    expect(predeterminadoAlQuitar('a', 'a', [lugar('a')], false)).toBe(CURRENT_LOCATION_ID);
  });
});

describe('usoDeUbicacion', () => {
  const base = DEFAULT_NOTIFICATION_SETTINGS;
  const temperatura: NotificationSettings = {
    ...base,
    threshold: { ...base.threshold, enabled: true },
  };
  const conResumen = (placeId: string, enabled = true): NotificationSettings => ({
    ...base,
    summaries: [{ id: '1', placeId, hour: 8, minute: 0, fields: [], enabled }],
  });

  it('con un lugar fijo no se sigue nunca al teléfono', () => {
    expect(usoDeUbicacion(temperatura, 'a')).toEqual({ seguir: false, resumenSinSeguir: false });
    expect(usoDeUbicacion(conResumen(CURRENT_LOCATION_ID), 'a')).toEqual({
      seguir: false,
      resumenSinSeguir: true,
    });
  });

  it('con Mi ubicación se sigue si algún aviso la usa', () => {
    expect(usoDeUbicacion(temperatura, CURRENT_LOCATION_ID).seguir).toBe(true);
    expect(usoDeUbicacion(conResumen(CURRENT_LOCATION_ID), CURRENT_LOCATION_ID).seguir).toBe(true);
  });

  it('un resumen de una ciudad, o uno desactivado, no hace seguir a nadie', () => {
    expect(usoDeUbicacion(conResumen('a'), CURRENT_LOCATION_ID).seguir).toBe(false);
    expect(usoDeUbicacion(conResumen(CURRENT_LOCATION_ID, false), 'a').resumenSinSeguir).toBe(
      false,
    );
  });
});

describe('notas de Avisos', () => {
  it('nombran el lugar fijo, y sin él hablan de tu ubicación', () => {
    expect(notaTemperatura('Badajoz')).toBe(
      'Te avisa cuando la temperatura en Badajoz sube de tu máximo o baja de tu mínimo.',
    );
    expect(notaTemperatura(undefined)).toContain('tu ubicación actual');
    expect(notaOficiales('Badajoz')).toContain('Te llegan los de la zona de Badajoz.');
    expect(notaOficiales(undefined)).toContain('tu ubicación');
  });
});
