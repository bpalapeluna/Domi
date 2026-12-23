/** GATT transport. Serialize complete exchanges, including all image chunks. */
const ClipBLE = (() => {
  const uuid = n => 'fc6d000' + n + '-1480-47bc-a9ad-be69c301bc62';
  const neededImages = messages => [...new Set(messages.filter(m => m.bg === 'image').map(m => m.image))];
  const word = n => [n & 255, n >> 8];
  const dword = n => [...word(n), ...word(n >>> 16)];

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
    return response(write,read);
  }

  async function response(write,read) {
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

  /** CRC-32/ISO-HDLC for early block retransmission. The clip verifies the signed image separately. */
  function checksum(bytes) {
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit=0; bit<8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (~crc) >>> 0;
  }

  /** Serialize Web Bluetooth calls locally. Periodic acknowledged writes bound the OS queue. */
  async function burst(link, offset, block) {
    const {size,write,read,quick} = link;
    let queued = 0;
    for (let i=0; i<block.length; i+=size-5) {
      const data = Uint8Array.of(7,...dword(offset+i),...block.subarray(i,i+size-5));
      if (queued === link.window) {
        await write(data);
        queued = 0;
        continue;
      }
      try {
        await quick(data);
        queued++;
      } catch (error) {
        // Seal the partial block first so the receiver can explicitly discard or confirm it.
        console.warn('Se usará el envío compatible.',error);
        link.window = 0;
        break;
      }
    }
    await write(Uint8Array.of(8,...dword(offset),...dword(checksum(block))));
    const reply = await response(write,read);
    if (reply.end === offset + block.length) return true;
    if (reply.retry !== offset) throw Error('El clip devolvió una posición de actualización inesperada.');
    link.window = link.window > 6 ? link.window/2 : 0;
    return false;
  }

  async function sendBlock(link,offset,block) {
    // Retry only on an explicit uncommitted checkpoint. After 24, 12 and 6, fall back.
    while (link.window) {
      if (await burst(link,offset,block)) return;
    }
    const start = Uint8Array.of(6,...dword(offset),...word(block.length));
    const reply = await exchange(link.write,link.read,link.size,block,start);
    if (reply.ok !== true || reply.received !== offset+block.length)
      throw Error('El clip no confirmó el bloque. Vuelve a intentarlo.');
  }

  /** Negotiate per session. Existing receivers continue to use acknowledged writes. */
  async function sendFirmware(send, write, read, size, release, bytes, progress, quick) {
    try {
      const startReply = await send('otaBegin', release);
      if (startReply.ok !== true) throw Error('El clip no confirmó el inicio de la actualización.');
      const link = {write,read,quick,size,window:startReply.fast === 1 && quick ? 24 : 0};
      const report = received => progress?.(Math.floor(received*100/bytes.length),
        {received,size,fast:link.window>0});
      report(0);
      for (let offset = 0; offset < bytes.length; offset += 4096) {
        const block = bytes.subarray(offset, offset + 4096);
        await sendBlock(link,offset,block);
        report(offset + block.length);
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
      const quick = rx.properties?.writeWithoutResponse && typeof rx.writeValueWithoutResponse === 'function'
        ? bytes => rx.writeValueWithoutResponse(bytes) : null;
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
      async function packetBudget() {
        await write(Uint8Array.of(0));
        const [budget] = await read();
        if (!(budget >= 20 && budget <= 180)) throw Error('Versión de Bluetooth incompatible.');
        return budget;
      }
      let size = await packetBudget();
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
        install: (release, bytes, progress) => enqueue(async () => {
          // The first exchange can precede the central's ATT MTU negotiation.
          if (size < 180) size = await packetBudget();
          return sendFirmware(send,write,read,size,release,bytes,progress,quick);
        }),
        upload: (name, buffer, progress) => enqueue(async () => {
          const header = new DataView(buffer);
          if (header.getUint32(0) >>> 8 === 0x444741) { // DGA1 or DGA2
            await send('animation', {name, bytes:buffer.byteLength});
            return exchange(write, read, size, new Uint8Array(buffer), true, progress);
          }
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
