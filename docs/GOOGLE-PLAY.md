# Google Play

Lo que hay que rellenar en Play Console y por qué se contesta así. Si cambia lo que la app envía,
hay que cambiar a la vez esto y la política de privacidad (`docs/index.html`).

## Seguridad de los datos

Respuestas aprobadas el 2026-12-17.

**¿La app recoge o comparte alguno de los tipos de datos de usuario requeridos?** Sí.

**¿Todos los datos de usuario que recoge la app se cifran en tránsito?** Sí. Todas las conexiones
son HTTPS (Open-Meteo, `api.jmortiz.es`, Expo).

**¿Ofreces una forma de que los usuarios soliciten que se eliminen sus datos?** Sí. Para la
explicación:

> EasyWeather no tiene cuentas. Los únicos datos que se guardan fuera del teléfono son los de los
> avisos, y el servidor los borra en cuanto se desactivan todos los avisos en la app. Lo demás se
> borra al desinstalarla.

### Tipos de datos que se declaran

| Tipo | Recogido | Compartido | Efímero | Obligatorio | Finalidad |
|---|---|---|---|---|---|
| Ubicación aproximada | Sí | No | No | Opcional | Funciones de la app |
| Ubicación precisa | Sí | No | No | Opcional | Funciones de la app |
| ID del dispositivo u otros identificadores | Sí | No | No | Obligatorio | Funciones de la app |

- **Ubicación.** No es efímera porque, con algún aviso activo, el servidor guarda la última. Es
  opcional porque la app funciona sin el permiso, buscando lugares por su nombre.
- **Identificadores.** Son dos: el token de notificaciones, que solo se envía con avisos, y el
  identificador aleatorio de la instalación que `expo-updates` manda a Expo al buscar
  actualizaciones (cabecera `EAS-Client-ID`). Ese segundo se envía siempre, y por eso es
  obligatorio.

### Lo que no se declara, y por qué

- **Datos personales, actividad en la app, diagnósticos.** La app no los envía: no hay cuentas ni
  informes de fallos.
- **Compartir.** Para Google, enviar datos a un proveedor que los procesa en nombre de quien
  desarrolla la app no cuenta como compartirlos. Open-Meteo, Expo, y Apple o Google (notificaciones
  y nombres de lugar) entran ahí. Es la lectura habitual, pero es una interpretación.
- **La dirección IP de los registros del servidor.** Google no la pide como tipo de dato propio, y
  los registros se pierden en cada actualización del servidor. Si se prefiere ir sobre seguro, se
  cubre con «Ubicación aproximada», que ya está marcada.

## Ficha de la tienda

Textos aprobados el 2026-12-17. Salen de la descripción de la App Store, con lo que en Android es
distinto: el widget hace menos (solo pequeño, y sin elegir lugar ni datos) y no se nombra el iPhone.
Si el widget de Android gana funciones, hay que cambiar su párrafo.

**Nombre** (30 de 30 caracteres):

```
EasyWeather - Tiempo Accesible
```

**Descripción corta** (79 de 80):

```
Previsión, avisos de AEMET y widget, pensados para usar con lector de pantalla.
```

**Notas de la versión:**

```
Primera versión para Android.
```

**Descripción completa:**

```
EasyWeather es una app del tiempo. Te muestra la previsión de los próximos
siete días para los lugares que elijas, y está pensada para que sea
accesible.

QUÉ MUESTRA

- La previsión de 7 días. Al abrir un día ves la temperatura mínima y
  máxima, la sensación térmica, la humedad, el viento con su dirección y
  sus rachas, el índice UV, la precipitación y su probabilidad, las horas
  de amanecer y anochecer con las horas de luz que tiene el día, y la fase
  de la luna con su salida y su puesta.
- La previsión hora a hora del día que quieras.
- Los avisos oficiales de AEMET que haya en vigor para el lugar que
  estás mirando.
- La temperatura medida por la estación de AEMET más cercana, o por la
  que tú elijas, cuando la hay, en vez de una previsión.
- Tus lugares guardados y tu ubicación actual. Puedes buscar cualquier
  sitio por su nombre.
- Tema claro y oscuro, según el que tengas puesto en el teléfono.

WIDGET

Un widget pequeño para la pantalla de inicio con el tiempo de donde estás
o, si no usas la ubicación, del primero de tus lugares: la temperatura,
el cielo, y la mínima y la máxima. Cambia de sitio cuando te mueves. Dice
siempre de qué hora son los datos, y si hay un aviso naranja o rojo, lo
pone primero.

AVISOS

Son opcionales y vienen desactivados:

- Un aviso cuando la temperatura sube o baja de los límites que pongas.
- Un resumen del tiempo a la hora que elijas, con los datos que quieras
  incluir.
- Los avisos oficiales de AEMET de la zona donde estés, desde el nivel
  que elijas: amarillo, naranja o rojo. Puedes silenciar los fenómenos
  que no te afecten -por ejemplo los costeros, si vives tierra adentro-
  y seguirás viéndolos en la pantalla, solo que sin recibir notificaciones.

Los tres te llegan aunque no tengas la app abierta, y del sitio donde
estés.

PRIVACIDAD

No hay registro ni cuentas. No hay publicidad. No hay analítica ni
identificadores de seguimiento, y no se guarda un historial de por dónde
has estado.

Tus lugares y la previsión reciente se quedan en el teléfono. Solo si
activas algún aviso se guardan en el servidor los datos necesarios para
poder enviártelo, y se borran en cuanto lo desactivas. Está explicado
entero en la política de privacidad, también lo que usa el widget.

CÓMO ESTÁ HECHA

EasyWeather la he desarrollado con ayuda de inteligencia artificial.
Prefiero decirlo. Las decisiones sobre qué hace la app y las pruebas con
VoiceOver y TalkBack son mías.

Los datos meteorológicos vienen de Open-Meteo. Los avisos oficiales y
las mediciones de estación son de AEMET (Agencia Estatal de
Meteorología), y solo existen en España.

La app está solo en español.
```

## El resto de la ficha y del contenido de la app

- **Categoría:** Tiempo.
- **Correo de contacto:** el dedicado a las apps, no el personal. No se apunta aquí porque el
  repositorio es público; está en Play Console.
- **Política de privacidad:** https://jmortizsilva.github.io/EasyWeather/
- **Público objetivo:** a partir de 13 años. Con menores de 13 entra la normativa de familias de
  Google, con requisitos que esta app no necesita.
- **Anuncios:** no.
- **Clasificación de contenido:** todo «no» (ni violencia, ni compras, ni contenido de usuarios, ni
  ubicación compartida con otras personas).
