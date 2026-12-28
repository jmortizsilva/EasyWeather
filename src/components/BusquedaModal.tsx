import { useMemo, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import SearchScreen from '../screens/SearchScreen';
import { useColores } from '../theme/ThemeContext';
import { Place } from '../types';
import VistaPreviaLugar from './VistaPreviaLugar';

/** El estado de la búsqueda. La abren Mis lugares y, si no hay ningún lugar, Hoy. */
export function useBusqueda() {
  const [buscando, setBuscando] = useState(false);
  // Lugar buscado que se esta consultando sin guardarlo (vista con salida propia).
  const [previsualizando, setPrevisualizando] = useState<Place | undefined>(undefined);
  return {
    buscando,
    previsualizando,
    setPrevisualizando,
    abrir: () => setBuscando(true),
    // Cerrar la hoja se lleva por delante la previsión: si no, al volver a abrir la búsqueda
    // aparecería encima la del lugar que se consultó la vez anterior.
    cerrar: () => {
      setBuscando(false);
      setPrevisualizando(undefined);
    },
  };
}

// La búsqueda ya no es una pestaña: su contenido es "añadir un lugar", así que vive en una hoja.
// accessibilityViewIsModal deja fuera del recorrido de VoiceOver lo que queda detrás, y
// onAccessibilityEscape permite cerrarla con el gesto de la Z.
export default function BusquedaModal({ busqueda }: { busqueda: ReturnType<typeof useBusqueda> }) {
  const { buscando, previsualizando, setPrevisualizando, cerrar } = busqueda;
  const colores = useColores();
  // Fondo propio: una hoja modal de iOS no hereda el de la pantalla.
  const styles = useMemo(
    () => StyleSheet.create({ hoja: { flex: 1, backgroundColor: colores.fondo } }),
    [colores],
  );

  // El gesto de escape y el botón Atrás del sistema cierran lo de más arriba, no todo de golpe.
  const cerrarLoDeArriba = () => {
    if (previsualizando) {
      setPrevisualizando(undefined);
    } else {
      cerrar();
    }
  };

  return (
    <Modal
      visible={buscando}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={cerrarLoDeArriba}>
      <View style={styles.hoja} accessibilityViewIsModal onAccessibilityEscape={cerrarLoDeArriba}>
        {/* Se queda montada debajo de la previsión: así "Atrás" devuelve a la búsqueda con su
            texto y sus resultados, y se puede mirar un lugar tras otro sin volver a escribir. */}
        <View
          style={styles.hoja}
          accessibilityElementsHidden={previsualizando !== undefined}
          importantForAccessibility={
            previsualizando !== undefined ? 'no-hide-descendants' : 'auto'
          }>
          <SearchScreen onClose={cerrar} onVerPrevision={(lugar) => setPrevisualizando(lugar)} />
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
            onGuardado={cerrar}
          />
        )}
      </View>
    </Modal>
  );
}
