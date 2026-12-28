import { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useAlEntrarEnPestana, usePestanas } from '../navegacion/PestanasContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CURRENT_LOCATION_ID, usePlaces } from '../state/PlacesContext';
import { Paleta } from '../theme/colores';
import { useColores } from '../theme/ThemeContext';
import LugarPredeterminadoModal from '../components/LugarPredeterminadoModal';
import TapaBarraDeEstado from '../components/TapaBarraDeEstado';
import VistaPreviaLugar from '../components/VistaPreviaLugar';
import { Place } from '../types';
import { lugarDesdeUbicacion, yaGuardado } from '../utils/guardarUbicacion';
import { aPlace, buscarMunicipios } from '../utils/municipios';
import { vibrarConfirmacion } from '../utils/haptica';
import { TempGuardada, textoTempActual } from '../utils/tempActual';
import { MarcaElegida } from '../components/MarcaElegida';
import { useAccionesDeDesarrollo } from '../desarrollo/automatizacion';
import SearchScreen from './SearchScreen';
import { useDesplazableDePuente } from '../desarrollo/desplazables';
import { TOPE_TITULO } from '../theme/letraGrande';

export default function PlacesScreen() {
  const refDesplazable = useDesplazableDePuente('lugares');
  const insets = useSafeAreaInsets();
  const colores = useColores();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const { irA } = usePestanas();
  const {
    places,
    currentLocationPlace,
    predeterminadoFijo,
    refreshCurrentLocation,
    activeId,
    currentByPlace,
    setActiveId,
    addPlace,
    heredarDatos,
    removePlace,
    refreshCurrentTemps,
  } = usePlaces();

  // Momento actual para la antigüedad de las temperaturas. Se fija al recibir el foco (no Date.now
  // en render, que sería impuro); con 0 hasta entonces se tratan como frescas.
  const [ahora, setAhora] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const [eligiendoPredeterminado, setEligiendoPredeterminado] = useState(false);
  // Lugar buscado que se esta consultando sin guardarlo (vista con salida propia).
  const [previsualizando, setPrevisualizando] = useState<Place | undefined>(undefined);

  // Al abrir "Mis lugares" se refresca la temperatura de todos los lugares (una sola llamada).
  useAlEntrarEnPestana(
    'lugares',
    useCallback(() => {
      setAhora(Date.now());
      void refreshCurrentTemps();
    }, [refreshCurrentTemps]),
  );

  // Nombre + temperatura (con su antigüedad si no es fresca) para lo que lee VoiceOver y lo visible.
  const etiquetaLugar = (name: string, entry: TempGuardada | undefined) => {
    const temp = textoTempActual(entry, ahora);
    return {
      hablado: temp ? `${name}, ${temp.hablado}` : name,
      tempVisible: temp?.visible,
    };
  };

  const nombrePredeterminado = predeterminadoFijo?.name ?? 'Mi ubicación';

  const selectAndGoHome = (id: string) => {
    if (id === CURRENT_LOCATION_ID && !currentLocationPlace) {
      // Aún no se sabe dónde está, y Hoy saldría vacía: se pide, que es lo que se acaba de tocar.
      // Si dice que no, Hoy se queda en el lugar que tenía.
      void refreshCurrentLocation();
    } else {
      setActiveId(id);
    }
    irA('hoy');
  };

  // "Mi ubicación" te sigue, así que el sitio donde estás se pierde en cuanto te vas. Esto lo fija
  // en la lista con el nombre que le da Apple, que además es la única vía para los sitios que ni la
  // lista del INE ni Open-Meteo saben nombrar (ver docs/PENDIENTE.md, el caso de Els Reguers).
  const puntoActual = lugarDesdeUbicacion(currentLocationPlace);
  const sePuedeGuardar = puntoActual !== undefined && yaGuardado(places, puntoActual) === undefined;

  const guardarDondeEstoy = async () => {
    if (!puntoActual) {
      return;
    }
    // No se activa: estás marcando el sitio para luego, no pidiendo verlo. El anuncio de VoiceOver
    // lo lanza el propio contexto al cambiar el mensaje; la vibración confirma sin mirar.
    await addPlace(puntoActual, { activar: false });
    // El lugar guardado ES el punto de "Mi ubicación": hereda su previsión y su medición en vez de
    // volver a pedirlas, para que su página tenga datos desde el primer momento.
    await heredarDatos(CURRENT_LOCATION_ID, puntoActual);
    vibrarConfirmacion();
  };

  // Cerrar la hoja se lleva por delante la previsión: si no, al volver a abrir la búsqueda
  // aparecería encima la del lugar que se consultó la vez anterior.
  const cerrarBusqueda = () => {
    setBuscando(false);
    setPrevisualizando(undefined);
  };

  // Para el puente de desarrollo: la busqueda no es una pestana, asi que solo se llega con esto.
  // Ver docs/pantallas.txt. En una build publicada no registra nada.
  useAccionesDeDesarrollo({
    abrirBusqueda: () => setBuscando(true),
    abrirPredeterminado: () => setEligiendoPredeterminado(true),
    cerrarPredeterminado: () => setEligiendoPredeterminado(false),
    // La ficha de un lugar sin guardar: el puente no escribe en el buscador, así que se abre
    // directamente con un municipio de la lista del INE.
    abrirPrevision: () => {
      setBuscando(true);
      setPrevisualizando(aPlace(buscarMunicipios('Madrid')[0]));
    },
    cerrarBusqueda,
  });

  // El gesto de escape y el botón Atrás del sistema cierran lo de más arriba, no todo de golpe.
  const cerrarLoDeArriba = () => {
    if (previsualizando) {
      setPrevisualizando(undefined);
    } else {
      cerrarBusqueda();
    }
  };

  return (
    <>
      <ScrollView
        ref={refDesplazable}
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
        accessibilityLabel="Pantalla Mis lugares">
        <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={TOPE_TITULO}>
          Mis lugares
        </Text>

        <View style={styles.card}>
          {(() => {
            const nombre = currentLocationPlace?.name ?? 'Mi ubicación';
            const { hablado, tempVisible } = etiquetaLugar(
              nombre,
              currentByPlace[CURRENT_LOCATION_ID],
            );
            const meta = [currentLocationPlace?.admin1, tempVisible].filter(Boolean).join(' · ');
            return (
              <Pressable
                style={[
                  styles.row,
                  sePuedeGuardar && styles.rowDivider,
                  activeId === CURRENT_LOCATION_ID && styles.rowSelected,
                ]}
                onPress={() => selectAndGoHome(CURRENT_LOCATION_ID)}
                accessibilityRole="button"
                accessibilityLabel={hablado}
                accessibilityState={{ selected: activeId === CURRENT_LOCATION_ID }}>
                <Text style={styles.rowTitle}>
                  <MarcaElegida elegida={activeId === CURRENT_LOCATION_ID} />
                  📍 {nombre}
                </Text>
                {meta ? <Text style={styles.rowMeta}>{meta}</Text> : null}
              </Pressable>
            );
          })()}

          {/* Guardar el sitio donde estás, dentro de la misma tarjeta que la ubicación y justo
            debajo: es lo que el botón hace, y así VoiceOver lo encuentra al salir de esa fila.
            Desaparece en cuanto el sitio ya está guardado —abajo se ve la fila nueva— para no
            dejar un botón permanente que la mitad de las veces no hace nada. */}
          {sePuedeGuardar && (
            <Pressable
              style={styles.row}
              onPress={() => void guardarDondeEstoy()}
              accessibilityRole="button"
              accessibilityLabel="Guardar este sitio en Mis lugares"
              accessibilityHint={`Guarda ${puntoActual?.name} como lugar fijo, para seguir viéndolo cuando te vayas`}>
              <Text style={styles.rowTitle}>Guardar este sitio</Text>
              <Text style={styles.rowMeta}>{puntoActual?.name} se queda aunque te vayas</Text>
            </Pressable>
          )}
        </View>

        {places.length === 0 && (
          <Text style={styles.note}>
            Aún no has añadido ningún lugar. Usa el botón Añadir lugar para buscar uno.
          </Text>
        )}

        {places.length > 0 && (
          <View style={styles.card}>
            {places.map((place, index) => {
              const { hablado, tempVisible } = etiquetaLugar(place.name, currentByPlace[place.id]);
              const meta = [place.admin1, tempVisible].filter(Boolean).join(' · ');
              return (
                <Swipeable
                  key={place.id}
                  renderRightActions={() => (
                    // Se revela al deslizar; queda FUERA del árbol de accesibilidad a propósito,
                    // porque para VoiceOver la misma acción ya está en el rotor (más rápida que
                    // tener que deslizar).
                    <Pressable
                      style={styles.removeButton}
                      onPress={() => void removePlace(place.id)}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants">
                      <Text style={styles.removeText}>Quitar</Text>
                    </Pressable>
                  )}
                  // Se permite deslizar en los dos sentidos: se pidió "flick a la derecha o a la
                  // izquierda", y la acción revelada es la misma.
                  renderLeftActions={() => (
                    <Pressable
                      style={styles.removeButton}
                      onPress={() => void removePlace(place.id)}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants">
                      <Text style={styles.removeText}>Quitar</Text>
                    </Pressable>
                  )}>
                  <Pressable
                    style={[
                      styles.favoriteSelect,
                      index < places.length - 1 && styles.rowDivider,
                      activeId === place.id && styles.rowSelected,
                    ]}
                    onPress={() => selectAndGoHome(place.id)}
                    accessibilityRole="button"
                    accessibilityLabel={hablado}
                    accessibilityHint="En el rotor de acciones tienes la opción de quitar este lugar"
                    accessibilityState={{ selected: activeId === place.id }}
                    accessibilityActions={[{ name: 'quitar', label: 'Quitar de mis lugares' }]}
                    onAccessibilityAction={(event) => {
                      if (event.nativeEvent.actionName === 'quitar') {
                        void removePlace(place.id);
                      }
                    }}>
                    <Text style={styles.rowTitle}>
                      <MarcaElegida elegida={activeId === place.id} />
                      {place.name}
                    </Text>
                    {meta ? <Text style={styles.rowMeta}>{meta}</Text> : null}
                  </Pressable>
                </Swipeable>
              );
            })}
          </View>
        )}

        {/* Sin lugares guardados no hay nada que elegir. */}
        {places.length > 0 && (
          <View style={styles.card}>
            <Pressable
              style={styles.row}
              onPress={() => setEligiendoPredeterminado(true)}
              accessibilityRole="button"
              accessibilityLabel={`Lugar predeterminado. ${nombrePredeterminado}`}
              accessibilityHint="Abre la lista para elegirlo">
              <Text style={styles.rowTitle}>Lugar predeterminado ›</Text>
              <Text style={styles.rowMeta}>{nombrePredeterminado}</Text>
            </Pressable>
          </View>
        )}

        <Pressable
          style={styles.buttonPrimary}
          onPress={() => setBuscando(true)}
          accessibilityRole="button"
          accessibilityLabel="Añadir lugar"
          accessibilityHint="Abre la búsqueda para encontrar una ciudad o pueblo">
          <Text style={styles.buttonText}>Añadir lugar</Text>
        </Pressable>

        {/* La búsqueda ya no es una pestaña: su contenido es "añadir un lugar", así que vive aquí
          como hoja. accessibilityViewIsModal deja fuera del recorrido de VoiceOver lo que queda
          detrás, y onAccessibilityEscape permite cerrarla con el gesto de la Z. */}
        <Modal
          visible={buscando}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={cerrarLoDeArriba}>
          <View
            style={styles.hoja}
            accessibilityViewIsModal
            onAccessibilityEscape={cerrarLoDeArriba}>
            {/* Se queda montada debajo de la previsión: así "Atrás" devuelve a la búsqueda con su
              texto y sus resultados, y se puede mirar un lugar tras otro sin volver a escribir. */}
            <View
              style={styles.hoja}
              accessibilityElementsHidden={previsualizando !== undefined}
              importantForAccessibility={
                previsualizando !== undefined ? 'no-hide-descendants' : 'auto'
              }>
              <SearchScreen
                onClose={cerrarBusqueda}
                onVerPrevision={(lugar) => setPrevisualizando(lugar)}
              />
            </View>

            {/* La previsión es una CAPA dentro de esta hoja, no una segunda hoja modal. iOS no
              presenta dos a la vez desde el mismo sitio: descarta la segunda en silencio pero
              React Native se queda creyendo que está puesta (RCTModalHostViewComponentView.mm
              marca _isPresented antes de presentar, sin comprobar nada), y la pantalla se quedaba
              muerta hasta cerrar la app. */}
            {previsualizando && (
              <VistaPreviaLugar
                place={previsualizando}
                onCerrar={() => setPrevisualizando(undefined)}
                onGuardado={cerrarBusqueda}
              />
            )}
          </View>
        </Modal>
        <LugarPredeterminadoModal
          visible={eligiendoPredeterminado}
          onCerrar={() => setEligiendoPredeterminado(false)}
        />
      </ScrollView>
      <TapaBarraDeEstado />
    </>
  );
}

