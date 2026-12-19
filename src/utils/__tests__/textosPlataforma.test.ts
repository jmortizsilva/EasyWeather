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

  // Lo que se envía al servidor y lo que no: desde que el widget de Android sigue la ubicación, el
  // permiso se usa también sin avisos, y la explicación decía que no.
  it('la explicación de los avisos no dice que la ubicación solo se usa con avisos', () => {
    const { texto } = textosDePlataforma('android').explicacionFondo!;
    expect(texto).not.toContain('Solo se usa mientras');
    expect(texto).toContain('sin que salga del teléfono');
  });

  it('la explicación del widget dice lo que exige Google en Android, y en iOS pide «Siempre»', () => {
    const android = textosDePlataforma('android').explicacionWidget.texto;
    expect(android).toContain('aunque la app esté cerrada');
    expect(android).toContain('no sale del teléfono');
    expect(android).toContain('«Permitir todo el tiempo»');
    const ios = textosDePlataforma('ios').explicacionWidget.texto;
    expect(ios).toContain('«Siempre»');
    expect(ios).toContain('iOS te preguntará');
  });

  it('la explicación de la ubicación no promete el aviso de lluvia, que se quitó', () => {
    expect(textosDePlataforma('android').explicacionFondo!.texto).not.toMatch(/lluvia/i);
  });

  // TalkBack le pone delante «Toca dos veces para» al nombre de la acción y lo dice al final. Si
  // el texto trajera su propio «Toca dos veces», se oiría dos veces.
  it('en Android, lo de los días es el nombre de la acción de tocar, no una pista entera', () => {
    const { pistaDia } = textosDePlataforma('android');
    expect(pistaDia).toBe('abrir la ficha completa del día');
    expect(pistaDia).not.toMatch(/toca/i);
  });

  // Solo con «deslizable» no se sabía que el doble toque abre el día (probadores, 2026-12-19).
  it('en Android las filas de los días se anuncian como botón ajustable; en iOS no se toca', () => {
    expect(textosDePlataforma('android').rolDia).toBe('botón ajustable');
    expect(textosDePlataforma('ios').rolDia).toBeUndefined();
  });

  // Como pista se leía antes que el lugar, y TalkBack ya anuncia el control como deslizante.
  it('en Android el control de lugares no lleva pista', () => {
    expect(textosDePlataforma('android').pistaControlLugares).toBeUndefined();
  });

  it('en iOS se quedan como estaban', () => {
    expect(textosDePlataforma('ios').pistaDia).toBe(
      'Toca dos veces para abrir la ficha completa del día',
    );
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
