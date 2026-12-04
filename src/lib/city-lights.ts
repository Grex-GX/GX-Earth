// Compact, population-weighted city geometry decoded without React or WebGL.

export type CityLightData = {
  positions: Float32Array;
  weights: Float32Array;
  phases: Float32Array;
  count: number;
};

const CITY_LIGHT_MAGIC = 0x33_43_58_47;
const HEADER_BYTES = 8;
const FLOATS_PER_CITY = 5;

export function decodeCityLights(buffer: ArrayBuffer): CityLightData {
  if (buffer.byteLength < HEADER_BYTES) {
    throw new Error("Truncated city-light header");
  }
  const header = new DataView(buffer);
  if (header.getUint32(0, true) !== CITY_LIGHT_MAGIC) {
    throw new Error("Invalid city-light header");
  }
  const count = header.getUint32(4, true);
  if (count === 0) {
    throw new Error("City-light dataset is empty");
  }
  const expectedBytes = HEADER_BYTES + count * FLOATS_PER_CITY * Float32Array.BYTES_PER_ELEMENT;
  if (buffer.byteLength < expectedBytes) {
    throw new Error("Truncated city-light data");
  }
  if (buffer.byteLength !== expectedBytes) {
    throw new Error("Unexpected city-light data length");
  }
  const source = new Float32Array(buffer, HEADER_BYTES, count * FLOATS_PER_CITY);
  const positions = new Float32Array(count * 3);
  const weights = new Float32Array(count);
  const phases = new Float32Array(count);
  for (let index = 0; index < count; index++) {
    const sourceOffset = index * FLOATS_PER_CITY;
    const positionOffset = index * 3;
    positions[positionOffset] = source[sourceOffset] ?? 0;
    positions[positionOffset + 1] = source[sourceOffset + 1] ?? 0;
    positions[positionOffset + 2] = source[sourceOffset + 2] ?? 0;
    weights[index] = source[sourceOffset + 3] ?? 0;
    phases[index] = source[sourceOffset + 4] ?? 0;
  }
  return { positions, weights, phases, count };
}