const crearEstilos = (c: Paleta) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.fondo,
    },
    content: {
      // paddingTop se calcula con la zona segura de iOS (useSafeAreaInsets), no fijo.
      paddingHorizontal: 16,
      paddingBottom: 96,
      gap: 16,
    },
    title: {
      color: c.texto,
      fontSize: 34,
      fontWeight: '700',
    },
    card: {
      backgroundColor: c.tarjeta,
      borderRadius: 16,
      overflow: 'hidden',
    },
    note: {
      color: c.textoTenue,
      fontSize: 15,
    },
    row: {
      minHeight: 44,
      paddingVertical: 12,
      paddingHorizontal: 16,
      justifyContent: 'center',
    },
    rowDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.borde,
    },
    rowSelected: {
      backgroundColor: c.tarjetaSeleccionada,
    },
    rowTitle: {
      color: c.textoFila,
      fontSize: 17,
      fontWeight: '600',
    },
    rowMeta: {
      color: c.textoMeta,
      fontSize: 15,
      marginTop: 2,
    },
    // El fondo explícito importa: la fila se desliza por encima del botón "Quitar", y sin fondo
    // propio se transparentaría y se leerían los dos textos superpuestos.
    favoriteSelect: {
      minHeight: 44,
      paddingVertical: 12,
      paddingHorizontal: 16,
      justifyContent: 'center',
      backgroundColor: c.tarjeta,
    },
    removeButton: {
      backgroundColor: c.peligro,
      paddingHorizontal: 24,
      minWidth: 88,
      justifyContent: 'center',
      alignItems: 'center',
    },
    removeText: {
      color: c.textoPeligro,
      fontSize: 17,
      fontWeight: '600',
    },
    buttonPrimary: {
      borderRadius: 12,
      backgroundColor: c.primario,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 16,
    },
    buttonText: {
      color: c.textoPrimario,
      fontSize: 17,
      fontWeight: '600',
    },
    // Fondo propio de la hoja de búsqueda: una hoja modal de iOS no hereda el de la pantalla.
    hoja: {
      flex: 1,
      backgroundColor: c.fondo,
    },
  });
