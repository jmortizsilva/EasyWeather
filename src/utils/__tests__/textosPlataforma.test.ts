import { textoSeguimiento } from '../estadoSeguimiento';
import { textosDePlataforma } from '../textosPlataforma';

describe('los textos de cada sistema', () => {
  it('en Android no se nombra iOS ni la hoja de compartir', () => {
    const textos = Object.values(textosDePlataforma('android')).join(' ');
    expect(textos).not.toMatch(/iOS|hoja|«Siempre»|tres dedos/);
    expect(textosDePlataforma('android').sinPermisoFondo).toContain('«Permitir todo el tiempo»');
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
