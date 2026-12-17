import { Pressable } from 'react-native';
import {
  DAY_ROW_HINT,
  DayRowContent,
  DayRowProps,
  dayRowStyles,
  useDayRow,
  useDayRowDivider,
} from './DayRowContent';

// Variante para la web. Solo puede declarar un
// rol, así que se queda con "ajustable": el flick vertical recorre los datos y el doble
// toque abre la ficha. En iOS y Android se usa DayRow.native.tsx, con la vista nativa.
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
      // Las acciones estándar se manejan aquí pero NO se declaran en accessibilityActions:
      // declararlas las hacía aparecer como acciones del rotor, que no se quieren.
      onAccessibilityAction={(event) => {
        const action = event.nativeEvent.actionName;
        if (action === 'activate') {
          onOpen();
          return;
        }
        if (action === 'decrement') {
          next();
        }
        if (action === 'increment') {
          previous();
        }
      }}
      onPress={onOpen}>
      <DayRowContent day={day} emoji={info.emoji} />
    </Pressable>
  );
}
