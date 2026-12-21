import { NombreTema, Paleta, PALETAS } from '../colores';

// Contraste mínimo AA de WCAG en las dos paletas: 4,5:1 para el texto (1.4.3) y 3:1 para lo que
// no es texto pero hace falta ver para usar la app (1.4.11): bordes de campos y de bloques
// pulsables, rellenos de botón, los puntos de página. Lo visual no se detecta al usar la app con
// lector de pantalla, así que esto es lo que avisa si un color nuevo no llega (revisión del
// 2026-12-21, que encontró siete combinaciones por debajo).
//
// Quedan fuera los separadores (`borde`): son decoración, y la norma no los cuenta.

function luminancia(hex: string): number {
  const canales = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canales.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

/** Un color con transparencia, ya mezclado con el fondo sobre el que se pinta. */
function mezcla(color: string, fondo: string, opacidad: number): string {
  const canal = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return (
    '#' +
    [1, 3, 5]
      .map((i) => Math.round(canal(color, i) * opacidad + canal(fondo, i) * (1 - opacidad)))
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

type Par = [descripcion: string, delante: string, detras: string, minimo: number];

function pares(p: Paleta): Par[] {
  const TEXTO = 4.5;
  const NO_TEXTO = 3;
  const lista: Par[] = [];
  const textos = [
    'texto',
    'textoFuerte',
    'textoFila',
    'textoSeccion',
    'textoTenue',
    'textoMeta',
    'acento',
  ] as const;
  for (const t of textos) {
    for (const f of ['fondo', 'tarjeta', 'tarjetaSeleccionada'] as const) {
      lista.push([`${t} sobre ${f}`, p[t], p[f], TEXTO]);
    }
  }
  lista.push(
    ['textoCampo sobre campo', p.textoCampo, p.campo, TEXTO],
    ['textoPrimario sobre primario', p.textoPrimario, p.primario, TEXTO],
    ['textoPeligro sobre peligro', p.textoPeligro, p.peligro, TEXTO],
    ['exitoTexto sobre exitoFondo', p.exitoTexto, p.exitoFondo, TEXTO],
    ['bordeControl sobre campo', p.bordeControl, p.campo, NO_TEXTO],
    ['bordeControl sobre fondo', p.bordeControl, p.fondo, NO_TEXTO],
    ['bordeControl sobre tarjeta', p.bordeControl, p.tarjeta, NO_TEXTO],
    ['agarre sobre tarjeta', p.agarre, p.tarjeta, NO_TEXTO],
    ['primario sobre fondo', p.primario, p.fondo, NO_TEXTO],
    ['primario sobre tarjeta', p.primario, p.tarjeta, NO_TEXTO],
    ['peligro sobre tarjeta', p.peligro, p.tarjeta, NO_TEXTO],
    ['exitoBorde sobre fondo', p.exitoBorde, p.fondo, NO_TEXTO],
    // El interruptor (SwitchRow): círculo sobre la pista, encendido y apagado, y pista sobre la tarjeta.
    ['interruptor encendido: círculo sobre pista', p.textoPrimario, p.primario, NO_TEXTO],
    ['interruptor apagado: círculo sobre pista', p.textoPrimario, p.bordeControl, NO_TEXTO],
    ['punto de página inactivo sobre fondo', p.textoTenue, p.fondo, NO_TEXTO],
    ['punto de página activo sobre fondo', p.acento, p.fondo, NO_TEXTO],
  );
  for (const [nivel, c] of Object.entries(p.aviso)) {
    lista.push(
      [`aviso ${nivel}: texto sobre su fondo`, c.texto, c.fondo, TEXTO],
      // La fuente del aviso va con opacidad 0,85 (AnuncioAvisos).
      [`aviso ${nivel}: fuente sobre su fondo`, mezcla(c.texto, c.fondo, 0.85), c.fondo, TEXTO],
      [`aviso ${nivel}: borde sobre el fondo de la app`, c.borde, p.fondo, NO_TEXTO],
    );
  }
  return lista;
}

describe.each(Object.keys(PALETAS) as NombreTema[])('contraste de la paleta %s', (tema) => {
  it.each(pares(PALETAS[tema]))('%s', (_descripcion, delante, detras, minimo) => {
    expect(contraste(delante, detras)).toBeGreaterThanOrEqual(minimo);
  });
});

it('el cálculo da los valores conocidos', () => {
  expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
  expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
});
