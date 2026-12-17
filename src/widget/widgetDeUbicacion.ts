// Si hay puesto un widget que enseña la ubicación actual. En iOS lo apunta el propio widget en el
// App Group cada vez que se dibuja con ella (targets/widget/Widget.swift); en Android se le pregunta
// al sistema (modules/widget-tiempo).

import { ExtensionStorage } from '@bacons/apple-targets';
import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { hayWidgetDeUbicacion as hayWidgetAndroid } from '../../modules/widget-tiempo';

/** La misma clave que `claveWidgetUbicacion` en targets/widget/Widget.swift. */
const CLAVE_IOS = 'widgetUbicacion';

export async function hayWidgetDeUbicacion(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') return await hayWidgetAndroid();
    const id = Application.applicationId;
    if (Platform.OS !== 'ios' || !id) return false;
    return new ExtensionStorage(`group.${id}`).get(CLAVE_IOS) != null;
  } catch {
    return false;
  }
}
