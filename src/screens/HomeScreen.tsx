import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAlEntrarEnPestana } from '../navegacion/PestanasContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ControlPaginas from '../components/ControlPaginas';
import BusquedaModal, { useBusqueda } from '../components/BusquedaModal';
import AvisosModal from '../components/AvisosModal';
import DayDetailModal from '../components/DayDetailModal';
import EstacionModal from '../components/EstacionModal';
import { crearEstilos, PaginaLugar } from '../components/PrevisionLugar';
import { CURRENT_LOCATION_ID, PrevisionGuardada, usePlaces } from '../state/PlacesContext';
import { useAccionesDeDesarrollo } from '../desarrollo/automatizacion';
import { useColores } from '../theme/ThemeContext';
import { TOPE_TITULO } from '../theme/letraGrande';
import { DayForecast, Place } from '../types';
import { TEXTO_SIN_UBICACION } from '../utils/lugarPredeterminado';
import { claveDeLugares, paginaAlParar, paginaQueTocaMostrar } from '../utils/paginasLugar';

/*
 * La cabecera es FIJA: no se desliza con las paginas. Sin tope, con los tamanos de accesibilidad
 * al maximo (x3,571) un nombre largo como «Carabanchel, Madrid» ocupa las cuatro lineas y la
 * pantalla entera, y del tiempo no se ve nada. Medido con el puente el 2026-10-06. Cuanto, en
 * TOPE_TITULO (theme/letraGrande.ts), compartido con los demas titulos grandes.
 */

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const colores = useColores();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const { width: anchoPantalla } = useWindowDimensions();
  const {
    places,
    currentLocationPlace,
    permisoUbicacion,
    activeId,
    activePlace,
    loadingForecast,
    loadingLocation,
    message,
    currentByPlace,
    forecastByPlace,
    observacionByPlace,
    sinDatoPorLugar,
    avisosByPlace,
    detectCurrentLocation,
    refreshCurrentLocation,
    refreshCurrentTemps,
    reloadForecast,
    setActiveId,
  } = usePlaces();
  const [detail, setDetail] = useState<{ day: DayForecast; showSummary: boolean } | undefined>(
    undefined,
  );
  // El lugar cuyos avisos se estan mirando. Se guarda el lugar, no un booleano, porque el carrusel
  // puede tener varias paginas y hay que saber de cual salio el toque.
  const [avisosDe, setAvisosDe] = useState<Place | undefined>(undefined);
  // Igual que los avisos: se guarda el lugar, no un booleano, porque el carrusel tiene varias
  // paginas y hay que saber de cual salio el toque.
  const [estacionDe, setEstacionDe] = useState<Place | undefined>(undefined);
  const busqueda = useBusqueda();
  const scrollRef = useRef<ScrollView>(null);

  // Páginas del carrusel: la ubicación actual primero, luego los guardados.
  const seleccionables = [currentLocationPlace, ...places].filter((p): p is NonNullable<typeof p> =>
    Boolean(p),
  );
  const indiceActivo = seleccionables.findIndex((p) => p.id === activeId);
  // Con un solo destino no hay nada que pasar; y si se está viendo un lugar buscado sin guardar
  // (no está en la lista), tampoco: esa vista es de un único lugar.
  const hayPaginas = seleccionables.length >= 2 && indiceActivo >= 0;

  // Página mostrada. Se lleva aparte de activeId porque el scroll físico va por delante del estado.
  const [indicePagina, setIndicePagina] = useState(Math.max(indiceActivo, 0));

  // La página se pone al día cuando cambia el lugar activo (GPS, Mis lugares, Buscar) Y TAMBIÉN
  // cuando cambia la lista de lugares, aunque el activo siga siendo el mismo: al añadir uno sin
  // activarlo, la lista crece por delante y todos los índices se corren. El porqué y el caso que
  // lo destapó, en utils/paginasLugar.
  //
  // Ajuste de estado durante el render (patrón recomendado de React) en vez de un efecto: no
  // provoca renders en cascada. Del scroll se encarga el efecto de abajo, no el render.
  const clavePaginas = claveDeLugares(seleccionables);
  const [activeIdPrevio, setActiveIdPrevio] = useState(activeId);
  const [clavePrevia, setClavePrevia] = useState(clavePaginas);
  if (activeId !== activeIdPrevio || clavePaginas !== clavePrevia) {
    setActiveIdPrevio(activeId);
    setClavePrevia(clavePaginas);
    const pagina = paginaQueTocaMostrar({
      activeIdPrevio,
      activeId,
      clavePrevia,
      clave: clavePaginas,
      indicePagina,
      indiceActivo,
    });
    if (pagina !== undefined) {
      setIndicePagina(pagina);
    }
  }

  // Página en la que ya está el scroll de verdad. Evita reordenar el carrusel cuando el cambio
  // vino del propio dedo del usuario (ahí el scroll ya está donde toca y animarlo daría un tirón).
  const paginaDesplazada = useRef(Math.max(indiceActivo, 0));

  // Mover el scroll es un efecto sobre una vista nativa: no puede hacerse durante el render.
  useEffect(() => {
    if (paginaDesplazada.current === indicePagina) {
      return;
    }
    paginaDesplazada.current = indicePagina;
    scrollRef.current?.scrollTo({ x: indicePagina * anchoPantalla, animated: true });
  }, [indicePagina, anchoPantalla]);

  // Momento actual para calcular la antigüedad de las temperaturas. Se fija al recibir el foco (no
  // Date.now en render, que sería impuro); mientras tanto 0 hace que se traten como frescas.
  const [ahora, setAhora] = useState(0);

  // Cambio de página desde el control de puntos (flick vertical o gesto de tres dedos). Se mueve
  // el scroll Y se cambia el lugar activo: en este diseño la página ES la selección.
  const irAPagina = (indice: number) => {
    if (indice === indicePagina) {
      return;
    }
    setIndicePagina(indice);
    const destino = seleccionables[indice];
    if (destino && destino.id !== activeId) {
      setActiveId(destino.id);
    }
  };

  // Deslizamiento con el dedo: el scroll ya se ha movido, solo hay que igualar el estado. Se marca
  // la página como ya desplazada para que el efecto no vuelva a animarla hasta donde ya está.
  const igualarPaginaDesplazada = (indice: number) => {
    if (indice === indicePagina || indice < 0 || indice >= seleccionables.length) {
      return;
    }
    paginaDesplazada.current = indice;
    setIndicePagina(indice);
    const destino = seleccionables[indice];
    if (destino && destino.id !== activeId) {
      setActiveId(destino.id);
    }
  };
  const alTerminarDeslizamiento = (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
    igualarPaginaDesplazada(Math.round(evento.nativeEvent.contentOffset.x / anchoPantalla));
  };

  // Solo Android: si el carrusel se para entre dos páginas, se lleva a la más cercana. Pasa con el
  // arrastre de dos dedos de TalkBack, que a veces termina como cancelado y React Native no encaja
  // la página (ver paginaAlParar). Se espera a que deje de moverse para no pelear con el encaje
  // normal, que también emite desplazamientos mientras dura.
  const temporizadorParada = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(temporizadorParada.current), []);
  const alDesplazar = (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = evento.nativeEvent.contentOffset.x;
    clearTimeout(temporizadorParada.current);
    temporizadorParada.current = setTimeout(() => {
      const { indice, encajada } = paginaAlParar(
        x,
        anchoPantalla,
        seleccionables.length,
        paginaDesplazada.current,
      );
      if (!encajada) {
        scrollRef.current?.scrollTo({ x: indice * anchoPantalla, animated: true });
      }
      igualarPaginaDesplazada(indice);
    }, 300);
  };

  // Al entrar en la pestaña Hoy se comprueba si el usuario se ha movido de ciudad y se
  // refresca la previsión. Silencioso si ya hay datos. También se refrescan las temperaturas
  // que muestra el control de páginas.
  useAlEntrarEnPestana(
    'hoy',
    useCallback(() => {
      setAhora(Date.now());
      void detectCurrentLocation();
      reloadForecast(true);
      void refreshCurrentTemps();
    }, [detectCurrentLocation, reloadForecast, refreshCurrentTemps]),
  );

  const actualizar = (place: Place) => {
    if (place.id === CURRENT_LOCATION_ID) {
      void refreshCurrentLocation();
    } else {
      reloadForecast();
    }
  };

  // SIEMPRE del mapa por lugar, nunca del `forecast` vivo. Tomarlo del vivo cuando el lugar era el
  // activo parecía razonable, pero era un fallo: al cambiar de página, `activeId` pasa al lugar
  // nuevo de inmediato mientras `forecast` sigue teniendo los datos del ANTERIOR hasta que termina
  // la carga, así que la página nueva se pintaba con la previsión del lugar viejo. El mapa se
  // escribe a la vez que `forecast` (aplicarPrevision), así que no se pierde nada.
  const previsionDe = (place: Place): PrevisionGuardada | undefined => forecastByPlace[place.id];

  const abrirDia = (day: DayForecast, showSummary: boolean) => setDetail({ day, showSummary });
  const cargando = loadingForecast || loadingLocation;
  // Título: el lugar de la página que se está viendo.
  const lugarVisible = hayPaginas ? seleccionables[indicePagina] : activePlace;

  // Para las tandas de capturas del puente: las ventanas que se abren desde «Hoy», del lugar que
  // está delante. Mañana y no hoy en `abrirDia`, para ver la ficha con el resumen del día.
  useAccionesDeDesarrollo({
    abrirDia: () => {
      const dia = lugarVisible && previsionDe(lugarVisible)?.forecast?.days[1];
      if (dia) abrirDia(dia, true);
    },
    abrirHoraAHora: () => {
      const dia = lugarVisible && previsionDe(lugarVisible)?.forecast?.days[0];
      if (dia) abrirDia(dia, false);
    },
    abrirEstacion: () => setEstacionDe(lugarVisible),
    abrirAvisosDelLugar: () => setAvisosDe(lugarVisible),
    cerrarVentana: () => {
      setDetail(undefined);
      setEstacionDe(undefined);
      setAvisosDe(undefined);
    },
  });

  return (
    <View style={styles.screen}>
      {/* Cabecera fija (no se desliza con las páginas): título y, justo detrás, el control de
          páginas, que es el orden que se pidió para VoiceOver. */}
      <View style={[styles.cabecera, { paddingTop: insets.top + 12 }]}>
        {lugarVisible ? (
          <Text
            style={styles.cityTitle}
            accessibilityRole="header"
            maxFontSizeMultiplier={TOPE_TITULO}>
            {lugarVisible.name}
          </Text>
        ) : (
          <>
            <Text style={styles.note}>
              {permisoUbicacion === false
                ? TEXTO_SIN_UBICACION
                : 'Actualiza tu ubicación o busca un lugar para empezar.'}
            </Text>
            {permisoUbicacion === false && (
              <Pressable
                style={styles.buttonPrimary}
                onPress={busqueda.abrir}
                accessibilityRole="button"
                accessibilityLabel="Añadir lugar"
                accessibilityHint="Abre la búsqueda para encontrar una ciudad o pueblo">
                <Text style={styles.buttonText}>Añadir lugar</Text>
              </Pressable>
            )}
          </>
        )}

        {hayPaginas && (
          <ControlPaginas
            lugares={seleccionables}
            indice={indicePagina}
            currentByPlace={currentByPlace}
            ahora={ahora}
            onCambiar={irAPagina}
          />
        )}
      </View>

      {hayPaginas ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={alTerminarDeslizamiento}
          onScroll={Platform.OS === 'android' ? alDesplazar : undefined}
          // Es un UIScrollView de verdad: de ahí que el gesto de tres dedos de VoiceOver pase de
          // página cuando el foco está dentro de una.
          contentOffset={{ x: indicePagina * anchoPantalla, y: 0 }}>
          {seleccionables.map((place, indice) => (
            <View
              key={place.id}
              style={{ width: anchoPantalla }}
              // SOLO la página visible está en el árbol de accesibilidad. Es lo que hace la app
              // Tiempo de iOS con su UIPageViewController, que mantiene únicamente la página
              // actual en la jerarquía. Sin esto, las N páginas siguen siendo elementos de
              // VoiceOver aunque estén fuera de pantalla, y un flick a la derecha desde el control
              // de páginas se iba al contenido de la PRIMERA página en vez de al de la que se ve.
              accessibilityElementsHidden={indice !== indicePagina}
              importantForAccessibility={indice === indicePagina ? 'auto' : 'no-hide-descendants'}>
              <PaginaLugar
                place={place}
                prevision={previsionDe(place)}
                observacion={observacionByPlace[place.id]}
                sinDatoEstacion={sinDatoPorLugar[place.id]}
                onElegirEstacion={() => setEstacionDe(place)}
                avisos={avisosByPlace[place.id]}
                esActiva={place.id === activeId}
                cargando={cargando}
                message={message}
                styles={styles}
                colorCarga={colores.acentoSuave}
                onActualizar={() => actualizar(place)}
                onAbrirDia={abrirDia}
                onAbrirAvisos={() => setAvisosDe(place)}
              />
            </View>
          ))}
        </ScrollView>
      ) : (
        activePlace && (
          <PaginaLugar
            place={activePlace}
            prevision={previsionDe(activePlace)}
            observacion={observacionByPlace[activePlace.id]}
            sinDatoEstacion={sinDatoPorLugar[activePlace.id]}
            onElegirEstacion={() => setEstacionDe(activePlace)}
            avisos={avisosByPlace[activePlace.id]}
            esActiva
            cargando={cargando}
            message={message}
            styles={styles}
            colorCarga={colores.acentoSuave}
            onActualizar={() => actualizar(activePlace)}
            onAbrirDia={abrirDia}
            onAbrirAvisos={() => setAvisosDe(activePlace)}
          />
        )
      )}

      <BusquedaModal busqueda={busqueda} />

      <AvisosModal
        visible={avisosDe !== undefined}
        avisos={avisosDe ? (avisosByPlace[avisosDe.id]?.avisos ?? []) : []}
        lugar={avisosDe?.name ?? ''}
        onClose={() => setAvisosDe(undefined)}
      />

      {estacionDe && (
        <EstacionModal
          visible
          place={estacionDe}
          elevacion={forecastByPlace[estacionDe.id]?.forecast.elevation}
          onClose={() => setEstacionDe(undefined)}
        />
      )}

      <DayDetailModal
        visible={detail !== undefined}
        day={detail?.day}
        place={activePlace}
        showSummary={detail?.showSummary ?? true}
        onClose={() => setDetail(undefined)}
      />
    </View>
  );
}
