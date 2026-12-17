import { requireOptionalNativeModule } from 'expo';

// El widget de la pantalla de inicio de Android. El código nativo está en android/; aquí solo está
// la puerta, tipada. En iOS el widget es otra cosa (targets/widget) y esto no existe: devuelve null.

interface ModuloNativo {
  guardar(json: string): Promise<void>;
  hayWidgetDeUbicacion(): Promise<boolean>;
}

const nativo = requireOptionalNativeModule<ModuloNativo>('WidgetTiempo');

/**
 * Deja al widget los datos de los lugares (el JSON de datosWidget.ts, el mismo que lee el de iOS)
 * y le pide que se vuelva a dibujar.
 */
export async function guardarDatosWidget(json: string): Promise<void> {
  await nativo?.guardar(json);
}

/** Si hay algún widget puesto y enseña la ubicación actual. */
export async function hayWidgetDeUbicacion(): Promise<boolean> {
  return (await nativo?.hayWidgetDeUbicacion()) ?? false;
}
