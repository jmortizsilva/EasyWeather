// Deja al widget lo que tiene que enseñar, cada vez que cambia algo de los lugares: en iOS, en el App
// Group; en Android, en el módulo del widget (modules/widget-tiempo). No pinta nada. Los textos se
// deciden en datosWidget.ts, los mismos para los dos; aquí solo se escriben y se avisa al sistema.

import { ExtensionStorage } from '@bacons/apple-targets';
import * as Application from 'expo-application';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { guardarDatosWidget } from '../../modules/widget-tiempo';
import { CURRENT_LOCATION_ID, usePlaces } from '../state/PlacesContext';
import { eleccionAplicable } from '../utils/estaciones';
import { destinoDeWidget } from '../utils/servidorPropio';
import { haceFaltaSeguirParaWidget } from '../utils/permisoWidget';
import { ofrecerPermisoPorWidget, sincronizarSeguimientoWidget } from '../utils/ubicacionFondo';
import { hayWidgetDeUbicacion } from './widgetDeUbicacion';
import { FuenteLugar, datosWidget } from './datosWidget';

/** Clave en el almacén compartido; el widget la lee con el mismo nombre (Datos.swift). */
const CLAVE = 'datosWidget';
/** Al cargar un lugar llegan previsión, medición y avisos casi a la vez: se escribe una vez. */
const ESPERA_MS = 1000;

export default function PublicadorWidget() {
  const {
    places,
    currentLocationPlace,
    forecastByPlace,
    observacionByPlace,
    avisosByPlace,
    estacionPorLugar,
    predeterminadoId,
    cargado,
  } = usePlaces();

  // El seguimiento que avisa al widget al moverte: al abrir y al volver a la app, por si el
  // permiso de ubicación ha cambiado mientras tanto. Antes, si hay un widget de «Mi ubicación» y
  // falta el permiso, se ofrece (una vez).
  useEffect(() => {
    if (!cargado || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return;
    const alAbrir = async () => {
      const hayWidget = await hayWidgetDeUbicacion();
      await ofrecerPermisoPorWidget(hayWidget);
      await sincronizarSeguimientoWidget(
        haceFaltaSeguirParaWidget({
          plataforma: Platform.OS,
          hayWidgetDeUbicacion: hayWidget,
          predeterminadoFijo: predeterminadoId !== CURRENT_LOCATION_ID,
        }),
      );
    };
    void alAbrir();
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void alAbrir();
    });
    return () => suscripcion.remove();
  }, [cargado, predeterminadoId]);

  useEffect(() => {
    // El grupo sale del identificador REAL de la app, no del de app.json: con Metro, la
    // configuración de Expo dice el de la app publicada aunque esto sea la de pruebas.
    const id = Application.applicationId;
    if (Platform.OS === 'ios' ? !id : Platform.OS !== 'android') return;

    const temporizador = setTimeout(() => {
      const lugares = currentLocationPlace ? [currentLocationPlace, ...places] : places;
      const fuentes: FuenteLugar[] = lugares.map((place) => ({
        place,
        forecast: forecastByPlace[place.id]?.forecast,
        updatedAt: forecastByPlace[place.id]?.updatedAt,
        observacion: observacionByPlace[place.id],
        avisos: avisosByPlace[place.id],
        estacion: eleccionAplicable(estacionPorLugar[place.id], place)
          ? estacionPorLugar[place.id]?.id
          : undefined,
      }));
      const datos = JSON.stringify(datosWidget(fuentes, destinoDeWidget()));
      if (Platform.OS === 'android') {
        // Un fallo aquí deja el widget con lo de la vez anterior, que lleva su hora: no tumba la app.
        guardarDatosWidget(datos).catch(() => undefined);
        return;
      }
      new ExtensionStorage(`group.${id}`).set(CLAVE, datos);
      ExtensionStorage.reloadWidget();
    }, ESPERA_MS);
    return () => clearTimeout(temporizador);
  }, [
    places,
    currentLocationPlace,
    forecastByPlace,
    observacionByPlace,
    avisosByPlace,
    estacionPorLugar,
  ]);

  return null;
}
