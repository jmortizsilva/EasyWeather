import { hayCambios, textoEstadoTemperatura } from '../estadoTemperatura';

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
