# EasyWeather

App del tiempo pensada para usarse con lector de pantalla. La de iPhone está en la App Store como
[EasyWeather - Tiempo Accesible](https://apps.apple.com/es/app/id6788749800); la de Android, que
funciona con TalkBack, está en pruebas en la rama `android`.

## Qué hace

- La previsión por horas y de siete días de donde estás y de los lugares que guardes.
- La temperatura **medida** en una estación de AEMET, con su hora, junto a la prevista. La estación
  se elige sola o a mano.
- Los avisos oficiales de AEMET del sitio donde estás, en pantalla y como notificación desde el
  nivel que elijas.
- Avisos propios: cuando la temperatura pase de un límite, y un resumen del tiempo a la hora que
  digas.
- Un widget para la pantalla de inicio.
- La búsqueda encuentra todos los municipios de España, también los cuatrocientos que no conoce el
  buscador de Open-Meteo.

## Accesibilidad

Es el motivo de que exista la app. Lo que más la distingue:

- **Cada día de la previsión es un solo elemento ajustable**: se desliza arriba o abajo para pasar
  de un dato a otro sin perder el sitio. Lo hace un módulo nativo propio
  (`modules/adjustable-button`), que además actualiza la línea braille dentro del mismo gesto.
- **Lo que se ve y lo que se oye se escriben por separado**: el widget pone «Lluvia 40%» y
  VoiceOver dice «Probabilidad de lluvia 40 por ciento».
- **Un dato nunca pasa por actual si no lo es**: la medición, el widget y los avisos dicen siempre
  de qué hora son.
- **Las pestañas son las nativas de iOS**, para que VoiceOver las anuncie como pestañas.

Las revisiones de accesibilidad hechas, con lo que se encontró y cómo se arregló, están en
[`docs/`](docs/).

## De dónde salen los datos

| Fuente | Para qué | Licencia |
|---|---|---|
| [Open-Meteo](https://open-meteo.com/) | Previsión, y búsqueda de lugares fuera de España | CC BY 4.0 |
| [AEMET OpenData](https://opendata.aemet.es/) | Temperatura medida y avisos oficiales | Citando a AEMET |
| INE y Wikidata | Los 8.132 municipios de España, dentro de la app | INE citando la fuente; Wikidata, CC0 |

La app pide la previsión directamente a Open-Meteo. Lo de AEMET pasa por un servidor propio, que no
forma parte de este repositorio: la clave de AEMET no puede ir dentro de la app. Ese servidor es
también el que manda las notificaciones con la app cerrada. El porqué de cada decisión está en
[`docs/FUENTES-DE-DATOS.md`](docs/FUENTES-DE-DATOS.md).

## Cómo está hecha

React Native con Expo (SDK 57) y TypeScript. Lleva código nativo propio, así que **no funciona con
Expo Go**:

- `modules/adjustable-button`: los elementos ajustables de VoiceOver y TalkBack.
- `modules/ubicacion-significativa`: sigue la ubicación con los cambios significativos de iOS, sin
  seguimiento continuo ni GPS.
- `targets/widget`: el widget, en SwiftUI.

## Compilar

Hace falta un Mac con Xcode, o compilar en la nube con [EAS Build](https://docs.expo.dev/build/introduction/).

```bash
npm ci
npm run verificar    # tipos, lint, pruebas y empaquetado
npm run ios          # compila e instala en el simulador o en un iPhone conectado
```

Sin la clave del servidor (`EXPO_PUBLIC_APP_KEY` en `.env.local`) la app funciona, pero sin la
temperatura medida, sin los avisos oficiales y sin notificaciones: el servidor no la atiende. La
previsión no depende de él. Los detalles de firma y las trampas encontradas, en
[`docs/COMPILAR-EN-EL-MAC.md`](docs/COMPILAR-EN-EL-MAC.md).

## Documentación

- [`docs/FUENTES-DE-DATOS.md`](docs/FUENTES-DE-DATOS.md): de dónde sale cada dato, y lo que se
  probó y se quitó.
- [`docs/COMPILAR-EN-EL-MAC.md`](docs/COMPILAR-EN-EL-MAC.md): compilar y firmar en local.
- [`docs/PENDIENTE.md`](docs/PENDIENTE.md): lo que la app todavía no hace.
- [`docs/PROPUESTA-WIDGET.md`](docs/PROPUESTA-WIDGET.md): cómo se diseñó el widget.
- [`docs/REVISAR-ACCESIBILIDAD.md`](docs/REVISAR-ACCESIBILIDAD.md): cómo se revisa una pantalla
  desde el ordenador con la app en el móvil.
- [Política de privacidad](https://jmortizsilva.github.io/EasyWeather/).

## Licencia

El código, [MIT](LICENSE). Los datos tienen la licencia de su fuente, en la tabla de arriba.
