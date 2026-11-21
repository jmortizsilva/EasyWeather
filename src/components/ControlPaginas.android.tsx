import { View } from 'react-native';
import { CONTROL_PAGINAS_HINT, valoresControl } from '../utils/paginasLugar';
import { ControlPaginasContent } from './ControlPaginasContent';
import type { ControlPaginasProps } from './ControlPaginas.ios';

// Como en DayRow.android.tsx: en Android las acciones del control deslizante hay que declararlas, o
// TalkBack no tiene nada que mandar.
const ACCIONES_AJUSTE = [{ name: 'increment' }, { name: 'decrement' }];

/** Variante de Android: arriba avanza al lugar siguiente y abajo vuelve, como en iOS. */
export default function ControlPaginas({
  lugares,
  indice,
  currentByPlace,
  ahora,
  onCambiar,
}: ControlPaginasProps) {
  const actual = Math.min(Math.max(indice, 0), lugares.length - 1);
  const { label, value } = valoresControl(lugares, actual, currentByPlace, ahora);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityHint={CONTROL_PAGINAS_HINT}
      accessibilityActions={ACCIONES_AJUSTE}
      onAccessibilityAction={(event) => {
        // TalkBack vuelve a leer el control solo al cambiar: sin anuncio a mano, o suena dos veces.
        if (event.nativeEvent.actionName === 'increment') {
          onCambiar(Math.min(actual + 1, lugares.length - 1));
        }
        if (event.nativeEvent.actionName === 'decrement') {
          onCambiar(Math.max(actual - 1, 0));
        }
      }}>
      <ControlPaginasContent total={lugares.length} indice={actual} />
    </View>
  );
}
