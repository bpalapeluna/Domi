/** GATT transport. Serialize complete exchanges, including all image chunks. */
const ClipBLE = (() => {
  const uuid = n => 'fc6d000' + n + '-1480-47bc-a9ad-be69c301bc62';
  const neededImages = messages => [...new Set(messages.filter(m => m.bg === 'image').map(m => m.image))];
  const word = n => [n & 255, n >> 8];

  /** Reassemble bytes before decoding so accents can straddle pages. */
  async function exchange(write, read, size, data, binary = false, progress) {
    if (!binary && data.length > 20480) throw Error('La configuración es demasiado grande.');
    const start = binary instanceof Uint8Array ? binary : binary ? Uint8Array.of(4) : Uint8Array.of(1, ...word(data.length));
    await write(start);
    for (let i = 0; i < data.length; i += size - 1) {
      const part = data.subarray(i, i + size - 1);
      await write(Uint8Array.of(2, ...part));
      progress?.(Math.round((i + part.length) * 100 / data.length));
    }
    await write(Uint8Array.of(3));
    const bytes = [];
    while (true) {
      const page = await read();
      if (page.length < 2 || page[0] > 1 || bytes.length + page.length > 65536)
        throw Error('Respuesta Bluetooth inválida.');
      bytes.push(...page.subarray(1));
      if (!page[0]) break;
      await write(Uint8Array.of(5, ...word(bytes.length)));
    }
    const result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes)));
    if (result.ok === false) throw Error(result.error || 'El clip rechazó la operación.');
    return result;
  }

  /** Checkpoint each 4 KiB block. The firmware offset must not wrap at 64 KiB. */
  async function sendFirmware(send, write, read, size, release, bytes, progress) {
    try {
      const startReply = await send('otaBegin', release);
      if (startReply.ok !== true) throw Error('El clip no confirmó el inicio de la actualización.');
      for (let offset = 0; offset < bytes.length; offset += 4096) {
        const block = bytes.subarray(offset, offset + 4096);
        const start = Uint8Array.of(6, ...word(offset), ...word(offset >>> 16), ...word(block.length));
        const reply = await exchange(write, read, size, block, start);
        const end = offset + block.length;
        if (reply.ok !== true || reply.received !== end) throw Error('El clip no confirmó el bloque. Vuelve a intentarlo.');
        progress?.(Math.floor(end * 100 / bytes.length));
      }
      const reply = await send('otaEnd');
      if (reply.ok !== true || reply.reboot !== true) throw Error('El clip no confirmó el reinicio.');
      return reply;
    } catch (error) {
      try { await send('otaAbort'); }
      catch (abortError) { console.warn('No se pudo confirmar la cancelación.', abortError); }
      throw error;
    }
  }

  async function connect(disconnected) {
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [uuid(1)] }] });
    device.addEventListener('gattserverdisconnected', disconnected, { once: true });
    try {
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(uuid(1));
      const rx = await service.getCharacteristic(uuid(2));
      const tx = await service.getCharacteristic(uuid(3));
      const write = bytes => rx.writeValueWithResponse(bytes);
      async function read() {
        const end = Date.now() + 10000;
        do {
          const view = await tx.readValue();
          const data = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
          if (data[0] !== 2) return data;
          await new Promise(resolve => setTimeout(resolve, 20));
        } while (Date.now() < end);
        throw Error('El clip tardó demasiado en responder.');
      }
      await write(Uint8Array.of(0));
      const [size] = await read();
      if (!(size >= 20 && size <= 180)) throw Error('Versión de Bluetooth incompatible.');
      const send = (op, body) => exchange(write, read, size, new TextEncoder().encode(JSON.stringify({ op, body })));
      let queue = Promise.resolve();
      function enqueue(task) {
        const result = queue.then(task);
        queue = result.catch(() => undefined); // Caller receives the original rejection.
        return result;
      }
      return {
        close: () => device.gatt.disconnect(),
        command: (op, body) => enqueue(() => send(op, body)),
        install: (release, bytes, progress) => enqueue(() =>
          sendFirmware(send, write, read, size, release, bytes, progress)),
        upload: (name, buffer, progress) => enqueue(async () => {
          const header = new DataView(buffer);
          await send('image', { name, w: header.getUint16(0, true), h: header.getUint16(2, true) });
          return exchange(write, read, size, new Uint8Array(buffer, 4), true, progress);
        }),
      };
    } catch (error) {
      device.gatt.disconnect();
      throw error;
    }
  }
  return { connect, exchange, neededImages, sendFirmware };
})();
if (typeof module !== 'undefined') module.exports = ClipBLE;
