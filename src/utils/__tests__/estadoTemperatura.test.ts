import { hayCambios, revisarLimites, textoEstadoTemperatura } from '../estadoTemperatura';

const guardado = { enabled: true, maxThreshold: 30, minThreshold: 3 };

describe('estado del aviso de temperatura', () => {
  it('sin cambios, dice lo que hay guardado', () => {
    expect(hayCambios(guardado, guardado)).toBe(false);
    expect(textoEstadoTemperatura(guardado, guardado)).toBe(
      'Guardado: por encima de 30 grados o por debajo de 3',
    );
  });
  it('los decimales van con coma y el uno en singular', () => {
    const g = { enabled: true, maxThreshold: 1, minThreshold: -2.5 };
    expect(textoEstadoTemperatura(g, g)).toBe(
      'Guardado: por encima de 1 grado o por debajo de -2,5',
    );
  });
  it('al cambiar un límite hay algo que guardar', () => {
    expect(hayCambios(guardado, { maxThreshold: 31, minThreshold: 3 })).toBe(true);
    expect(hayCambios(guardado, { maxThreshold: 30, minThreshold: 2 })).toBe(true);
  });
  it('recién encendido y sin guardar, también', () => {
    expect(textoEstadoTemperatura({ ...guardado, enabled: false }, guardado)).toBe(
      'Hay cambios sin guardar',
    );
  });
});

describe('límites del aviso de temperatura', () => {
  it('admite coma, punto y grados bajo cero', () => {
    expect(revisarLimites('30,5', '-2.5').limites).toEqual({
      maxThreshold: 30.5,
      minThreshold: -2.5,
    });
    expect(revisarLimites('60', '-50').problema).toBeUndefined();
  });
  it('fuera de rango, dice cuál y entre qué valores', () => {
    expect(revisarLimites('530', '3').problema).toBe(
      'El máximo tiene que estar entre -50 y 60 grados',
    );
    expect(revisarLimites('30', '-51').problema).toBe(
      'El mínimo tiene que estar entre -50 y 60 grados',
    );
  });
  it('un campo vacío no son cero grados', () => {
    expect(revisarLimites('', '3').problema).toBe('Escribe los grados del máximo');
    expect(revisarLimites('30', '-').problema).toBe('Escribe los grados del mínimo');
  });
  it('el máximo va por encima del mínimo', () => {
    expect(revisarLimites('3', '3').problema).toBe('El máximo tiene que ser mayor que el mínimo');
  });
});
