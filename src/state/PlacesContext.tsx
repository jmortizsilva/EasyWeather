import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Location from 'expo-location';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { anunciar } from '../accesibilidad/anuncios';
import { getAvisos } from '../services/avisos';
import { getObservacion } from '../services/observacion';
import { eleccionAplicable, EstacionElegida, MotivoSinDato } from '../utils/estaciones';
import { getCurrentByPlaces, getForecast } from '../services/openMeteo';
import { AvisosLugar, CURRENT_LOCATION_ID, CurrentObservation, Forecast, Place } from '../types';
import { distanciaMetros, MISMO_SITIO_METROS } from '../utils/distancia';
import { nombreUbicacion } from '../utils/geocode';
import {
  anuncioPredeterminado,
  debePedirUbicacion,
  errorActualizarSinPermiso,
  errorSinPermiso,
  predeterminadoAlQuitar,
  resolverPredeterminado,
  TEXTO_SIN_UBICACION,
} from '../utils/lugarPredeterminado';
import { ConsultaHecha, veredictoRefresco } from '../utils/refrescoPorLugar';
import { TempGuardada } from '../utils/tempActual';

const STORAGE_PLACES = 'tiempo.places';
const STORAGE_CURRENT_LOCATION = 'tiempo.currentLocation';
// v2: se añadieron sensación térmica, humedad, rachas, dirección, UV y precipitación;
// versionar la clave descarta cachés antiguas sin esos campos.
const STORAGE_FORECAST_PREFIX = 'tiempo.forecast.v2.';
const STORAGE_FORECAST_TS_PREFIX = 'tiempo.forecast.ts.v2.';
// Temperatura actual de todos los lugares (lista de "Mis lugares" y selector de "Hoy"), cada una
// con la hora en que se obtuvo para poder anunciar su antiguedad.
const STORAGE_CURRENT_TEMPS = 'tiempo.currentTemps.v1';
// Estacion de AEMET que el usuario ha elegido para cada lugar. Solo lugares FIJOS: para "Mi
// ubicacion" no se ofrece, porque una estacion fija deja de tener sentido en cuanto te mueves.
const STORAGE_ESTACIONES = 'tiempo.estacionPorLugar.v1';
const STORAGE_PREDETERMINADO = 'tiempo.lugarPredeterminado.v1';
// En qué instalación se preguntó por la ubicación (solo Android; ver debePedirUbicacion).
const STORAGE_PERMISO_PREGUNTADO = 'tiempo.permisoUbicacion.instalacion';
const FORECAST_TTL_MS = 30 * 60 * 1000;
// No se piden las temperaturas de todos los lugares mas de una vez cada 3 min al cambiar de
// pestana; es una sola llamada, pero no hace falta repetirla en cada foco.
const TEMPS_RECHECK_MS = 3 * 60 * 1000;
// No se vuelve a consultar el GPS más de una vez cada 2 minutos, para no gastar batería
// cuando se cambia de pestaña; y solo se considera que el usuario se ha movido de sitio
// si se ha desplazado más de 1,5 km (dentro de la misma ciudad la previsión es la misma).
const LOCATION_RECHECK_MS = 2 * 60 * 1000;
const LOCATION_CHANGED_METERS = MISMO_SITIO_METROS;
// La observacion medida no se vuelve a pedir mas de una vez cada 10 min por lugar: AEMET publica
// el parte una vez por hora (y con ~85 min de retraso), asi que insistir mas no trae nada nuevo.
const OBSERVACION_RECHECK_MS = 10 * 60 * 1000;
// Los avisos oficiales tampoco se repiten mas de una vez cada 10 min por lugar. AEMET reelabora el
// lote un par de veces al dia y lo actualiza cuando la situacion cambia; el servidor ya lo cachea
// media hora, asi que pedirlo mas a menudo desde aqui solo gastaria bateria y datos.
const AVISOS_RECHECK_MS = 10 * 60 * 1000;

// Definido en types.ts para que pueda usarlo la logica pura; se reexporta para no tocar los imports
// de media app, que lo piden aqui desde siempre.
export { CURRENT_LOCATION_ID } from '../types';

export interface PrevisionGuardada {
  forecast: Forecast;
  updatedAt: number | undefined;
}

/** Por que la estacion ELEGIDA a mano no esta dando dato en este lugar. */
export interface AvisoEstacion {
  motivo: MotivoSinDato;
  nombre: string;
  observedAt?: string;
}

