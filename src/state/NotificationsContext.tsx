import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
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
import {
  AvisoLluviaAlert,
  AvisosOficialesAlert,
  NotificationSettings,
  Place,
  SummaryAlert,
  ThresholdAlert,
} from '../types';
import {
  completarAjustes,
  DEFAULT_NOTIFICATION_SETTINGS,
  isValidSettings,
} from '../utils/ajustesAvisos';
import { EstacionElegida } from '../utils/estaciones';
import {
  canAskForNotificationPermission,
  cancelAllNotifications,
  explainNotificationsBeforeAsking,
  hasNotificationPermission,
  prepararCanalAndroid,
  requestNotificationPermission,
} from '../utils/notifications';
import {
  refrescarPushToken,
  ResumenServidor,
  SincronizacionAvisos,
  sincronizarAvisos,
  sendTestNotification,
} from '../utils/push';
import {
  detenerSeguimientoUbicacion,
  iniciarSeguimientoUbicacion,
  leerUbicacionActual,
  pedirPermisoUbicacionSiempre,
} from '../utils/ubicacionFondo';
import { textosDePlataforma } from '../utils/textosPlataforma';
import { avisoLluviaParaServidor } from '../utils/avisoLluvia';
import { ubicacionParaEnviar, UbicacionConNombre } from '../utils/ubicacionAvisos';
import { vibrarConfirmacion, vibrarError } from '../utils/haptica';
import { CURRENT_LOCATION_ID, usePlaces } from './PlacesContext';

// La estacion elegida para "Mi ubicacion", tal y como la entiende el servidor. Viaja con el punto
// donde se eligio: sin el, el servidor no puede dormirla cuando el telefono se va lejos, y quien
// fijara la estacion de su pueblo recibiria en Valencia un aviso medido a 350 km.
function estacionDeLaUbicacion(
  elegida: EstacionElegida | undefined,
): { idema: string; lat?: number; lon?: number } | null {
  return elegida ? { idema: elegida.id, lat: elegida.lat, lon: elegida.lon } : null;
}

// Construye el estado completo de avisos para el servidor a partir de los ajustes. Los resumenes de
// "mi ubicacion" van con seguirUbicacion=true (el servidor usa la ubicacion viva del telefono); los
// de una ciudad fija llevan su lat/lon. Un resumen sin lugar resoluble (ubicacion aun desconocida)
// se omite; se registrara cuando se sepa la ubicacion.
function construirPayload(
  next: NotificationSettings,
  resolvePlace: (id: string) => Place | undefined,
  ubicacionActual: UbicacionConNombre | null,
  estacionPorLugar: Record<string, EstacionElegida>,
): SincronizacionAvisos {
  const zonaHoraria = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const resumenes: ResumenServidor[] = [];
  for (const s of next.summaries) {
    if (!s.enabled) {
      continue;
    }
    const place = resolvePlace(s.placeId);
    if (!place) {
      continue;
    }
    resumenes.push({
      id: s.id,
      hora: s.hour,
      minuto: s.minute,
      campos: s.fields,
      seguirUbicacion: s.placeId === CURRENT_LOCATION_ID,
      lat: place.lat,
      lon: place.lon,
      nombre: place.name,
      // Solo en los de lugar fijo: los que te siguen usan la del dispositivo, que viaja abajo con
      // el punto donde se eligio para que el servidor pueda dormirla si te alejas.
      estacion:
        s.placeId === CURRENT_LOCATION_ID ? null : (estacionPorLugar[s.placeId]?.id ?? null),
    });
  }
  return {
    zonaHoraria,
    ubicacion: ubicacionActual,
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
    avisoLluvia: avisoLluviaParaServidor(next.avisoLluvia),
    estacion: estacionDeLaUbicacion(estacionPorLugar[CURRENT_LOCATION_ID]),
  };
}

const STORAGE_NOTIFICATIONS = 'tiempo.notifications.v2';

// Que los avisos también se vean si la app está abierta.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

