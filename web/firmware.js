/** Shared release format for the publisher and the static editor. */
const Firmware = (() => {
  const TARGET = 'domi-t-display-v1';
  const MAX_SIZE = 0x150000;

  function number(version) {
    if (typeof version !== 'string' || !/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){2}$/.test(version)) return NaN;
    return version.split('.').reduce((n, part) => n * 1000 + Number(part), 0);
  }

  const newer = (available, installed) => number(available) > number(installed);
  const signedText = m => [m.target, m.version, m.size, m.sha256, m.notes].join('\n');

  function validate(m) {
    if (!m || m.target !== TARGET || !Number.isFinite(number(m.version)) ||
        !Number.isInteger(m.size) || m.size < 256 || m.size > MAX_SIZE ||
        typeof m.notes !== 'string' || /[\x00-\x1f]/.test(m.notes) || new TextEncoder().encode(m.notes).length > 240 ||
        typeof m.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(m.sha256) ||
        typeof m.signature !== 'string' || !/^[0-9a-f]{128}$/.test(m.signature))
      throw Error('Los datos de la actualización no son válidos.');
    return m;
  }

  async function verifyImage(m, bytes) {
    validate(m);
    if (bytes.length !== m.size || bytes[0] !== 0xe9 || bytes[12] || bytes[13])
      throw Error('El archivo no corresponde al clip o está incompleto.');
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    if (hex !== m.sha256) throw Error('La descarga está dañada. Vuelve a intentarlo.');
  }

  /** Use elapsed transfer time including retries, counting each committed byte once. */
  function transferEstimate(received, total, elapsedMs) {
    if (received >= total) return '';
    if (!received || elapsedMs < 1000) return 'Midiendo velocidad…';
    const rate = received / elapsedMs;
    const seconds = Math.ceil((total - received) / (1000 * rate));
    const minutes = Math.floor(seconds/60);
    const duration = (minutes ? minutes + ' min ' : '') + seconds%60 + ' s';
    const speed = rate < 0.1 ? Math.round(rate*1000) + ' B/s' : rate.toFixed(1).replace('.',',') + ' kB/s';
    return speed + (seconds === 1 ? ' · Falta aprox. ' : ' · Faltan aprox. ') + duration;
  }

  return { TARGET, MAX_SIZE, number, newer, validate, signedText, verifyImage, transferEstimate };
})();
if (typeof module !== 'undefined') module.exports = Firmware;
