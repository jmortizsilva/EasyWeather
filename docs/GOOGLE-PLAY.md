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