interface PlacesContextValue {
  places: Place[];
  currentLocationPlace: Place | undefined;
  /** El lugar en que se abre la app y del que son el aviso de temperatura y los oficiales. */
  predeterminadoId: string;
  /** El lugar predeterminado si es uno guardado; `undefined` si es «Mi ubicación». */
  predeterminadoFijo: Place | undefined;
  elegirPredeterminado: (id: string) => Promise<void>;
  /** Si ya se ha leído lo guardado. Antes de eso, `predeterminadoId` todavía no es el bueno. */
  cargado: boolean;
  /** Si está concedida la ubicación con la app abierta; `undefined` hasta saberlo. */
  permisoUbicacion: boolean | undefined;
  activeId: string;
  activePlace: Place | undefined;
  forecast: Forecast | undefined;
  /** Momento (epoch ms) en que se obtuvieron los datos que se están mostrando. */
  forecastUpdatedAt: number | undefined;
  loadingForecast: boolean;
  loadingLocation: boolean;
  message: string;
  /** Temperatura actual de cada lugar (por id), con la hora en que se obtuvo. */
  currentByPlace: Record<string, TempGuardada>;
  /**
   * Previsión ya cargada de cada lugar, para que las páginas de "Hoy" puedan pintarse mientras
   * se desliza sin pedir nada. Se llena con lo que se va visitando; NO dispara consultas extra.
   */
  forecastByPlace: Record<string, PrevisionGuardada>;
  /**
   * Observacion MEDIDA de cada lugar (por id), cuando hay una estacion que lo represente. Que falte
   * un lugar es normal: fuera de España no hay red, y dentro puede no haber estacion lo bastante
   * cerca o a la misma cota. No se guarda en disco a proposito: una medicion vieja no vale, y sin
   * red es preferible enseñar solo la prevision a resucitar la de anteayer.
   */
  observacionByPlace: Record<string, CurrentObservation>;
  /**
   * Avisos OFICIALES de AEMET de cada lugar (por id). Que falte un lugar significa "todavia no se
   * ha preguntado"; que este con la lista vacia significa "se pregunto y no hay ninguno". Tampoco
   * se guardan en disco: un aviso caducado en pantalla seria peor que no enseñar nada.
   */
  avisosByPlace: Record<string, AvisosLugar>;
  /** Estacion de AEMET elegida a mano para cada lugar. Sin entrada = la elige la app. */
  estacionPorLugar: Record<string, EstacionElegida>;
  /**
   * Por que la estacion elegida no da dato hoy, por lugar. Cuando hay esto NO hay medicion: la
   * tarjeta lo cuenta en su sitio, porque enseñar el dato de otra estacion bajo este nombre seria
   * mentir sobre quien midio.
   */
  sinDatoPorLugar: Record<string, AvisoEstacion>;
  /** Fija la estacion de un lugar, o vuelve a la automatica con `undefined`. */
  elegirEstacion: (place: Place, estacion: EstacionElegida | undefined) => Promise<void>;
  /** Refresca en una sola llamada la temperatura actual de todos los lugares. Con throttle. */
  refreshCurrentTemps: (force?: boolean) => Promise<void>;
  setActiveId: (id: string) => void;
  refreshCurrentLocation: () => Promise<void>;
  /** Comprueba en silencio si el usuario ha cambiado de ubicación (no pide permiso). */
  detectCurrentLocation: () => Promise<void>;
  reloadForecast: (silent?: boolean) => void;
  /**
   * Carga la previsión de un lugar CUALQUIERA (por ejemplo uno recién buscado y sin guardar) y la
   * deja en forecastByPlace, sin tocar el lugar activo ni la pantalla Hoy.
   */
  cargarPrevision: (place: Place) => Promise<void>;
  addPlace: (place: Place, opciones?: { activar?: boolean }) => Promise<void>;
  /**
   * Da por buenos para un lugar nuevo los datos que ya se tienen de OTRO id con las MISMAS
   * coordenadas, en vez de volver a pedirlos.
   */
  heredarDatos: (origenId: string, destino: Place) => Promise<void>;
  removePlace: (id: string) => Promise<void>;
}

const PlacesContext = createContext<PlacesContextValue | undefined>(undefined);

