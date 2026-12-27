// Which of a trip's stops each GTFS-realtime stop time update is for. sts: the trip's ordered [{stop, t, seq}]; updates: its
// stopTimeUpdate list. Returns Map(stop index -> update). Matched by stop_sequence when the update has one; otherwise by stop id,
// at or after the stop matched before it (updates come in trip order), so a loop route that starts and ends at the same stop
// doesn't put its last stop's time on its first.
const updatesByIndex = (sts, updates) => {
  const out = new Map();
  let from = 0;
  for (const u of updates || []) {
    const i = u.stopSequence ? sts.findIndex((x) => x.seq === u.stopSequence) : sts.findIndex((x, k) => k >= from && x.stop === u.stopId);
    if (i < 0) continue;
    out.set(i, u);
    from = i + 1;
  }
  return out;
};

module.exports = { updatesByIndex };
