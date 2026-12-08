(function (global) {
  'use strict';

  const databaseName = 'gombaflow-viewer';
  const databaseVersion = 1;
  const stateKey = 'state';

  function initialState() {
    return {
      schema_version: 1,
      topics: {},
      preferences: {
        chapter: 'all',
        clip: 'all',
        location: 'all',
        status: 'not-recorded',
        search: '',
        types: { narration: true, screen: true, note: true },
        topCollapsed: false,
        bottomCollapsed: false,
      },
      last_topic_id: null,
    };
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function topicMap(state, storyType = 'gombaFlow') {
    if (!['gombaFlow', 'freezWithMe'].includes(storyType)) throw new Error('Érvénytelen scripttípus.');
    return storyType === 'freezWithMe' ? (state.freezWithMeTopics ||= {}) : state.topics;
  }

  function validPart(id, storyType) {
    return (storyType === 'freezWithMe' ? /^\d{3}-\d{3}-\d{3}$/ : /^[1-9]\d*$/).test(String(id));
  }

  function validateState(state) {
    if (!isObject(state) || state.schema_version !== 1 || !isObject(state.topics) ||
        !isObject(state.preferences) || !(state.last_topic_id === null || typeof state.last_topic_id === 'string')) {
      throw new Error('Az offline könyvtár adatformátuma nem támogatott.');
    }
    const preferences = state.preferences;
    if (typeof preferences.chapter !== 'string' || typeof preferences.clip !== 'string' ||
        typeof preferences.location !== 'string' || !['all', 'recorded', 'not-recorded'].includes(preferences.status) ||
        typeof preferences.search !== 'string' || !isObject(preferences.types) ||
        ['narration', 'screen', 'note'].some(key => typeof preferences.types[key] !== 'boolean') ||
        typeof preferences.topCollapsed !== 'boolean' || typeof preferences.bottomCollapsed !== 'boolean') {
      throw new Error('Az offline könyvtár beállításai érvénytelenek.');
    }
    if (state.freezWithMeTopics !== undefined && !isObject(state.freezWithMeTopics)) throw new Error('Érvénytelen scriptkönyvtár.');
    if (state.last_story_type !== undefined && !['gombaFlow', 'freezWithMe'].includes(state.last_story_type)) throw new Error('Érvénytelen scripttípus.');
    for (const storyType of ['gombaFlow', 'freezWithMe']) {
      for (const [topicId, topic] of Object.entries(storyType === 'gombaFlow' ? state.topics : state.freezWithMeTopics || {})) {
        if (!topicId || !isObject(topic) || typeof topic.markdown !== 'string' || !isObject(topic.recorded) ||
            !(topic.last_part_id === null || validPart(topic.last_part_id, storyType)) ||
            (topic.storyType !== undefined ? topic.storyType : 'gombaFlow') !== storyType ||
            Object.entries(topic.recorded).some(([id, value]) => !validPart(id, storyType) || typeof value !== 'boolean')) {
          throw new Error('Az offline könyvtár egyik témája érvénytelen.');
        }
      }
    }
    if (state.last_freezWithMe_topic_id != null && !Object.hasOwn(state.freezWithMeTopics || {}, state.last_freezWithMe_topic_id)) throw new Error('Az offline könyvtár utolsó témája hiányzik.');
    if (state.last_topic_id !== null && !Object.hasOwn(state.topics, state.last_topic_id)) {
      throw new Error('Az offline könyvtár utolsó témája hiányzik.');
    }
    return state;
  }

  function open() {
    return new Promise((resolve, reject) => {
      const request = global.indexedDB.open(databaseName, databaseVersion);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('library')) {
          request.result.createObjectStore('library');
        }
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Az offline könyvtár másik lapon van megnyitva.'));
      request.onsuccess = () => resolve(createStorage(request.result));
    });
  }

  function createStorage(database) {
    function transact(update) {
      return new Promise((resolve, reject) => {
        const transaction = database.transaction('library', 'readwrite');
        const store = transaction.objectStore('library');
        let result;
        const request = store.get(stateKey);
        request.onsuccess = () => {
          try {
            const state = request.result ? validateState(request.result) : initialState();
            result = update(state);
            store.put(state, stateKey);
          } catch (error) {
            transaction.abort();
            reject(error);
          }
        };
        request.onerror = () => transaction.abort();
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(transaction.error || new Error('Az offline mentés megszakadt.'));
        transaction.onerror = () => reject(transaction.error || new Error('Az offline mentés nem sikerült.'));
      });
    }

    return {
      read() {
        return new Promise((resolve, reject) => {
          const transaction = database.transaction('library', 'readonly');
          const request = transaction.objectStore('library').get(stateKey);
          let state;
          request.onsuccess = () => {
            try { state = request.result ? validateState(request.result) : initialState(); }
            catch (error) { reject(error); transaction.abort(); }
          };
          request.onerror = () => reject(request.error);
          transaction.oncomplete = () => resolve(state);
          transaction.onabort = () => reject(transaction.error || new Error('Az offline könyvtár nem olvasható.'));
        });
      },

      saveTopic({ topicId, storyType = 'gombaFlow', markdown, partIds }) {
        return transact(state => {
          const map = topicMap(state, storyType);
          if (typeof topicId !== 'string' || !topicId || Object.hasOwn(Object.prototype, topicId) || topicId === 'prototype' ||
              typeof markdown !== 'string' || !Array.isArray(partIds) ||
              partIds.some(id => !validPart(id, storyType)) || new Set(partIds.map(String)).size !== partIds.length) {
            throw new Error('A script adatai érvénytelenek.');
          }
          const previous = map[topicId];
          const recorded = { ...(previous?.recorded || {}) };
          for (const id of partIds) {
            const key = String(id);
            if (!Object.hasOwn(recorded, key)) recorded[key] = false;
          }
          map[topicId] = {
            storyType,
            markdown,
            recorded,
            last_part_id: previous?.last_part_id ?? null,
          };
          state[storyType === 'freezWithMe' ? 'last_freezWithMe_topic_id' : 'last_topic_id'] = topicId;
          state.last_story_type = storyType;
          return state;
        });
      },

      setRecorded(topicId, id, value, storyType = 'gombaFlow') {
        return transact(state => {
          const topic = topicMap(state, storyType)[topicId];
          if (!topic || !Object.hasOwn(topic.recorded, String(id)) || typeof value !== 'boolean') {
            throw new Error('A felvételi állapot nem menthető.');
          }
          topic.recorded[String(id)] = value;
          return state;
        });
      },

      mergeRecorded(topicId, incoming, storyType = 'gombaFlow') {
        return transact(state => {
          const topic = topicMap(state, storyType)[topicId];
          if (!topic || !isObject(incoming) || Object.entries(incoming).some(([id, value]) =>
            !Object.hasOwn(topic.recorded, id) || typeof value !== 'boolean')) {
            throw new Error('A pipák importálása nem sikerült.');
          }
          for (const [id, value] of Object.entries(incoming)) topic.recorded[id] = topic.recorded[id] === true || value === true;
          return state;
        });
      },

      setLastPart(topicId, id, storyType = 'gombaFlow') {
        return transact(state => {
          const topic = topicMap(state, storyType)[topicId];
          if (!topic || !Object.hasOwn(topic.recorded, String(id)) || !validPart(id, storyType)) {
            throw new Error('A felvételi pozíció nem menthető.');
          }
          topic.last_part_id = String(id);
          state[storyType === 'freezWithMe' ? 'last_freezWithMe_topic_id' : 'last_topic_id'] = topicId;
          state.last_story_type = storyType;
          return state;
        });
      },

      savePreferences(preferences) {
        return transact(state => {
          if (!isObject(preferences)) throw new Error('A beállítások érvénytelenek.');
          state.preferences = {
            ...state.preferences,
            ...preferences,
            types: { ...state.preferences.types, ...(preferences.types || {}) },
          };
          return state;
        });
      },

      deleteTopic(topicId, storyType = 'gombaFlow') {
        return transact(state => {
          delete topicMap(state, storyType)[topicId];
          const lastKey = storyType === 'freezWithMe' ? 'last_freezWithMe_topic_id' : 'last_topic_id';
          if (state[lastKey] === topicId) state[lastKey] = null;
          return state;
        });
      },

      close() {
        database.close();
      },
    };
  }

  global.GombaFlowStorage = { open };
})(window);
