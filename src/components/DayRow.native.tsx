import { Platform, Pressable } from 'react-native';
import AdjustableButton from '../../modules/adjustable-button';
import { textosDePlataforma } from '../utils/textosPlataforma';
import {
  DayRowContent,
  DayRowProps,
  dayRowStyles,
  useDayRow,
  useDayRowDivider,
} from './DayRowContent';

// Variante de iOS y Android, con la vista nativa de modules/adjustable-button. En iOS combina los
// rasgos "ajustable" y "botón", algo que React Native no permite expresar desde JavaScript: así
// VoiceOver anuncia que la fila se puede pulsar sin perder el flick vertical. En Android pone el
// dato como estado del control, para que TalkBack lea solo el dato al cambiar y no el día cada vez.
export default function DayRow({ day, isLast, onOpen }: DayRowProps) {
  const { info, label, value, valueOnIncrement, valueOnDecrement, next, previous } = useDayRow(day);
  const divisor = useDayRowDivider();

  return (
    <AdjustableButton
      style={!isLast && divisor}
      label={label}
      value={value}
      // El valor tras el próximo flick, para que la vista nativa refresque la braille síncrona.
      valueOnIncrement={valueOnIncrement}
      valueOnDecrement={valueOnDecrement}
      hint={textosDePlataforma(Platform.OS).pistaDia}
      rol={textosDePlataforma(Platform.OS).rolDia}
      onAccessibilityActivate={onOpen}
      onAccessibilityDecrement={next}
      onAccessibilityIncrement={previous}>
      {/* Toque normal para quien no usa VoiceOver. Se marca accessible={false} porque la
          fila entera ya es un único elemento accesible en la vista nativa. */}
      <Pressable style={dayRowStyles.dayRow} onPress={onOpen} accessible={false}>
        <DayRowContent day={day} emoji={info.emoji} />
      </Pressable>
    </AdjustableButton>
  );
}
