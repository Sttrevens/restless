// Locations still answer bodily needs. The threshold on the way to a location
// belongs to the night, so the same bedroom door can lead into another dream.
export function dreamOrder(random = Math.random) {
  const rest = ['gravity', 'tablets', 'thoughts'];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return ['furniture', ...rest];
}
export const encounters = {
  furniture: { title: 'Hallway', line: 'Furniture in the way.', gates: [6, 13] },
  gravity: { title: 'Heavy Floor', line: 'Every step drags.', gates: [4, 16] },
  tablets: { title: 'Cracked Floor', line: 'Avoid the white tiles.', gates: [5, 9, 13, 17] },
  thoughts: { title: 'Ticking Hall', line: 'Clear the thoughts to pass.', gates: [7, 14] },
};
export const tabletX = [0, 1.12, -1.12, 0];
export function newPassage(kind) {
  return { kind, sink: 0, distortion: 0, caught: -1, completed: new Set() };
}
export function stepPassage(state, player, { dt, lift, quiet }) {
  const { kind, completed } = state, z = player.z, gates = encounters[kind].gates;
  const result = { speed: 1, hint: '', contact: false, thought: false, stop: false };
  if (kind === 'gravity') {
    const heavy = z > gates[0] && z < gates[1];
    state.sink = Math.max(0, Math.min(.95, state.sink + dt * (heavy ? .32 : -.9) - (lift ? .6 : 0)));
    result.speed = 1 - .68 * state.sink;
    result.hint = heavy || state.sink > .1 ? '<kbd>Space</kbd> Push up' : 'Keep moving';
  } else if (kind === 'tablets') {
    state.distortion = Math.max(0, state.distortion - dt * .17);
    result.hint = '<kbd>A D</kbd> Avoid the tiles';
    gates.forEach((at, i) => {
      if (!completed.has(i) && Math.hypot(z-at, player.x-tabletX[i]) < .7) {
        completed.add(i); state.distortion = Math.min(1, state.distortion + .7); result.contact = true;
      }
    });
  } else if (kind === 'thoughts') {
    if (state.caught >= 0 && quiet) { completed.add(state.caught); state.caught = -1; }
    const i = gates.findIndex((at, i) => z >= at && !completed.has(i));
    if (i >= 0 && state.caught < 0) { state.caught = i; result.thought = true; }
    result.stop = state.caught >= 0;
    result.hint = result.stop ? '<kbd>Click</kbd> or <kbd>E</kbd> Clear thought' : 'Keep moving';
  } else {
    const i = gates.findIndex((at, i) => Math.abs(z-at)<1.3 && !completed.has(i));
    if (i >= 0 && Math.abs(player.x - (i ? -.6 : .6)) < .95) {
      result.hint = '<kbd>Space</kbd> Climb · <kbd>A D</kbd> Around';
      result.stop = z >= gates[i] - .6;
      if (lift) { completed.add(i); result.vault = true; result.landing = gates[i] + 1; result.stop = false; }
    }
  }
  return result;
}