interface NotificationsContextValue {
  settings: NotificationSettings;
  saveSummary: (summary: SummaryAlert) => Promise<void>;
  deleteSummary: (id: string) => Promise<void>;
  saveThreshold: (threshold: ThresholdAlert) => Promise<void>;
  saveAvisosOficiales: (avisos: AvisosOficialesAlert) => Promise<void>;
  /**
   * `'soloSiFalla'` para los cambios de distancia, intensidad y horas: VoiceOver ya dice
   * el valor nuevo, y un «Avisos guardados» encima pisaría el siguiente deslizamiento.
   */
  saveAvisoLluvia: (aviso: AvisoLluviaAlert, modoAnuncio?: true | 'soloSiFalla') => Promise<void>;
  testNotification: () => Promise<void>;
  // Ultima confirmacion para mostrar tambien en pantalla (no solo VoiceOver). El `id` cambia en
  // cada aviso para que la pantalla lo detecte aunque el texto se repita.
  notice?: { id: number; text: string };
  /**
   * Sube cada vez que TERMINA una sincronizacion con el servidor. Sirve para que lo que dependa de
   * lo que hace la sincronizacion —si el seguimiento de ubicacion quedo encendido— se entere cuando
   * ya ha pasado, y no antes. Sincronizar tarda segundos: lee el GPS y llama al servidor.
   */
  sincronizaciones: number;
}

