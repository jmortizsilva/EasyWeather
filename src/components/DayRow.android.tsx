import { Pressable } from 'react-native';
import {
  DAY_ROW_HINT,
  DayRowContent,
  DayRowProps,
  dayRowStyles,
  useDayRow,
  useDayRowDivider,
} from './DayRowContent';

// Las acciones que TalkBack manda a un control deslizante. A diferencia de iOS, en Android HAY que
// declararlas: React Native solo las añade al nodo de accesibilidad si están en
// `accessibilityActions` (ReactAccessibilityDelegate.kt, 0.86). Sin ellas TalkBack decía «control
// deslizante» y no hacía nada (probado por Jose el 2026-11-21).
const ACCIONES_AJUSTE = [{ name: 'increment' }, { name: 'decrement' }];

// Variante de Android. Doble toque abre la ficha; deslizar arriba y abajo recorre los datos del día,
// en el mismo sentido que en iOS (DayRow.ios.tsx).
export default function DayRow({ day, isLast, onOpen }: DayRowProps) {
  const { info, label, value, next, previous } = useDayRow(day);
  const divisor = useDayRowDivider();

  return (
    <Pressable
      style={[dayRowStyles.dayRow, !isLast && divisor]}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityHint={DAY_ROW_HINT}
      accessibilityActions={ACCIONES_AJUSTE}
      // TalkBack vuelve a leer la fila sola al cambiar el dato: un anuncio a mano encima la hacía
      // sonar dos veces (probado por Jose el 2026-11-21).
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'decrement') next();
        if (event.nativeEvent.actionName === 'increment') previous();
      }}
      onPress={onOpen}>
      <DayRowContent day={day} emoji={info.emoji} />
    </Pressable>
  );
}
