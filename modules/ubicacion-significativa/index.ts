import { requireOptionalNativeModule } from 'expo';

// Seguimiento de ubicacion en segundo plano: en iOS, por cambios significativos (ios/); en Android,
// ubicaciones de poco consumo cada 1,5 km (android/). Aqui solo esta la puerta, tipada.
//
// `requireOptionalNativeModule` y no `requireNativeModule`: en la web y en cualquier build que no
// lleve el modulo compilado, esto devuelve null en vez de reventar al importar. Toda la app pasa
// por aqui al sincronizar los avisos, asi que un fallo aqui se llevaria por delante los avisos
// enteros.

interface ModuloNativo {
  configurar(url: string, appKey: string, token: string): Promise<void>;
  empezar(): Promise<void>;
  parar(): Promise<void>;
  paraElWidget(encendido: boolean): Promise<void>;
  estaActivo(): Promise<boolean>;
  /** Solo en Android: el iOS no lo tiene, y por eso es opcional. */
  nombreOpcionSiempre?(): string | null;
}

const nativo = requireOptionalNativeModule<ModuloNativo>('UbicacionSignificativa');

/** True si esta build lleva el modulo compilado. Sin el, la app funciona sin seguimiento. */
export const hayModuloDeUbicacion = nativo != null;

/**
 * Enciende el seguimiento y le dice a donde reportar.
 *
 * Hay que llamarlo con la app abierta y cada vez que cambie algo (el token de push se renueva al
 * reinstalar): lo que se le pasa aqui es lo que usara luego, ya sin JavaScript, cuando iOS lo
 * despierte con la app cerrada.
 */
export async function empezarSeguimiento(
  url: string,
  appKey: string,
  token: string,
): Promise<void> {
  if (!nativo) {
    return;
  }
  await nativo.configurar(url, appKey, token);
  await nativo.empezar();
}

export async function pararSeguimiento(): Promise<void> {
  await nativo?.parar();
}

/**
 * Enciende o apaga el seguimiento para el widget de «Mi ubicación», con o sin avisos. Con él, el
 * widget cambia de sitio al moverte en vez de esperar a su refresco. La posición no sale del
 * teléfono: al servidor solo se reporta con `empezarSeguimiento`.
 */
export async function seguimientoParaWidget(encendido: boolean): Promise<void> {
  await nativo?.paraElWidget(encendido);
}

/** Si el seguimiento esta encendido de verdad, para poder enseñarlo en vez de suponerlo. */
export async function seguimientoActivo(): Promise<boolean> {
  return (await nativo?.estaActivo()) ?? false;
}

/**
 * Cómo llama este teléfono Android a la opción de ubicación en segundo plano, o `undefined` si no
 * lo dice (Android 10, iOS, o una build sin el módulo). Los textos que mandan a elegirla usan este
 * nombre: con uno fijo, en un Pixel con Android 15 se pedía «Permitir todo el tiempo» y la opción
 * se llama «Permitir siempre».
 */
export function nombreOpcionSiempre(): string | undefined {
  try {
    return nativo?.nombreOpcionSiempre?.() || undefined;
  } catch {
    return undefined;
  }
}