const NotificationsContext = createContext<NotificationsContextValue | undefined>(undefined);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { places, currentLocationPlace, estacionPorLugar } = usePlaces();
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState<{ id: number; text: string } | undefined>(undefined);
  const noticeSeq = useRef(0);
  const [sincronizaciones, setSincronizaciones] = useState(0);

  // Confirma una accion del usuario por TRES canales a la vez: VoiceOver (announceForAccessibility),
  // un aviso visible en pantalla y una vibracion. La vibracion es el canal mas fiable: el anuncio de
  // VoiceOver se pierde a veces al competir con el gesto, y no todos ven el banner.
  const notify = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    // `anunciar` encola (queue: true) para que no lo pise el sonido de activar el botón, y deja
    // rastro para el puente. Ver src/accesibilidad/anuncios.ts.
    anunciar(text);
    if (kind === 'error') {
      vibrarError();
    } else {
      vibrarConfirmacion();
    }
    noticeSeq.current += 1;
    setNotice({ id: noticeSeq.current, text });
  }, []);

  // Espejos en refs para que los listeners (segundo plano) usen siempre lo último. Se escriben en
  // render a proposito (ver PlacesContext): moverlo a un efecto retrasaria la actualizacion.
  //
  // La eleccion de estacion va en el mismo saco: se lee por ref dentro de `sincronizarServidor`
  // porque, si entrara en sus dependencias, esa funcion se reharia en cada cambio y arrastraria a
  // los efectos que la usan.
  const placesRef = useRef(places);
  const currentLocationRef = useRef(currentLocationPlace);
  const settingsRef = useRef(settings);
  const estacionPorLugarRef = useRef(estacionPorLugar);
  /* eslint-disable react-hooks/refs */
  placesRef.current = places;
  currentLocationRef.current = currentLocationPlace;
  settingsRef.current = settings;
  estacionPorLugarRef.current = estacionPorLugar;
  /* eslint-enable react-hooks/refs */

  useEffect(() => {
    const load = async () => {
      // Migracion: en versiones anteriores los resumenes eran notificaciones locales programadas.
      // Ahora los envia el servidor, asi que se limpian las que quedaran pendientes en iOS.
      await cancelAllNotifications();
      // Antes de que pueda llegar nada: sin el canal, Android mete los avisos en «Miscellaneous».
      await prepararCanalAndroid().catch(() => undefined);
      const stored = await AsyncStorage.getItem(STORAGE_NOTIFICATIONS);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (isValidSettings(parsed)) {
            // completarAjustes rellena lo que se anadio despues (los avisos oficiales): quien ya
            // tenia la app guardo sus ajustes sin ese campo.
            setSettings(completarAjustes(parsed));
          }
        } catch {
          // ajustes corruptos: se quedan los valores por defecto
        }
      }
      setLoaded(true);
    };
    void load();
  }, []);

  const resolvePlace = useCallback((id: string): Place | undefined => {
    if (id === CURRENT_LOCATION_ID) {
      return currentLocationRef.current;
    }
    return placesRef.current.find((p) => p.id === id);
  }, []);

  // Sube al servidor el estado completo de avisos (umbral + resumenes) con la ubicacion actual, y
  // arranca o para las geovallas segun haya o no algun aviso activo. Todos los avisos los envia el
  // servidor por push; ya no se programan localmente. `announce` es true solo cuando lo dispara una
  // accion del usuario (guardar), para confirmarlo por voz.
  const sincronizarServidor = useCallback(
    async (next: NotificationSettings, announce: boolean | 'soloSiFalla' = false) => {
      // Los avisos oficiales CUENTAN para esto: el servidor necesita saber donde estas para saber
      // que zona te toca, asi que si estan encendidos hay que seguir la ubicacion igual.
      const anyEnabled =
        next.summaries.some((s) => s.enabled) ||
        next.threshold.enabled ||
        next.avisosOficiales.enabled ||
        next.avisoLluvia.enabled;
      // La ubicacion se lee AHORA, no se coge la cacheada de la pantalla Hoy. Esa se congela
      // mientras estas viendo un lugar guardado (PlacesContext no re-detecta si el lugar activo no
      // es "mi ubicacion"), y al subirla se pisaba en el servidor la ubicacion buena que habia
      // dejado la geovalla: de ahi que el aviso de temperatura acabase nombrando la ciudad
      // anterior. La misma lectura se reaprovecha para la geovalla, para no encender el GPS dos
      // veces. Solo se lee si hay algun aviso: sin avisos no hay nada que ubicar.
      const fresca = anyEnabled ? await leerUbicacionActual() : undefined;
      const cacheada = currentLocationRef.current;
      const payload = construirPayload(
        next,
        resolvePlace,
        ubicacionParaEnviar(
          fresca,
          cacheada && { lat: cacheada.lat, lon: cacheada.lon, nombre: cacheada.name },
        ),
        estacionPorLugarRef.current,
      );
      const ok = await sincronizarAvisos(payload);

      // Seguir la ubicacion mientras haya algun aviso; si no, dejar de seguirla.
      //
      // Va DESPUES de sincronizar, y no antes aunque sea instantaneo: el servidor no crea la fila
      // del dispositivo desde /ubicacion, solo desde /sincronizar. Arrancando antes, un reporte del
      // modulo en un movil recien instalado no tendria fila donde caer y se perderia.
      if (anyEnabled) {
        await iniciarSeguimientoUbicacion();
      } else {
        await detenerSeguimientoUbicacion();
      }

      // Se avisa de que esto ya ha terminado. Sin esto, la linea que dice si se esta siguiendo la
      // ubicacion se calculaba en cuanto se activaba un aviso —inmediato— mientras el arranque del
      // seguimiento venia detras del GPS y de la llamada al servidor: leia "apagado" y se quedaba
      // asi hasta que la app iba al fondo y volvia. En un movil recien instalado eso hacia parecer
      // que el seguimiento no funcionaba.
      setSincronizaciones((n) => n + 1);

      if (announce === 'soloSiFalla') {
        if (!ok) {
          notify('No se han podido guardar los avisos.', 'error');
        }
      } else if (announce) {
        if (!anyEnabled) {
          notify('No tienes ningún aviso activo.');
        } else {
          notify(
            ok ? 'Avisos guardados.' : 'No se han podido guardar los avisos.',
            ok ? 'ok' : 'error',
          );
        }
      }
    },
    [resolvePlace, notify],
  );

  // Resincroniza al cargar y cuando cambian los lugares o la ubicación: el servidor necesita la
  // ubicación al día y los lugares resueltos de cada resumen.
  useEffect(() => {
    if (!loaded) {
      return;
    }
    void sincronizarServidor(settingsRef.current);
  }, [loaded, places, currentLocationPlace, sincronizarServidor]);

  // Y también al cambiar de estación. Sin esto, el servidor seguiría midiendo donde decía la
  // elección anterior hasta la próxima vez que la app fuera al fondo y volviera, y el aviso de la
  // mañana podría nombrar una estación distinta de la que enseña la pantalla.
  //
  // La huella va ordenada para que el efecto no se dispare porque un objeto se haya vuelto a crear
  // con las mismas elecciones dentro.
  const huellaEstaciones = Object.entries(estacionPorLugar)
    .map(([lugar, estacion]) => `${lugar}:${estacion.id}`)
    .sort()
    .join('|');
  useEffect(() => {
    if (!loaded) {
      return;
    }
    void sincronizarServidor(settingsRef.current);
  }, [loaded, huellaEstaciones, sincronizarServidor]);

  // Al volver a primer plano se reenvía la ubicación actual al servidor.
  //
  // Y es aquí, y solo aquí, donde se le vuelve a preguntar el token de push a Expo: es una llamada
  // de red, y en primer plano no cuesta nada. El token guardado solo deja de valer al reinstalar o
  // restaurar el teléfono, así que basta con comprobarlo cuando el usuario tiene la app delante.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && loaded) {
        void refrescarPushToken().then(() => sincronizarServidor(settingsRef.current));
      }
    });
    return () => sub.remove();
  }, [loaded, sincronizarServidor]);

  // Al activar un aviso se necesitan DOS permisos: notificaciones (para el push) y ubicación
  // "Siempre" (para que los avisos sigan al usuario con la app cerrada). La explicación previa
  // cubre ambos. Sin notificaciones no se puede activar; sin ubicación "Siempre" se activa igual,
  // pero los avisos usarán la última ubicación conocida (se avisa de ello).
  const ensurePermissionForActivation = useCallback(
    async (willBeEnabled: boolean): Promise<boolean> => {
      if (!willBeEnabled) {
        return true;
      }
      if (!(await hasNotificationPermission())) {
        if (!(await canAskForNotificationPermission())) {
          Alert.alert(
            'Notificaciones bloqueadas',
            textosDePlataforma(Platform.OS).notificacionesBloqueadas,
          );
          return false;
        }
        if (!(await explainNotificationsBeforeAsking())) {
          return false;
        }
        if (!(await requestNotificationPermission())) {
          notify('Sin permiso de notificaciones no se pueden enviar avisos.', 'error');
          return false;
        }
      }
      // Ubicación en segundo plano: si se rechaza, no se bloquea (degrada a última conocida).
      if (!(await pedirPermisoUbicacionSiempre())) {
        notify(textosDePlataforma(Platform.OS).avisoSinPermisoFondo, 'error');
      }
      return true;
    },
    [notify],
  );

  const persist = useCallback(
    async (next: NotificationSettings, modoAnuncio: true | 'soloSiFalla' = true) => {
      setSettings(next);
      settingsRef.current = next;
      await AsyncStorage.setItem(STORAGE_NOTIFICATIONS, JSON.stringify(next));
      await sincronizarServidor(next, modoAnuncio);
    },
    [sincronizarServidor],
  );

  const saveSummary = useCallback(
    async (summary: SummaryAlert) => {
      // Si no se concede el permiso, se guarda desactivado para no aparentar que funciona.
      const enabled = summary.enabled && (await ensurePermissionForActivation(summary.enabled));
      const saved = { ...summary, enabled };
      const current = settingsRef.current;
      const exists = current.summaries.some((s) => s.id === saved.id);
      const summaries = exists
        ? current.summaries.map((s) => (s.id === saved.id ? saved : s))
        : [...current.summaries, saved];
      await persist({ ...current, summaries });
    },
    [ensurePermissionForActivation, persist],
  );

  const deleteSummary = useCallback(
    async (id: string) => {
      const current = settingsRef.current;
      await persist({ ...current, summaries: current.summaries.filter((s) => s.id !== id) });
      notify('Aviso eliminado.');
    },
    [persist, notify],
  );

  const saveThreshold = useCallback(
    async (threshold: ThresholdAlert) => {
      const enabled = threshold.enabled && (await ensurePermissionForActivation(threshold.enabled));
      const current = settingsRef.current;
      await persist({ ...current, threshold: { ...threshold, enabled } });
    },
    [ensurePermissionForActivation, persist],
  );

  const saveAvisosOficiales = useCallback(
    async (avisos: AvisosOficialesAlert) => {
      const enabled = avisos.enabled && (await ensurePermissionForActivation(avisos.enabled));
      const current = settingsRef.current;
      await persist({ ...current, avisosOficiales: { ...avisos, enabled } });
    },
    [ensurePermissionForActivation, persist],
  );

  const saveAvisoLluvia = useCallback(
    async (aviso: AvisoLluviaAlert, modoAnuncio: true | 'soloSiFalla' = true) => {
      const enabled = aviso.enabled && (await ensurePermissionForActivation(aviso.enabled));
      const current = settingsRef.current;
      await persist({ ...current, avisoLluvia: { ...aviso, enabled } }, modoAnuncio);
    },
    [ensurePermissionForActivation, persist],
  );

  // Si falta el permiso, se pide antes de probar: sin él la prueba fallaba sin haber preguntado nada,
  // porque el permiso solo se pedía al activar un aviso (lo notó Jose en Android el 2026-11-22).
  const testNotification = useCallback(async () => {
    if (!(await hasNotificationPermission()) && (await canAskForNotificationPermission())) {
      await requestNotificationPermission();
    }
    const ok = await sendTestNotification();
    if (ok) {
      vibrarConfirmacion();
    } else {
      vibrarError();
    }
    Alert.alert(
      'Notificación de prueba',
      ok
        ? 'Enviada. Debería llegarte en unos segundos.'
        : 'No se ha podido enviar. Comprueba que has dado permiso de notificaciones.',
    );
  }, []);

  const value: NotificationsContextValue = {
    settings,
    saveAvisosOficiales,
    saveAvisoLluvia,
    saveSummary,
    deleteSummary,
    saveThreshold,
    testNotification,
    notice,
    sincronizaciones,
  };

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications debe usarse dentro de NotificationsProvider');
  }
  return context;
}
