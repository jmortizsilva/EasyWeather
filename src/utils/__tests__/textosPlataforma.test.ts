import { textoSeguimiento } from '../estadoSeguimiento';
import { textosDePlataforma } from '../textosPlataforma';

describe('los textos de cada sistema', () => {
  it('en Android no se nombra iOS ni la hoja de compartir', () => {
    const textos = Object.values(textosDePlataforma('android')).join(' ');
    expect(textos).not.toMatch(/iOS|hoja|«Siempre»|tres dedos/);
    expect(textosDePlataforma('android').sinPermisoFondo).toContain('«Permitir todo el tiempo»');
  });

  it('la explicación de la ubicación en segundo plano solo existe en Android, y dice lo que exige Google', () => {
    expect(textosDePlataforma('ios').explicacionFondo).toBeUndefined();
    const { texto } = textosDePlataforma('android').explicacionFondo!;
    expect(texto).toContain('aunque la app esté cerrada');
    expect(texto).toContain('servidor');
    expect(texto).toContain('«Permitir todo el tiempo»');
  });

  it('en iOS se quedan como estaban', () => {
    expect(textosDePlataforma('ios').pistaCompartir).toBe('Abre la hoja para compartir de iOS');
    expect(textosDePlataforma('ios').quienPregunta).toBe(
      'A continuación iOS te preguntará por esos permisos.',
    );
  });

  it('el estado de la ubicación sin permiso habla del sistema que toca', () => {
    const estado = {
      hayModulo: true,
      permisoSiempre: false,
      activo: false,
      algunAvisoActivo: true,
    };
    expect(textoSeguimiento(estado)).toContain('Ajustes de iOS');
    expect(textoSeguimiento(estado, 'android')).toContain('Ajustes, Aplicaciones, EasyWeather');
  });
});
