const { withGradleProperties } = require('expo/config-plugins');

// Más memoria para Gradle al compilar Android.
//
// POR QUÉ. La plantilla de Expo deja `-Xmx2048m -XX:MaxMetaspaceSize=512m`, y la primera compilación
// en el Mac (2026-11-21) murió con «OutOfMemoryError: Metaspace» procesando expo-updates: el demonio
// se quedó colgado sin terminar ni fallar. Va en un plugin porque `prebuild --clean` rehace
// android/gradle.properties, y así vale también en las compilaciones de EAS.
const MEMORIA = '-Xmx4096m -XX:MaxMetaspaceSize=1024m';

function conMemoria(propiedades) {
  const resto = propiedades.filter(
    (p) => !(p.type === 'property' && p.key === 'org.gradle.jvmargs'),
  );
  return [...resto, { type: 'property', key: 'org.gradle.jvmargs', value: MEMORIA }];
}

module.exports = (config) =>
  withGradleProperties(config, (c) => {
    c.modResults = conMemoria(c.modResults);
    return c;
  });
module.exports.conMemoria = conMemoria;
