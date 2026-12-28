import { useMemo } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDesplazableDePuente } from '../desarrollo/desplazables';
import Cabecera from '../screens/avisos/Cabecera';
import { crearEstilos } from '../screens/avisos/estilos';
import { usePlaceOptions } from '../screens/avisos/lugares';
import { CURRENT_LOCATION_ID, usePlaces } from '../state/PlacesContext';
import { useColores } from '../theme/ThemeContext';
import { EXPLICACION_PREDETERMINADO, UBICACION_SIN_PERMISO } from '../utils/lugarPredeterminado';

// La lista para elegir el lugar predeterminado. Se guarda al tocar, como los niveles de AEMET, y con
// el mismo rol de botón y estado `selected` (el porqué, en AvisosOficiales).
export default function LugarPredeterminadoModal({
  visible,
  onCerrar,
}: {
  visible: boolean;
  onCerrar: () => void;
}) {
  const refDesplazable = useDesplazableDePuente('lugar-predeterminado', visible);
  const insets = useSafeAreaInsets();
  const colores = useColores();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const opciones = usePlaceOptions();
  const { predeterminadoId, elegirPredeterminado, permisoUbicacion, currentLocationPlace } =
    usePlaces();
  const sinPermiso = permisoUbicacion === false && !currentLocationPlace;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onCerrar}>
      <View style={styles.hoja} accessibilityViewIsModal onAccessibilityEscape={onCerrar}>
        <ScrollView
          ref={refDesplazable}
          style={styles.screen}
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
          accessibilityLabel="Lugar predeterminado">
          <Cabecera titulo="Lugar predeterminado" destino="Mis lugares" onVolver={onCerrar} />
          <Text style={styles.note}>{EXPLICACION_PREDETERMINADO}</Text>
          <View style={styles.card}>
            {opciones.map((opcion, indice) => {
              const elegido = opcion.id === predeterminadoId;
              const nombre =
                sinPermiso && opcion.id === CURRENT_LOCATION_ID
                  ? UBICACION_SIN_PERMISO
                  : opcion.name;
              return (
                <Pressable
                  key={opcion.id}
                  style={[styles.row, indice < opciones.length - 1 && styles.rowDivider]}
                  onPress={() => void elegirPredeterminado(opcion.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: elegido }}
                  accessibilityLabel={nombre}>
                  <Text style={styles.rowTitle}>
                    {elegido ? '● ' : '○ '}
                    {nombre}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