export function PlacesProvider({ children }: { children: ReactNode }) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [currentLocationPlace, setCurrentLocationPlace] = useState<Place | undefined>(undefined);
  const [activeId, setActiveId] = useState<string>(CURRENT_LOCATION_ID);
  const [predeterminadoId, setPredeterminadoId] = useState<string>(CURRENT_LOCATION_ID);
  const [cargado, setCargado] = useState(false);
  const [permisoUbicacion, setPermisoUbicacion] = useState<boolean | undefined>(undefined);
  const [forecast, setForecast] = useState<Forecast | undefined>(undefined);
  const [forecastUpdatedAt, setForecastUpdatedAt] = useState<number | undefined>(undefined);
  const [forecastReloadTick, setForecastReloadTick] = useState(0);
  const [loadingForecast, setLoadingForecast] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [message, setMessage] = useState('');
  const [currentByPlace, setCurrentByPlace] = useState<Record<string, TempGuardada>>({});
  const [forecastByPlace, setForecastByPlace] = useState<Record<string, PrevisionGuardada>>({});
  const [observacionByPlace, setObservacionByPlace] = useState<Record<string, CurrentObservation>>(
    {},
  );
  const [avisosByPlace, setAvisosByPlace] = useState<Record<string, AvisosLugar>>({});
  const [estacionPorLugar, setEstacionPorLugar] = useState<Record<string, EstacionElegida>>({});
  // Por que la estacion elegida no contesta hoy. Ocupa el sitio de la medicion en la tarjeta: o una
  // cosa o la otra, nunca las dos.
  const [sinDatoPorLugar, setSinDatoPorLugar] = useState<Record<string, AvisoEstacion>>({});
  // La eleccion tambien en una ref: `cargarObservacion` la lee desde callbacks que no se rehacen.
  const estacionPorLugarRef = useRef<Record<string, EstacionElegida>>({});
  // Cuando y PARA QUE PUNTO se pidio por ultima vez. El punto forma parte de la marca a proposito:
  // el id de la ubicacion actual no cambia nunca pero sus coordenadas si, y con la hora sola el
  // throttle se comia la consulta del sitio nuevo (ver utils/refrescoPorLugar).
  const ultimaObservacionRef = useRef<Record<string, ConsultaHecha>>({});
  const ultimosAvisosRef = useRef<Record<string, ConsultaHecha>>({});
  const forceReloadRef = useRef(false);
  // Una recarga "silenciosa" (al abrir la app, volver de segundo plano o entrar en
  // la pestaña Hoy) refresca los datos sin indicador ni anuncios de VoiceOver, salvo
  // que aún no haya nada en pantalla (primera carga), donde sí se muestra el indicador.
  const silentReloadRef = useRef(false);
  const forecastRef = useRef<Forecast | undefined>(undefined);
  const currentLocationRef = useRef<Place | undefined>(undefined);
  const activeIdRef = useRef<string>(activeId);
  const placesRef = useRef<Place[]>(places);
  const currentByPlaceRef = useRef<Record<string, TempGuardada>>(currentByPlace);
  const lastLocationCheckRef = useRef(0);
  const lastTempsFetchRef = useRef(0);
  // Espejos en refs para consultarlos desde los listeners de segundo plano sin cerrar sobre
  // valores viejos. Se escriben en render a proposito: moverlo a un efecto retrasaria la
  // actualizacion y un listener que dispara entre el render y el efecto leeria el valor anterior.
  /* eslint-disable react-hooks/refs */
  forecastRef.current = forecast;
  currentLocationRef.current = currentLocationPlace;
  activeIdRef.current = activeId;
  placesRef.current = places;
  currentByPlaceRef.current = currentByPlace;
  /* eslint-enable react-hooks/refs */

  const guardarPredeterminado = useCallback(async (id: string) => {
    setPredeterminadoId(id);
    await AsyncStorage.setItem(STORAGE_PREDETERMINADO, id);
  }, []);

  // Todo lo que se sabe de «Mi ubicación», no solo el sitio: quedaba la temperatura guardada, y Mis
  // lugares decía «Mi ubicación, 11 grados» a quien acababa de negar el permiso (Pixel, 2026-12-28).
  const olvidarUbicacion = useCallback(async () => {
    const sinUbicacion = <T,>(previo: Record<string, T>): Record<string, T> => {
      const copia = { ...previo };
      delete copia[CURRENT_LOCATION_ID];
      return copia;
    };
    currentLocationRef.current = undefined;
    setCurrentLocationPlace(undefined);
    currentByPlaceRef.current = sinUbicacion(currentByPlaceRef.current);
    setCurrentByPlace(currentByPlaceRef.current);
    setForecastByPlace(sinUbicacion);
    setObservacionByPlace(sinUbicacion);
    setAvisosByPlace(sinUbicacion);
    await AsyncStorage.setItem(STORAGE_CURRENT_TEMPS, JSON.stringify(currentByPlaceRef.current));
    await Promise.all(
      [
        STORAGE_CURRENT_LOCATION,
        `${STORAGE_FORECAST_PREFIX}${CURRENT_LOCATION_ID}`,
        `${STORAGE_FORECAST_TS_PREFIX}${CURRENT_LOCATION_ID}`,
      ].map((clave) => AsyncStorage.removeItem(clave)),
    );
  }, []);

  // Comprueba en segundo plano la ubicación actual: refresca su NOMBRE (barrio incluido) siempre, y
  // recarga la PREVISIÓN solo si te has movido de zona (más de 1,5 km). No pide permiso nunca: si aún
  // no está concedido, no hace nada (para eso está el botón "Actualizar mi ubicación", que sí lo
  // solicita). Solo actúa cuando se está viendo "mi ubicación", para no pisar un lugar elegido a mano;
  // `aunqueNoSeVea` es para cuando se acaba de elegir como predeterminada desde otro lugar.
  const detectCurrentLocation = useCallback(async (aunqueNoSeVea = false) => {
    const seVe = activeIdRef.current === CURRENT_LOCATION_ID;
    if (!seVe && !aunqueNoSeVea) {
      return;
    }
    if (Date.now() - lastLocationCheckRef.current < LOCATION_RECHECK_MS) {
      return;
    }

    try {
      const permissions = await Location.getForegroundPermissionsAsync();
      if (permissions.status !== 'granted') {
        return;
      }
      lastLocationCheckRef.current = Date.now();

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords = { lat: position.coords.latitude, lon: position.coords.longitude };
      const previous = currentLocationRef.current;
      const moved = !previous || distanciaMetros(previous, coords) >= LOCATION_CHANGED_METERS;

      // El nombre (barrio) se re-geocodifica SIEMPRE, no solo al moverse de ciudad: un barrio es más
      // pequeño que el umbral de 1,5 km, y el nombre guardado puede ser viejo (p. ej. justo tras
      // actualizar la app, cuando aún no se ha vuelto a geocodificar). El TIEMPO, en cambio, solo se
      // recarga si de verdad te has movido de zona; dentro de la ciudad la previsión es la misma.
      const geocoded = await Location.reverseGeocodeAsync({
        latitude: coords.lat,
        longitude: coords.lon,
      });
      const name = nombreUbicacion(geocoded[0]) ?? previous?.name ?? 'Mi ubicación';
      const admin1 = geocoded[0]?.region ?? previous?.admin1;
      const nameChanged = previous?.name !== name || previous?.admin1 !== admin1;
      if (!moved && !nameChanged) {
        return;
      }

      const place: Place = {
        id: CURRENT_LOCATION_ID,
        name,
        admin1,
        // Para poner delante los resultados de búsqueda de tu propio país. Se guarda el código ISO
        // porque es lo único comparable con lo que devuelve Open-Meteo; el nombre va como respaldo
        // por si iOS no diera el código.
        country: geocoded[0]?.country ?? previous?.country,
        countryCode: geocoded[0]?.isoCountryCode ?? previous?.countryCode,
        // Si no te has movido se conservan las coordenadas anteriores: así unos metros de deriva del
        // GPS no invalidan la caché del tiempo.
        lat: moved ? coords.lat : (previous?.lat ?? coords.lat),
        lon: moved ? coords.lon : (previous?.lon ?? coords.lon),
      };

      setCurrentLocationPlace(place);
      currentLocationRef.current = place;
      await AsyncStorage.setItem(STORAGE_CURRENT_LOCATION, JSON.stringify(place));

      if (!seVe) {
        // Lo que está en pantalla es otro lugar: no hay nada que recargar ni que anunciar. La
        // previsión guardada de «Mi ubicación» sí deja de valer si es de otro sitio.
        silentReloadRef.current = true;
        if (moved) {
          await AsyncStorage.removeItem(`${STORAGE_FORECAST_TS_PREFIX}${CURRENT_LOCATION_ID}`);
        }
      } else if (moved) {
        // Obligatorio forzar: la previsión guardada bajo la clave "current" es la de la zona
        // anterior, así que sin esto se mostrarían datos del sitio equivocado.
        forceReloadRef.current = true;
        setForecastReloadTick((v) => v + 1);
        // Solo se avisa cuando de verdad cambias de sitio; un refresco de nombre es silencioso.
        if (previous && previous.name !== name) {
          setMessage(`Ahora estás en ${name}${admin1 ? `, ${admin1}` : ''}`);
        }
      } else {
        // Mismo sitio, solo cambió el nombre (p. ej. el barrio): la previsión es la misma. El cambio
        // de estado dispara el efecto de carga; que use la caché y no reanuncie nada.
        silentReloadRef.current = true;
      }
    } catch {
      // Si el GPS falla se mantiene la última ubicación conocida, sin molestar al usuario.
    }
  }, []);

  // Refresca la temperatura actual de todos los lugares (ubicación actual + guardados) en una sola
  // llamada. Silenciosa: si falla, se conservan los últimos valores conocidos (que quedarán marcados
  // como viejos por su hora). El throttle evita repetir la llamada al cambiar de pestaña.
  const refreshCurrentTemps = useCallback(async (force = false) => {
    if (!force && Date.now() - lastTempsFetchRef.current < TEMPS_RECHECK_MS) {
      return;
    }

    const candidatos = [currentLocationRef.current, ...placesRef.current].filter((p): p is Place =>
      Boolean(p),
    );
    // La ubicación actual y un lugar guardado podrían compartir id; se consulta cada uno una vez.
    const vistos = new Set<string>();
    const consulta = candidatos.filter((p) =>
      vistos.has(p.id) ? false : (vistos.add(p.id), true),
    );
    if (consulta.length === 0) {
      return;
    }

    lastTempsFetchRef.current = Date.now();
    try {
      const res = await getCurrentByPlaces(
        consulta.map((p) => ({ id: p.id, lat: p.lat, lon: p.lon })),
      );
      const ahora = Date.now();
      const next: Record<string, TempGuardada> = { ...currentByPlaceRef.current };
      for (const p of consulta) {
        if (p.id === CURRENT_LOCATION_ID && !currentLocationRef.current) {
          continue; // Se negó el permiso mientras se consultaba: no se vuelve a guardar.
        }
        const temperature = res[p.id]?.temperature;
        // Si un lugar no devuelve temperatura se conserva la anterior; no se pisa con un hueco.
        if (temperature !== undefined) {
          next[p.id] = { temperature, fetchedAt: ahora };
        }
      }
      setCurrentByPlace(next);
      currentByPlaceRef.current = next;
      await AsyncStorage.setItem(STORAGE_CURRENT_TEMPS, JSON.stringify(next));
    } catch {
      // Sin red: se mantienen los últimos valores. Se permite reintentar antes del throttle.
      lastTempsFetchRef.current = 0;
    }
  }, []);

  // Pide la observación MEDIDA de un lugar. Va aparte de la previsión y falla aparte: si no hay
  // estación, si el servidor está caído o si no hay red, la pantalla se queda con la previsión y
  // no se enseña ningún error. La medición es un extra; la previsión es el contenido.
  const olvidarObservacion = useCallback((id: string) => {
    setObservacionByPlace((previo) => {
      if (previo[id] === undefined) {
        return previo; // nada que quitar: se evita un render de más
      }
      const siguiente = { ...previo };
      delete siguiente[id];
      return siguiente;
    });
  }, []);

  const cargarObservacion = useCallback(
    async (id: string, lat: number, lon: number, elevacion?: number) => {
      const veredicto = veredictoRefresco(
        ultimaObservacionRef.current[id],
        { lat, lon },
        Date.now(),
        OBSERVACION_RECHECK_MS,
      );
      if (veredicto === 'esperar') {
        return;
      }
      if (veredicto === 'olvidar-y-consultar') {
        // El lugar se ha movido bajo el mismo id: lo que hay en pantalla es la medición del sitio
        // anterior. Se quita YA, sin esperar a que llegue la nueva, porque mientras tanto estaría
        // diciendo que en tu calle mide lo que mide una estación a 350 km.
        olvidarObservacion(id);
      }
      ultimaObservacionRef.current[id] = { cuando: Date.now(), lat, lon };

      // La elección solo manda si sigues donde la hiciste. Se comprueba con el punto que se está
      // consultando, no con el id: "Mi ubicación" te sigue bajo el mismo identificador, y es justo
      // ahí donde una estación clavada podría acabar midiendo a 350 km de ti.
      const guardada = estacionPorLugarRef.current[id];
      const elegida = eleccionAplicable(guardada, { lat, lon }) ? guardada : undefined;
      const { observacion, sinDato } = await getObservacion(lat, lon, elevacion, elegida?.id);

      // El nombre lo pone el servidor salvo cuando la estación ya no está en la red de AEMET; para
      // ese caso vale el que se guardó al elegirla, que es justo para lo que se guarda.
      setSinDatoPorLugar((previo) => {
        if (!sinDato) {
          if (previo[id] === undefined) {
            return previo;
          }
          const copia = { ...previo };
          delete copia[id];
          return copia;
        }
        return {
          ...previo,
          [id]: {
            motivo: sinDato.motivo,
            nombre: sinDato.nombre ?? elegida?.nombre ?? 'tu estación',
            observedAt: sinDato.observedAt,
          },
        };
      });

      if (!observacion) {
        // Que la estación elegida calle es una RESPUESTA, no un fallo: no se reintenta antes de
        // tiempo. Lo demás (red caída, servidor mudo) sí puede ser pasajero.
        if (!sinDato) {
          ultimaObservacionRef.current[id] = { cuando: 0, lat, lon };
        }
        // Y se retira la anterior, si la había: sin dato nuevo, dejar el viejo en pantalla sería
        // enseñar la medición de otro momento.
        olvidarObservacion(id);
        return;
      }
      setObservacionByPlace((previo) => ({ ...previo, [id]: observacion }));
    },
    [olvidarObservacion],
  );

  // Pide los avisos OFICIALES de un lugar. Como la observacion, va y falla aparte de la prevision.
  //
  // `undefined` significa que no se ha podido preguntar, y entonces se deja lo que hubiera y se
  // permite reintentar antes del throttle: quitar un aviso naranja de la pantalla porque se cayo la
  // red seria decirle a alguien que ya no hay peligro. Una lista VACIA, en cambio, si se guarda:
  // ahi AEMET ha contestado que no hay nada, y el aviso de ayer tiene que desaparecer.
  const cargarAvisos = useCallback(async (id: string, lat: number, lon: number) => {
    const veredicto = veredictoRefresco(
      ultimosAvisosRef.current[id],
      { lat, lon },
      Date.now(),
      AVISOS_RECHECK_MS,
    );
    if (veredicto === 'esperar') {
      return;
    }
    if (veredicto === 'olvidar-y-consultar') {
      // Aquí sí se borra al cambiar de sitio, aunque justo debajo se conserve ante un fallo de red:
      // son casos opuestos. Un aviso naranja de la provincia que acabas de dejar no es información
      // vieja, es información de otro.
      setAvisosByPlace((previo) => {
        if (previo[id] === undefined) {
          return previo;
        }
        const siguiente = { ...previo };
        delete siguiente[id];
        return siguiente;
      });
    }
    ultimosAvisosRef.current[id] = { cuando: Date.now(), lat, lon };

    const avisos = await getAvisos(lat, lon);
    if (!avisos) {
      ultimosAvisosRef.current[id] = { cuando: 0, lat, lon };
      return;
    }
    setAvisosByPlace((previo) => ({ ...previo, [id]: avisos }));
  }, []);

  useEffect(() => {
    const loadStored = async () => {
      const [storedPlaces, storedLocation, storedTemps, storedEstaciones, predeterminado, permiso] =
        await Promise.all([
          AsyncStorage.getItem(STORAGE_PLACES),
          AsyncStorage.getItem(STORAGE_CURRENT_LOCATION),
          AsyncStorage.getItem(STORAGE_CURRENT_TEMPS),
          AsyncStorage.getItem(STORAGE_ESTACIONES),
          AsyncStorage.getItem(STORAGE_PREDETERMINADO),
          Location.getForegroundPermissionsAsync().catch(() => undefined),
        ]);
      let guardados: Place[] = [];

      if (storedEstaciones) {
        try {
          const parsed = JSON.parse(storedEstaciones) as Record<string, EstacionElegida>;
          if (parsed && typeof parsed === 'object') {
            estacionPorLugarRef.current = parsed;
            setEstacionPorLugar(parsed);
          }
        } catch {
          // ignora cache corrupta
        }
      }

      if (storedPlaces) {
        try {
          const parsed = JSON.parse(storedPlaces) as Place[];
          if (Array.isArray(parsed)) {
            guardados = parsed;
            setPlaces(parsed);
            placesRef.current = parsed;
          }
        } catch {
          // ignora cache corrupta
        }
      }

      if (storedLocation) {
        try {
          const parsed = JSON.parse(storedLocation) as Place;
          if (parsed?.lat !== undefined && parsed?.lon !== undefined) {
            setCurrentLocationPlace(parsed);
            // También en la ref, para que la detección posterior compare con el valor
            // real y no vuelva a geocodificar si el usuario sigue en el mismo sitio.
            currentLocationRef.current = parsed;
          }
        } catch {
          // ignora cache corrupta
        }
      }

      if (storedTemps) {
        try {
          const parsed = JSON.parse(storedTemps) as Record<string, TempGuardada>;
          if (parsed && typeof parsed === 'object') {
            if (!currentLocationRef.current) {
              // Una temperatura de «Mi ubicación» sin saber dónde es sería la de otro sitio.
              delete parsed[CURRENT_LOCATION_ID];
            }
            setCurrentByPlace(parsed);
            currentByPlaceRef.current = parsed;
          }
        } catch {
          // ignora cache corrupta
        }
      }

      // Con el permiso sin contestar aún no se sabe si habrá ubicación: se decide tras preguntar.
      const concedido = permiso?.status === 'granted';
      const sinContestar = permiso?.status === 'undetermined';
      const hayUbicacion =
        concedido || sinContestar || !permiso || currentLocationRef.current !== undefined;
      const elegido = resolverPredeterminado(predeterminado ?? undefined, guardados, hayUbicacion);
      // Todo de una vez y sin esperas en medio: si el lugar activo se pusiera más tarde, pisaría el
      // que haya abierto un toque en el widget.
      setPermisoUbicacion(permiso && !sinContestar ? concedido : undefined);
      setPredeterminadoId(elegido);
      setActiveId(elegido);
      activeIdRef.current = elegido;
      setCargado(true);
      if (elegido !== CURRENT_LOCATION_ID && elegido !== predeterminado) {
        // Se guarda porque los lugares nuevos se añaden por delante: sin esto, «el primero de la
        // lista» sería otro cada vez.
        await AsyncStorage.setItem(STORAGE_PREDETERMINADO, elegido);
      }
      return elegido;
    };

    // Permiso de ubicación en la PRIMERA apertura. Solo se pide si el sistema aún no ha preguntado
    // en esta instalación y el predeterminado es «Mi ubicación»: con un lugar fijo no hace falta, y
    // en iOS «Permitir una vez» vuelve a 'undetermined' en cada apertura.
    const pedirPermisoLaPrimeraVez = async (elegido: string) => {
      if (elegido !== CURRENT_LOCATION_ID) {
        return;
      }
      try {
        let actual = await Location.getForegroundPermissionsAsync();
        const instalacion =
          Platform.OS === 'android'
            ? String((await Application.getInstallationTimeAsync()).getTime())
            : undefined;
        const preguntar = debePedirUbicacion({
          concedido: actual.status === 'granted',
          sinContestar: actual.status === 'undetermined',
          sePuedePedir: actual.canAskAgain,
          instalacion,
          preguntadoEn: (await AsyncStorage.getItem(STORAGE_PERMISO_PREGUNTADO)) ?? undefined,
        });
        if (preguntar) {
          actual = await Location.requestForegroundPermissionsAsync();
          if (instalacion) {
            await AsyncStorage.setItem(STORAGE_PERMISO_PREGUNTADO, instalacion);
          }
          if (actual.status !== 'granted' && currentLocationRef.current) {
            // Acaba de decir que no: la ubicación guardada es de antes, y seguir enseñándola sería
            // no hacerle caso.
            await olvidarUbicacion();
          }
        }
        const concedido = actual.status === 'granted';
        setPermisoUbicacion(concedido);
        if (concedido || currentLocationRef.current) {
          return;
        }
        // Ha dicho que no: se pasa a lo que tenga guardado, o se le explica qué va a recibir.
        const destino = resolverPredeterminado(undefined, placesRef.current, false);
        if (destino === CURRENT_LOCATION_ID) {
          setMessage(TEXTO_SIN_UBICACION);
          return;
        }
        await guardarPredeterminado(destino);
        if (activeIdRef.current === CURRENT_LOCATION_ID) {
          setActiveId(destino);
        }
      } catch {
        // Si la consulta del permiso falla, se sigue igual: detectCurrentLocation ya no hace nada
        // sin permiso concedido.
      }
    };

    // Al abrir la app se comprueba la ubicación por si el usuario ha viajado.
    void loadStored()
      .then(pedirPermisoLaPrimeraVez)
      .then(() => detectCurrentLocation());
  }, [detectCurrentLocation, guardarPredeterminado, olvidarUbicacion]);

  useEffect(() => {
    if (!message.trim()) {
      return;
    }
    // `anunciar` encola el anuncio tras el que esté sonando —p. ej. la activación del botón al
    // seleccionar un lugar en el ajustable—. Con announceForAccessibility a secas, el anuncio
    // competía con esa activación y VoiceOver lo descartaba a veces ("no siempre lo dice").
    anunciar(message);
  }, [message]);

  // Mantiene al día la temperatura de todos los lugares. Se fuerza cuando aparece uno sin dato
  // (lugar recién añadido, o la ubicación actual al terminar de detectarse en el arranque); si no,
  // el throttle decide. Las pantallas también lo piden al recibir el foco.
  useEffect(() => {
    const ids = [currentLocationPlace, ...places]
      .filter((p): p is Place => Boolean(p))
      .map((p) => p.id);
    const faltaAlguno = ids.some((id) => currentByPlaceRef.current[id] === undefined);
    void refreshCurrentTemps(faltaAlguno);
  }, [places, currentLocationPlace, refreshCurrentTemps]);

  useEffect(() => {
    const place =
      activeId === CURRENT_LOCATION_ID
        ? currentLocationPlace
        : places.find((p) => p.id === activeId);

    if (!place) {
      // Limpia la prevision cuando no hay lugar activo; sync de estado, no cascada.
      /* eslint-disable react-hooks/set-state-in-effect */
      setForecast(undefined);
      setForecastUpdatedAt(undefined);
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }

    // Muestra la previsión y la guarda además en el mapa por lugar, del que se pintan las páginas
    // de "Hoy" al deslizar. El mapa solo recoge lo ya cargado: no provoca ninguna consulta extra.
    const aplicarPrevision = (data: Forecast, updatedAt: number | undefined) => {
      setForecast(data);
      setForecastUpdatedAt(updatedAt);
      setForecastByPlace((previo) => ({ ...previo, [activeId]: { forecast: data, updatedAt } }));
      // La medición se pide también cuando la previsión sale de la caché: la previsión aguanta 30
      // min, pero la observación tiene su propio ritmo. `elevation` viaja dentro de la previsión
      // (incluida la guardada), y sirve para descartar estaciones a otra cota.
      void cargarObservacion(activeId, place.lat, place.lon, data.elevation);
      void cargarAvisos(activeId, place.lat, place.lon);
    };

    const loadForecast = async (force: boolean, silent: boolean) => {
      if (!force) {
        const [cachedRaw, tsRaw] = await Promise.all([
          AsyncStorage.getItem(`${STORAGE_FORECAST_PREFIX}${activeId}`),
          AsyncStorage.getItem(`${STORAGE_FORECAST_TS_PREFIX}${activeId}`),
        ]);
        const age = tsRaw ? Date.now() - Number(tsRaw) : Infinity;
        if (cachedRaw && age < FORECAST_TTL_MS) {
          try {
            const parsed = JSON.parse(cachedRaw) as Forecast;
            if (parsed?.days?.length > 0) {
              aplicarPrevision(parsed, tsRaw ? Number(tsRaw) : undefined);
              if (!silent) {
                setMessage(`Previsión de ${place.name}`);
              }
              return;
            }
          } catch {
            // datos guardados corruptos, sigue con la petición remota
          }
        }
      }

      if (!silent) {
        setLoadingForecast(true);
        setMessage(`Cargando previsión para ${place.name}...`);
      }
      try {
        const data = await getForecast(place.lat, place.lon);
        const now = Date.now();
        aplicarPrevision(data, now);
        await Promise.all([
          AsyncStorage.setItem(`${STORAGE_FORECAST_PREFIX}${activeId}`, JSON.stringify(data)),
          AsyncStorage.setItem(`${STORAGE_FORECAST_TS_PREFIX}${activeId}`, String(now)),
        ]);
        if (!silent) {
          setMessage(`Previsión actualizada para ${place.name}`);
        }
      } catch (error) {
        // En una recarga silenciosa en segundo plano mantenemos los datos actuales
        // sin molestar con un error.
        if (silent) {
          return;
        }
        const rawError = String((error as Error).message ?? error);
        const [cached, cachedTs] = await Promise.all([
          AsyncStorage.getItem(`${STORAGE_FORECAST_PREFIX}${activeId}`),
          AsyncStorage.getItem(`${STORAGE_FORECAST_TS_PREFIX}${activeId}`),
        ]);
        if (cached) {
          try {
            const parsed = JSON.parse(cached) as Forecast;
            if (parsed?.days?.length > 0) {
              aplicarPrevision(parsed, cachedTs ? Number(cachedTs) : undefined);
              setMessage('Sin conexión. Mostrando los últimos datos disponibles.');
              return;
            }
          } catch {
            // sigue con el error normal
          }
        }
        setForecast(undefined);
        setForecastUpdatedAt(undefined);
        setMessage(`Error de previsión: ${rawError}`);
      } finally {
        if (!silent) {
          setLoadingForecast(false);
        }
      }
    };

    const force = forceReloadRef.current;
    forceReloadRef.current = false;
    const silentRequested = silentReloadRef.current;
    silentReloadRef.current = false;
    // Silencioso solo si ya hay datos que mantener en pantalla; en la primera carga
    // sí mostramos indicador aunque la recarga venga de un evento automático.
    const silent = silentRequested && forecastRef.current !== undefined;
    void loadForecast(force, silent);
  }, [activeId, currentLocationPlace, places, forecastReloadTick, cargarObservacion, cargarAvisos]);

  const refreshCurrentLocation = async () => {
    setLoadingLocation(true);
    try {
      const permissions = await Location.requestForegroundPermissionsAsync();
      setPermisoUbicacion(permissions.status === 'granted');
      if (permissions.status !== 'granted') {
        const { titulo, texto } = errorActualizarSinPermiso(currentLocationRef.current?.name);
        Alert.alert(titulo, texto, [{ text: 'Aceptar' }]);
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const geocoded = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      const name = nombreUbicacion(geocoded[0]) ?? 'Mi ubicación';
      const admin1 = geocoded[0]?.region ?? undefined;

      const place: Place = {
        id: CURRENT_LOCATION_ID,
        name,
        admin1,
        country: geocoded[0]?.country ?? undefined,
        countryCode: geocoded[0]?.isoCountryCode ?? undefined,
        lat: position.coords.latitude,
        lon: position.coords.longitude,
      };

      setCurrentLocationPlace(place);
      await AsyncStorage.setItem(STORAGE_CURRENT_LOCATION, JSON.stringify(place));
      setActiveId(CURRENT_LOCATION_ID);
      // Acaba de comprobarse el GPS a mano: la comprobación automática puede esperar.
      lastLocationCheckRef.current = Date.now();
      forceReloadRef.current = true;
      setForecastReloadTick((v) => v + 1);
      setMessage(`Ubicación actualizada: ${name}${admin1 ? `, ${admin1}` : ''}`);
    } catch (error) {
      setMessage(`Error con ubicación: ${String((error as Error).message ?? error)}`);
    } finally {
      setLoadingLocation(false);
    }
  };

  const reloadForecast = useCallback((silent = false) => {
    forceReloadRef.current = true;
    silentReloadRef.current = silent;
    setForecastReloadTick((v) => v + 1);
  }, []);

  // Previsión de un lugar cualquiera (p. ej. uno buscado y aún sin guardar), SIN convertirlo en el
  // lugar activo. Antes, consultar un lugar buscado lo metía como activo en "Hoy" y, al no estar en
  // la lista, no había forma de volver: se quedaba uno encerrado en esa previsión.
  const cargarPrevision = useCallback(
    async (place: Place) => {
      const [cachedRaw, tsRaw] = await Promise.all([
        AsyncStorage.getItem(`${STORAGE_FORECAST_PREFIX}${place.id}`),
        AsyncStorage.getItem(`${STORAGE_FORECAST_TS_PREFIX}${place.id}`),
      ]);
      const edad = tsRaw ? Date.now() - Number(tsRaw) : Infinity;
      if (cachedRaw && edad < FORECAST_TTL_MS) {
        try {
          const guardada = JSON.parse(cachedRaw) as Forecast;
          if (guardada?.days?.length > 0) {
            setForecastByPlace((previo) => ({
              ...previo,
              [place.id]: { forecast: guardada, updatedAt: tsRaw ? Number(tsRaw) : undefined },
            }));
            void cargarObservacion(place.id, place.lat, place.lon, guardada.elevation);
            void cargarAvisos(place.id, place.lat, place.lon);
            return;
          }
        } catch {
          // cache corrupta: se pide de nuevo
        }
      }

      const data = await getForecast(place.lat, place.lon);
      const ahora = Date.now();
      setForecastByPlace((previo) => ({
        ...previo,
        [place.id]: { forecast: data, updatedAt: ahora },
      }));
      void cargarObservacion(place.id, place.lat, place.lon, data.elevation);
      void cargarAvisos(place.id, place.lat, place.lon);
      // Se guarda en disco igual que la del lugar activo: si luego se guarda el lugar, ya está lista.
      await Promise.all([
        AsyncStorage.setItem(`${STORAGE_FORECAST_PREFIX}${place.id}`, JSON.stringify(data)),
        AsyncStorage.setItem(`${STORAGE_FORECAST_TS_PREFIX}${place.id}`, String(ahora)),
      ]);
    },
    [cargarObservacion, cargarAvisos],
  );

  // Al volver la app a primer plano se comprueba si el usuario se ha movido de ciudad
  // y, en cualquier caso, se refresca la previsión.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        // El permiso se cambia fuera de la app, en los ajustes del teléfono.
        void Location.getForegroundPermissionsAsync()
          .then((p) => {
            // Sin contestar no es un no: es el propio diálogo de la primera vez.
            if (p.status !== 'undetermined') {
              setPermisoUbicacion(p.status === 'granted');
            }
          })
          .catch(() => undefined);
        void detectCurrentLocation();
        reloadForecast(true);
      }
    });
    return () => sub.remove();
  }, [detectCurrentLocation, reloadForecast]);

  /**
   * Fija la estacion de AEMET de un lugar, o vuelve a la automatica con `undefined`.
   *
   * Lo importante de aqui es lo que pasa DESPUES de guardar: hay que invalidar el acelerador de la
   * observacion, o el dato de la estacion nueva no llegaria hasta diez minutos despues y pareceria
   * que el cambio no ha hecho nada.
   */
  const elegirEstacion = useCallback(
    async (place: Place, estacion: EstacionElegida | undefined) => {
      const siguiente = { ...estacionPorLugarRef.current };
      if (estacion) {
        // Se guarda DÓNDE estabas al elegirla: es lo que permite que en "Mi ubicación" la elección
        // se quede dormida cuando te alejas, en vez de seguirte con la estación de tu pueblo.
        siguiente[place.id] = { ...estacion, lat: place.lat, lon: place.lon };
      } else {
        delete siguiente[place.id];
      }
      estacionPorLugarRef.current = siguiente;
      setEstacionPorLugar(siguiente);
      await AsyncStorage.setItem(STORAGE_ESTACIONES, JSON.stringify(siguiente));

      // Lo que hay en pantalla es de la estacion anterior: se quita YA, sin esperar a la respuesta.
      olvidarObservacion(place.id);
      ultimaObservacionRef.current[place.id] = { cuando: 0, lat: place.lat, lon: place.lon };
      // La altitud del terreno viaja dentro de la prevision ya cargada de ese lugar. Si todavia no
      // esta, se consulta sin ella: solo sirve para descartar estaciones a otra cota, y aqui la
      // estacion la ha elegido el usuario.
      const elevacion = forecastByPlace[place.id]?.forecast.elevation;
      await cargarObservacion(place.id, place.lat, place.lon, elevacion);
      setMessage(
        estacion ? `Estación ${estacion.nombre} elegida.` : 'Vuelves a la estación automática.',
      );
    },
    [cargarObservacion, olvidarObservacion, forecastByPlace],
  );

  /**
   * Estrena un lugar con los datos que ya hay de otro id del MISMO punto.
   *
   * Es el caso de «Guardar este sitio»: el lugar que se guarda ES el punto de «Mi ubicación», cuya
   * previsión y medición están cargadas hace un momento. Sin esto, al pasar a su página había que
   * esperar a una consulta de red para ver algo —con VoiceOver, un «Cargando» y a probar otra vez—,
   * y encima se le pedía a Open-Meteo dos veces lo mismo.
   *
   * Si no hubiera nada que heredar se pide como siempre.
   */
  const heredarDatos = useCallback(
    async (origenId: string, destino: Place) => {
      const guardada = forecastByPlace[origenId];
      if (!guardada) {
        await cargarPrevision(destino);
        return;
      }
      setForecastByPlace((previo) => ({ ...previo, [destino.id]: guardada }));
      // La medición es del mismo punto y del mismo momento, así que la tarjeta queda entera desde
      // el primer instante. Los avisos oficiales no se copian: los pide el lugar al activarse, y
      // un aviso es algo que más vale volver a preguntar que arrastrar.
      const medicion = observacionByPlace[origenId];
      if (medicion) {
        setObservacionByPlace((previo) => ({ ...previo, [destino.id]: medicion }));
      }
      await Promise.all([
        AsyncStorage.setItem(
          `${STORAGE_FORECAST_PREFIX}${destino.id}`,
          JSON.stringify(guardada.forecast),
        ),
        AsyncStorage.setItem(
          `${STORAGE_FORECAST_TS_PREFIX}${destino.id}`,
          String(guardada.updatedAt ?? Date.now()),
        ),
      ]);
    },
    [forecastByPlace, observacionByPlace, cargarPrevision],
  );

  // `activar` existe porque hay dos formas de añadir un lugar y no quieren lo mismo. Guardándolo
  // desde la búsqueda, lo que quieres es verlo, así que pasa a ser el lugar de "Hoy". Guardando el
  // sitio donde estás, no: lo estás marcando para cuando te vayas, y cambiar el lugar activo te
  // sacaría de "Mi ubicación" sin haberlo pedido, para enseñarte el mismo tiempo del mismo punto.
  //
  // Aquí y en `removePlace` se guarda primero y luego se cambia todo de una vez. Con una espera entre
  // cambiar el lugar activo y el mensaje, «Cargando previsión» pisaba el anuncio de lo que se acababa
  // de hacer, y no se oía (visto en el simulador el 2026-12-28).
  const addPlace = async (place: Place, { activar = true }: { activar?: boolean } = {}) => {
    const next = [place, ...places.filter((p) => p.id !== place.id)];
    // El primer lugar de quien no da la ubicación pasa a ser el predeterminado.
    const nuevo = resolverPredeterminado(
      predeterminadoId,
      next,
      permisoUbicacion !== false || currentLocationPlace !== undefined,
    );
    const cambia = nuevo !== predeterminadoId;
    await guardarLista(next, cambia ? nuevo : undefined);
    setPlaces(next);
    setPredeterminadoId(nuevo);
    if (activar) {
      setActiveId(place.id);
    }
    setMessage(
      `${place.name} añadido a tus lugares.${cambia ? ' Es tu lugar predeterminado.' : ''}`,
    );
  };

  const removePlace = async (id: string) => {
    const removed = places.find((p) => p.id === id);
    const next = places.filter((p) => p.id !== id);
    const nuevo = predeterminadoAlQuitar(id, predeterminadoId, places, permisoUbicacion === true);
    const cambia = nuevo !== predeterminadoId;
    await guardarLista(next, cambia ? nuevo : undefined);
    setPlaces(next);
    setPredeterminadoId(nuevo);
    if (activeId === id) {
      setActiveId(nuevo);
    }
    if (removed) {
      // Sin lugares ni ubicación no queda predeterminado que nombrar.
      const nombrar = cambia && (next.length > 0 || permisoUbicacion === true);
      setMessage(
        `${removed.name} eliminado de tus lugares.${nombrar ? ` ${anuncioPredeterminado(nombreDe(nuevo))}.` : ''}`,
      );
    }
  };

  const guardarLista = async (lista: Place[], predeterminado: string | undefined) => {
    await AsyncStorage.setItem(STORAGE_PLACES, JSON.stringify(lista));
    if (predeterminado !== undefined) {
      await AsyncStorage.setItem(STORAGE_PREDETERMINADO, predeterminado);
    }
  };

  const nombreDe = (id: string) => places.find((p) => p.id === id)?.name ?? 'Mi ubicación';

  // No cambia lo que se está viendo en Hoy: vale para la próxima vez que se abra la app.
  const elegirPredeterminado = async (id: string) => {
    if (id === predeterminadoId) {
      return;
    }
    if (id === CURRENT_LOCATION_ID) {
      // Elegirla es pedirla, así que aquí sí se pregunta. Sin permiso se queda el que había.
      const permiso = await Location.requestForegroundPermissionsAsync().catch(() => undefined);
      const concedido = permiso?.status === 'granted';
      setPermisoUbicacion(concedido);
      if (!concedido) {
        const { titulo, texto } = errorSinPermiso(nombreDe(predeterminadoId));
        Alert.alert(titulo, texto, [{ text: 'Aceptar' }]);
        return;
      }
    }
    await guardarPredeterminado(id);
    setMessage(anuncioPredeterminado(nombreDe(id)));
    if (id === CURRENT_LOCATION_ID) {
      void detectCurrentLocation(true);
    }
  };

  const activePlace =
    activeId === CURRENT_LOCATION_ID ? currentLocationPlace : places.find((p) => p.id === activeId);

  const value: PlacesContextValue = {
    places,
    currentLocationPlace,
    predeterminadoId,
    predeterminadoFijo: places.find((p) => p.id === predeterminadoId),
    elegirPredeterminado,
    cargado,
    permisoUbicacion,
    activeId,
    activePlace,
    forecast,
    forecastUpdatedAt,
    loadingForecast,
    loadingLocation,
    message,
    currentByPlace,
    forecastByPlace,
    observacionByPlace,
    estacionPorLugar,
    sinDatoPorLugar,
    elegirEstacion,
    avisosByPlace,
    refreshCurrentTemps,
    setActiveId,
    refreshCurrentLocation,
    detectCurrentLocation,
    reloadForecast,
    cargarPrevision,
    addPlace,
    heredarDatos,
    removePlace,
  };

  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

export function usePlaces(): PlacesContextValue {
  const context = useContext(PlacesContext);
  if (!context) {
    throw new Error('usePlaces debe usarse dentro de PlacesProvider');
  }
  return context;
}
