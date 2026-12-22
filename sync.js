// Cross-device settings sync: a tiny last-write-wins store. Each key (pins, saved places, ...) is {v: value, t: ms timestamp};
// a device sends the keys it changed and gets back the merged whole. Persisted to data/sync.json.
const path = require('path');
const { readJson, writeJson } = require('./jsonfile');

const FILE = path.join(__dirname, 'data', 'sync.json');
const KEYS = ['pins', 'routePins', 'saved', 'recents', 'shownRoutes', 'stopAlerts', 'stopSort', 'seenAlerts', 'commutes', 'accessible', 'routeAlerts', 'quietHours'];

module.exports = function createSync(file = FILE) {
  const state = readJson(file, {});
  return {
    // merge incoming {key: {v, t}} (newer t wins) and return everything
    merge(incoming = {}) {
      let changed = false;
      for (const k of KEYS) {
        const c = incoming[k];
        if (c && typeof c.t === 'number' && 'v' in c && c.t > (state[k]?.t || 0)) { state[k] = { v: c.v, t: c.t }; changed = true; }
      }
      if (changed) writeJson(file, state);
      return state;
    },
    // current value of one key (undefined if never set): the server reads settings this way
    get: (k) => state[k]?.v,
  };
};
