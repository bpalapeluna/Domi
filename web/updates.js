/** Same-origin update notice. Only a user click can start a transfer. */
(() => {
  const { h, state } = D;
  const panel = D.$('#update');
  let generation = 0, dismissed = '', pending = '', busy = false;

  function show(title, detail, ...items) {
    panel.replaceChildren(h('div', {class:'release'},
      h('img', {src:'rocco.png', alt:''}),
      h('div', {}, h('h2', {}, title), h('p', {class:'hint'}, detail))), ...items.filter(Boolean));
    panel.hidden = false;
  }

  const button = (label, onclick, secondary = false) =>
    h('button', {type:'button', class: secondary ? 'btn ghost' : 'btn', onclick}, label);

  function reconnect(title, detail) {
    show(title, detail, button('Entendido', () => { panel.hidden=true; }, true));
  }

  function offer(release, message) {
    const later = () => { dismissed = release.version; panel.hidden = true; };
    const actions = h('div', {class:'row'},
      button('Más tarde', later, true),
      button(message ? 'Reintentar' : 'Actualizar', () => install(release)));
    show(message ? 'Actualización pendiente' : '¡Hay novedades para tu clip!',
      'Versión ' + state.status.version + ' → ' + release.version,
      message || release.notes ? h('p', {}, message || release.notes) : null, actions);
  }

  async function request(file, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch('firmware/' + file, {cache:'no-store', redirect:'error', signal:controller.signal});
      if (!response.ok) throw Error('No se pudo descargar la actualización. Revisa tu conexión.');
      if (file === 'latest.json') return Firmware.validate(await response.json());
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (error.name === 'AbortError' || error instanceof TypeError || error instanceof SyntaxError)
        throw Error('No se pudo consultar la actualización. Vuelve a intentarlo.');
      throw error;
    } finally { clearTimeout(timer); }
  }

  async function download(release) {
    const bytes = await request('firmware.bin?v=' + release.sha256, 60000);
    await Firmware.verifyImage(release, bytes);
    return bytes;
  }

  function lock(value) {
    busy = value;
    for (const selector of ['#desk', '#editor', '#offline', '#retry'])
      D.$(selector).inert = value;
  }

  /** Keep the page in the foreground and restore controls on every error path. */
  async function transfer(release) {
    const bar = h('progress', {max:100, value:0, 'aria-label':'Progreso de la actualización'});
    const label = h('p', {}, 'Descargando y verificando…');
    const estimate = h('p', {class:'hint', hidden:true});
    show('Actualizando a ' + release.version, 'Mantén esta página abierta y el clip cerca.', bar, label, estimate);
    let wake, started;
    try {
      if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen').catch(() => null);
      await D.installRelease(release, () => download(release), (percent, stats) => {
        const now = performance.now();
        started ??= now;
        bar.value = percent;
        const mode = stats?.fast ? 'Envío rápido' : 'Envío compatible';
        label.textContent = percent === 100 ? 'Verificando en el clip…' : mode + ' · ' + percent + '%';
        estimate.hidden = percent === 100 || !stats;
        if (!estimate.hidden)
          estimate.textContent = Firmware.transferEstimate(stats.received,release.size,now-started);
      });
    } finally {
      if (wake) await wake.release().catch(err => console.warn('No se pudo liberar la pantalla.', err));
    }
  }

  async function install(release) {
    if (busy || !state.online) return;
    if (D.saving) return D.toast('Espera a que se guarden los cambios.');
    const id = generation;
    const low = !state.status.usb && state.status.batPct < 30;
    const question = (low ? 'La batería está baja. Conecta el clip al cargador antes de seguir. ' : '') +
      '¿Instalar la versión ' + release.version + '? El clip se reiniciará al terminar.';
    if (!await D.ask(question,'Instalar') || id !== generation || !state.online) return;
    lock(true);
    try {
      await transfer(release);
      pending = release.version;
      reconnect('Actualización enviada', 'El clip se reiniciará. Cuando vuelva Rocco, conéctalo otra vez para confirmar la versión.');
    } catch (error) {
      D.support?.metric('update-error');
      if (state.online) offer(release, error.message || 'No se pudo actualizar el clip.');
      else reconnect('Se interrumpió la conexión', 'Vuelve a conectar el clip para comprobar la versión y reintentar si hace falta.');
    } finally { lock(false); }
  }

  D.checkUpdate = async (manual = false) => {
    if (!state.online || busy || D.saving || pending) return;
    const id = ++generation;
    try {
      const release = await request('latest.json', 12000);
      if (id !== generation || !state.online || busy) return;
      const status = state.status;
      if (!Firmware.newer(release.version, status.version)) {
        panel.hidden = true;
        if (manual) D.toast('Tu clip está al día.');
        return;
      }
      if (!manual && dismissed === release.version) return;
      if (status.ota !== 1)
        show('Primera actualización por USB', 'Este clip todavía necesita una instalación por cable para poder actualizarse por Bluetooth.');
      else offer(release);
      if (manual) panel.scrollIntoView({block:'center'});
    } catch (error) {
      if (id === generation && state.online) D.toast(error.message, 'err');
    }
  };

  D.on('offline', () => {
    ++generation;
    if (!pending && !busy) panel.hidden = true;
  });
  D.on('workspace', () => { panel.hidden = true; });
  D.on('online', () => {
    panel.hidden = true;
    dismissed = '';
    if (pending) {
      const current = state.status.version;
      D.toast(current === pending ? '¡Clip actualizado a ' + current + '!' : 'Versión instalada: ' + current);
      pending = '';
    }
    D.checkUpdate();
  });
  setInterval(() => { if (!document.hidden && panel.hidden) D.checkUpdate(); }, 300000);
})();
