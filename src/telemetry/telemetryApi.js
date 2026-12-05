// Mini API de telemetría con el patrón de Open MCT (src/api/telemetry/TelemetryAPI.js):
// - cada dato se describe con metadatos: clave, nombre, unidad, formato y proveedor;
// - los proveedores se registran con addProvider y dicen qué saben hacer (supportsRequest / supportsSubscribe);
// - las vistas nunca hablan con el proveedor: piden a la API, que busca al proveedor correcto.

export function createTelemetryAPI() {
  const metadata = new Map();
  const requestProviders = [];
  const subscribeProviders = [];

  return {
    // Como un objeto de dominio con telemetry.values en Open MCT.
    define(datum) {
      metadata.set(datum.key, datum);
      return datum;
    },
    get: (key) => metadata.get(key),
    all: () => [...metadata.values()],

    // Como TelemetryAPI.addProvider (TelemetryAPI.js:167): se clasifica según lo que soporte.
    addProvider(provider) {
      if (provider.supportsRequest) requestProviders.unshift(provider);
      if (provider.supportsSubscribe) subscribeProviders.unshift(provider);
    },

    // Historia completa: lista de puntos { sol, value } (como TelemetryAPI.request, :470).
    async request(key, options = {}) {
      const datum = metadata.get(key);
      const provider = requestProviders.find((p) => p.supportsRequest(datum));
      if (!provider) throw new Error(`Ningún proveedor sabe dar "${key}"`);
      return provider.request(datum, options);
    },

    // Tiempo real: llama a callback con cada punto nuevo; devuelve la función para desuscribirse (como :529).
    subscribe(key, callback) {
      const datum = metadata.get(key);
      const provider = subscribeProviders.find((p) => p.supportsSubscribe(datum));
      return provider ? provider.subscribe(datum, callback) : () => {};
    },
  };
}
