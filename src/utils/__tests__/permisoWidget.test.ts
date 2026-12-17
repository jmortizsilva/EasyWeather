import { debeOfrecerPermisoPorWidget } from '../permisoWidget';

const base = {
  hayWidgetDeUbicacion: true,
  permisoConcedido: false,
  sePuedePedir: true,
  yaOfrecido: false,
};

describe('cuándo se ofrece el permiso por el widget', () => {
  it('se ofrece con un widget de Mi ubicación y sin el permiso', () => {
    expect(debeOfrecerPermisoPorWidget(base)).toBe(true);
  });

  it('sin widget de Mi ubicación no se ofrece', () => {
    expect(debeOfrecerPermisoPorWidget({ ...base, hayWidgetDeUbicacion: false })).toBe(false);
  });

  it('con el permiso ya concedido no se ofrece', () => {
    expect(debeOfrecerPermisoPorWidget({ ...base, permisoConcedido: true })).toBe(false);
  });

  // Si el sistema ya no enseña el diálogo, la explicación llevaría a nada.
  it('si el sistema ya no deja pedirlo, no se ofrece', () => {
    expect(debeOfrecerPermisoPorWidget({ ...base, sePuedePedir: false })).toBe(false);
  });

  it('se ofrece una sola vez, aunque se contestara que no', () => {
    expect(debeOfrecerPermisoPorWidget({ ...base, yaOfrecido: true })).toBe(false);
  });
});
