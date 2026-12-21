import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColores } from '../theme/ThemeContext';
import { DayForecast } from '../types';
import {
  buildDayDetails,
  formatFullDate,
  resumenHablado,
  valoresFilaDia,
} from '../utils/dayDetails';
import { numeroEs } from '../utils/text';
import { textosDePlataforma } from '../utils/textosPlataforma';
import { describeWeatherCode } from '../utils/weatherCodes';

export interface DayRowProps {
  day: DayForecast;
  isLast: boolean;
  onOpen: () => void;
}

/** La pista de VoiceOver de cada día. Vive con los demás textos por sistema. */
export const DAY_ROW_HINT = textosDePlataforma('ios').pistaDia;

// Lógica compartida por las dos variantes de la fila (la nativa de iOS y la del resto de
// plataformas): qué dato del día se está verbalizando y las etiquetas que lee VoiceOver.
export function useDayRow(day: DayForecast) {
  // Se aterriza en la primera opcion (la prevision completa del dia).
  const [detailIndex, setDetailIndex] = useState(0);
  const details = buildDayDetails(day);
  const info = describeWeatherCode(day.weatherCode);
  // La etiqueta es solo el dia: como es un prefijo permanente en la linea braille, no debe llevar
  // texto que cambia. La prevision, que antes vivia aqui, pasa a ser la primera opcion del
  // ajustable, y asi sale de la linea en cuanto se entra en los detalles.
  const label = formatFullDate(day.date);
  const opciones = [
    resumenHablado(day, info.label),
    ...details.map((linea) => `${linea.title}: ${linea.spoken}`),
  ];

  // value y los valores vecinos se calculan por adelantado: la vista nativa de iOS los usa para
  // refrescar la línea braille de forma síncrona en el flick (ver modules/adjustable-button).
  const { value, valueOnIncrement, valueOnDecrement } = valoresFilaDia(opciones, detailIndex);

  // Flick abajo avanza a la siguiente opcion, flick arriba vuelve a la anterior (arriba = resumen).
  const next = () => setDetailIndex((index) => Math.min(index + 1, opciones.length - 1));
  const previous = () => setDetailIndex((index) => Math.max(index - 1, 0));

  return { info, label, value, valueOnIncrement, valueOnDecrement, next, previous };
}

export function DayRowContent({ day, emoji }: { day: DayForecast; emoji: string }) {
  const colores = useColores();
  // El «›» es solo para quien mira: sin él nada decía que la fila se abre (un probador,
  // 2026-12-21). El lector no lo lee; ya anuncia la fila como botón.
  return (
    <View style={dayRowStyles.dayLinea}>
      <View style={dayRowStyles.dayTextos}>
        <Text style={[dayRowStyles.dayDate, { color: colores.textoFila }]}>
          {formatFullDate(day.date)}
        </Text>
        <View style={dayRowStyles.dayRight}>
          <Text style={dayRowStyles.daySky}>{emoji}</Text>
          <Text style={[dayRowStyles.dayTemp, { color: colores.textoFuerte }]}>
            {day.tMin !== undefined ? numeroEs(day.tMin) : '-'}º /{' '}
            {day.tMax !== undefined ? numeroEs(day.tMax) : '-'}º
          </Text>
          <Text style={[dayRowStyles.dayMeta, { color: colores.textoMeta }]}>
            💧 {day.rainProbability !== undefined ? numeroEs(day.rainProbability) : '-'}%
          </Text>
        </View>
      </View>
      <Text
        style={[dayRowStyles.flecha, { color: colores.textoMeta }]}
        importantForAccessibility="no"
        accessibilityElementsHidden>
        ›
      </Text>
    </View>
  );
}

/** Separador entre filas. El color va aparte porque depende del tema. */
export function useDayRowDivider() {
  const colores = useColores();
  return { ...dayRowStyles.dayRowDivider, borderBottomColor: colores.borde };
}

// Solo medidas: el color lo ponen los componentes con los tokens del tema.
export const dayRowStyles = StyleSheet.create({
  dayRow: {
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 4,
  },
  dayLinea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dayTextos: {
    flex: 1,
    gap: 4,
  },
  flecha: {
    fontSize: 20,
  },
  dayRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dayDate: {
    fontSize: 17,
    fontWeight: '600',
  },
  dayRight: {
    flexDirection: 'row',
    // Sin esto, con la letra grande la lluvia se salía por la derecha y no se veía (revisión del
    // 2026-10-10). Así baja a la línea siguiente cuando no cabe; con la letra de serie cabe y no
    // cambia nada.
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    rowGap: 4,
  },
  daySky: {
    fontSize: 18,
  },
  dayTemp: {
    fontSize: 17,
    // Al máximo, «11,8° / 23,6°» no cabe ni sola en la línea: que se parta en vez de cortarse.
    flexShrink: 1,
  },
  dayMeta: {
    fontSize: 15,
    marginLeft: 'auto',
  },
});
