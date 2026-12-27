(function () {
  'use strict';

  let storage;
  let activeTopic = null;
  let activeStoryType = 'gombaFlow';
  const mapFor = (state, storyType = activeStoryType) => storyType === 'freezWithMe' ? state.freezWithMeTopics || {} : state.topics;
  let fileInput;
  let exchangeInput;
  let actionQueue = Promise.resolve();
  let updateInProgress = false;
  const updatedKey = 'gombaflow-pwa-updated';

  function setSaveStatus(message) {
    document.getElementById('saveStatus').textContent = message;
  }

  async function saveLocally(write) {
    setSaveStatus('Mentés…');
    try {
      await write();
      setSaveStatus('Mentve');
    } catch (error) {
      setSaveStatus('Mentési hiba');
      throw error;
    }
  }

  function topicState(state, topicId, storyType = activeStoryType) {
    const topic = mapFor(state, storyType)[topicId];
    if (!topic) throw new Error('A kiválasztott script már nem található.');
    return {
      topicId,
      partId: topic.last_part_id,
      recorded: topic.recorded,
      preferences: state.preferences,
      topics: libraryTopics(state),
    };
  }

  async function openTopic(topicId, storyType = 'gombaFlow') {
    const state = await storage.read();
    const topic = mapFor(state, storyType)[topicId];
    if (!topic) throw new Error('A kiválasztott script már nem található.');
    const parsed = core.parseScript(topic.markdown);
    await saveLocally(() => storage.setLastPart(topicId, topic.last_part_id ?? parsed.parts[0].id, storyType));
    activeTopic = topicId;
    activeStoryType = storyType;
    setSaveStatus('Mentve');
    window.viewerOpen(topic.markdown, topicState(state, topicId));
    document.getElementById('exportChecksBtn').disabled = false;
    document.getElementById('importChecksBtn').disabled = false;
  }

  async function openLibrary() {
    const state = await storage.read();
    activeTopic = null;
    window.viewerShowLibrary({ topics: libraryTopics(state) });
    document.getElementById('exportChecksBtn').disabled = true;
    document.getElementById('importChecksBtn').disabled = true;
  }

  async function handleFile(file) {
    const markdown = await file.text();
    const parsed = core.parseScript(markdown);
    await saveLocally(() => storage.saveTopic({
      topicId: parsed.topicId,
      storyType: parsed.storyType,
      markdown,
      partIds: parsed.parts.map(part => String(part.id)),
    }));
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    await openTopic(parsed.topicId, parsed.storyType);
  }

  function chooseFile() {
    fileInput.value = '';
    fileInput.click();
  }

  async function applyAction(action) {
    switch (action.type) {
      case 'open-md':
        chooseFile();
        return { ok: true };
      case 'record':
        await saveLocally(() => storage.setRecorded(action.topicId, String(action.id), action.value, action.storyType));
        break;
      case 'import-recorded':
        await saveLocally(() => storage.mergeRecorded(action.topicId, action.recorded, action.storyType));
        break;
      case 'cursor':
        await saveLocally(() => storage.setLastPart(action.topicId, String(action.id), action.storyType));
        break;
      case 'preferences':
        await saveLocally(() => storage.savePreferences(action.value));
        break;
      case 'delete': {
        if (!window.confirm(`Törlöd a(z) ${action.topicId} scriptet és a hozzá tartozó pipákat?`)) return { ok: true };
        await saveLocally(() => storage.deleteTopic(action.topicId, action.storyType));
        await openLibrary();
        break;
      }
      case 'open-topic':
        await openTopic(action.topicId, action.storyType);
        break;
      default:
        throw new Error('Ismeretlen offline könyvtárművelet.');
    }
    return { ok: true, state: await storage.read() };
  }

  function send(action) {
    const pending = actionQueue.then(() => applyAction(action));
    actionQueue = pending.catch(() => {});
    return pending;
  }

  function prepareOfflineProgram() {
    const offlineStatus = document.getElementById('offlineStatus');
    const updateStatus = document.getElementById('updateStatus');
    const updateBtn = document.getElementById('updateBtn');
    const worker = navigator.serviceWorker;
    if (!worker || !window.isSecureContext) {
      offlineStatus.textContent = 'Nincs offline mód';
      updateStatus.textContent = 'Frissítés nem érhető el';
      updateBtn.disabled = true;
      return;
    }
    updateBtn.hidden = false;
    updateBtn.onclick = requestUpdate;
    if (sessionStorage.getItem(updatedKey)) {
      sessionStorage.removeItem(updatedKey);
      updateStatus.textContent = 'Frissült';
    }

    const preparationTimeout = setTimeout(() => finishPreparation(), 15000);
    function finishPreparation() {
      clearTimeout(preparationTimeout);
      offlineStatus.textContent = worker.controller
        ? 'Offline kész'
        : 'Offline hiba';
    }

    worker.addEventListener('controllerchange', finishPreparation);
    if (worker.controller) finishPreparation();
    worker.register('/sw.js', { updateViaCache: 'none' }).then(registration => {
      const showAvailability = () => {
        updateBtn.classList.toggle('updateAvailable', Boolean(registration.waiting));
      };
      const watchInstallation = () => {
        const installing = registration.installing;
        installing?.addEventListener('statechange', () => {
          showAvailability();
          if (installing.state === 'redundant') finishPreparation();
        });
        showAvailability();
      };
      registration.addEventListener('updatefound', watchInstallation);
      worker.addEventListener('controllerchange', showAvailability);
      watchInstallation();
      registration.update().catch(() => {});
    }).catch(finishPreparation);
  }

  function waitForWorkerEvent(target, event, isReady, signal) {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (target.state === 'redundant') reject(new Error('A frissítés telepítése sikertelen.'));
        else if (isReady()) resolve();
        else return;
        target.removeEventListener(event, check);
      };
      target.addEventListener(event, check, { signal });
      check();
    });
  }

  async function requestUpdate() {
    if (updateInProgress) return;
    const updateBtn = document.getElementById('updateBtn');
    const updateStatus = document.getElementById('updateStatus');
    const serviceWorker = navigator.serviceWorker;
    let registration;
    let errorMessage = 'A helyi szerver nem érhető el.';
    updateInProgress = true;
    updateBtn.disabled = true;
    updateStatus.textContent = 'Ellenőrzés…';

    const controller = new AbortController();
    const { signal } = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      await Promise.race([
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })),
        (async () => {
          const response = await fetch('/sw.js?update-check=' + Date.now(), {
            cache: 'no-store', redirect: 'error', signal,
          });
          if (!response.ok || !response.headers.get('content-type')?.includes('javascript')) {
            throw new Error(errorMessage);
          }
          errorMessage = 'Frissítési hiba';
          registration = await serviceWorker.getRegistration()
            || await serviceWorker.register('/sw.js', { updateViaCache: 'none' });

          let nextWorker = registration.installing || registration.waiting;
          if (!nextWorker) {
            await registration.update();
            nextWorker = registration.installing || registration.waiting;
          }
          signal.throwIfAborted();
          if (!nextWorker) {
            updateStatus.textContent = 'Már friss';
            return;
          }

          updateStatus.textContent = 'Frissítés…';
          await waitForWorkerEvent(nextWorker, 'statechange', () => nextWorker.state !== 'installing', signal);
          await actionQueue;
          signal.throwIfAborted();
          const activated = waitForWorkerEvent(serviceWorker, 'controllerchange', () => serviceWorker.controller === nextWorker, signal);
          if (nextWorker.state === 'installed') nextWorker.postMessage({ type: 'SKIP_WAITING' });
          await activated;
          signal.throwIfAborted();
          sessionStorage.setItem(updatedKey, '1');
          window.location.reload();
        })(),
      ]);
    } catch (error) {
      updateStatus.textContent = errorMessage;
    } finally {
      clearTimeout(timeout);
      controller.abort();
      updateBtn.classList.toggle('updateAvailable', Boolean(registration?.waiting));
      updateBtn.disabled = false;
      updateInProgress = false;
    }
  }

  async function start() {
    prepareOfflineProgram();
    storage = await window.GombaFlowStorage.open();
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.md,text/markdown,text/plain';
    fileInput.id = 'scriptFile';
    fileInput.style.position = 'fixed';
    fileInput.style.left = '-10000px';
    fileInput.style.width = '1px';
    fileInput.style.height = '1px';
    fileInput.style.opacity = '0';
    document.body.appendChild(fileInput);
    exchangeInput = document.createElement('input');
    exchangeInput.type = 'file';
    exchangeInput.accept = 'application/json,.json';
    exchangeInput.id = 'checkmarkFile';
    exchangeInput.style.position = 'fixed';
    exchangeInput.style.left = '-10000px';
    document.body.appendChild(exchangeInput);
    const showLibrary = window.viewerShowLibrary;
    window.viewerShowLibrary = view => {
      activeTopic = null;
      document.getElementById('exportChecksBtn').disabled = true;
      document.getElementById('importChecksBtn').disabled = true;
      return showLibrary(view);
    };
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const pending = actionQueue.then(() => handleFile(file));
        actionQueue = pending.catch(() => {});
        await pending;
      }
      catch (error) { window.viewerShowError(error); }
    });
    exchangeInput.addEventListener('change', async () => {
      const file = exchangeInput.files?.[0];
      exchangeInput.value = '';
      if (!file || !activeTopic) return;
      const topicId = activeTopic;
      const storyType = activeStoryType;
      try {
        const state = await storage.read();
        const topic = mapFor(state, storyType)[topicId];
        if (!topic) throw new Error('A kiválasztott script már nem található.');
        const parsed = core.parseScript(topic.markdown);
        const payload = window.GombaFlowProgress.validateImport(JSON.parse(await file.text()), {
          topicId, storyType, partIds: parsed.parts.map(part => String(part.id)),
        });
        if (!window.confirm(`Az export készült: ${payload.exported_at}. Hozzáadod a pipákat? A már felvett részek pipája nem törlődik.`)) return;
        await send({ type: 'import-recorded', topicId, storyType, recorded: payload.recorded });
        if (activeTopic === topicId && activeStoryType === storyType) await openTopic(topicId, storyType);
      } catch (error) { window.viewerShowError(error); }
    });
    window.viewerHost = { send };
    document.getElementById('exportChecksBtn').onclick = async () => {
      if (!activeTopic) return;
      const topicId = activeTopic;
      const storyType = activeStoryType;
      try {
        const state = await storage.read();
        const topic = mapFor(state, storyType)[topicId];
        if (!topic) throw new Error('A kiválasztott script már nem található.');
        const parsed = core.parseScript(topic.markdown);
        const payload = window.GombaFlowProgress.createExport({
          topicId, storyType, partIds: parsed.parts.map(part => String(part.id)), recorded: topic.recorded,
        });
        const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${topicId}-${payload.exported_at.replace(/[:.]/g, '-')}.json`;
        link.click();
        URL.revokeObjectURL(url);
      } catch (error) { window.viewerShowError(error); }
    };
    document.getElementById('importChecksBtn').onclick = () => { if (activeTopic) exchangeInput.click(); };
    window.addEventListener('focus', async () => {
      try {
        const state = await storage.read();
        if (activeTopic && mapFor(state)[activeTopic]) window.viewerOpen(mapFor(state)[activeTopic].markdown, topicState(state, activeTopic));
        else if (!activeTopic) window.viewerShowLibrary({ topics: libraryTopics(state) });
      } catch (error) { window.viewerShowError(error); }
    });
    const state = await storage.read();
    if (state.last_story_type === 'freezWithMe' && state.last_freezWithMe_topic_id) await openTopic(state.last_freezWithMe_topic_id, 'freezWithMe');
    else if (state.last_topic_id) await openTopic(state.last_topic_id);
    else await openLibrary();
  }

  start().catch(window.viewerShowError);
})();
