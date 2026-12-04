// Obstacle rules. A corridor lists obstacles under their kind; every
// corridor uses the same walk, and each kind only adds a force, a collision
// or one contextual use of Space. No rendering here: views read the same
// data and the state each kind keeps in P.run.
//
// k (per frame): { P, def, t, dt, space, spaceHit, steady, prompt, lean,
//   low, speed, bump(sfx, text), act(action), sfx(name) }

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const inside = (z, o) => z > o.from && z < o.to;
const approaching = (z, o, start, d = 3) => z > start - d && z <= start;

// Shared with views so the picture and the rule never disagree.
export const ceilingAt = (def, z) => def.ceiling.from + (def.ceiling.to - def.ceiling.from) * clamp(z / def.length, 0, 1);
export const swayAt = (beam, t) => Math.sin((t * Math.PI * 2) / beam.sway + beam.from);
export const SWING = { leaf: 1.1 };
export const BODY = { height: 1.75, crawl: 0.75 };

// Positional ones run before the walk; collisions run after it.
export const KINDS = {
  current: {
    pre(list, k) {
      const zone = list.find((o) => inside(k.P.z, o));
      if (zone) {
        k.steady = true; k.lean = zone.push; k.style = 'brace';
        k.P.vx += zone.push * (zone.teach ? 2.6 : 4.2) * (k.space ? 0.08 : 1) * k.dt * 1.6;
        k.prompt = zone.teach ? 'Hold <kbd>Space</kbd> to brace' : '<kbd>Space</kbd> Brace';
      } else if (list.some((o) => o.teach && approaching(k.P.z, o, o.from))) {
        k.prompt = 'Hold <kbd>Space</kbd> to brace';
      }
    },
  },

  climb: {
    pre(list, k) {
      for (const o of list) if (k.P.z > o.at - 3.2 && k.P.z < o.at + 0.6) {
        k.prompt = '<kbd>Space</kbd> Climb';
        if (k.spaceHit) k.act({ kind: 'climb', dur: 1.15, from: k.P.z, to: o.at + 1.0, height: o.height, sfx: 'climb' });
      }
    },
    post(list, k) {
      for (const o of list) if (k.P.z > o.at - 0.75 && k.P.z < o.at + 0.6) {
        if (k.P.vz > 1.6) k.bump('bumpSoft', 'Tripped.');
        k.P.z = o.at - 0.78; k.P.vz = -1.4;
      }
    },
  },

  // Doors along a hallway swing open into your path as you come near.
  swing: {
    pre(list, k) {
      const run = (k.P.run.swing ??= list.map(() => 0));
      list.forEach((o, i) => {
        const want = k.P.z > o.at - 4.6 && k.P.z < o.at + 1.2;
        if (want && run[i] === 0) k.sfx('creak');
        run[i] = clamp(run[i] + (want ? 1.5 : -0.8) * k.dt, 0, 1);
        if (o.teach && approaching(k.P.z, o, o.at, 4)) k.prompt = '<kbd>A D</kbd> Avoid doors';
      });
    },
    post(list, k) {
      const half = k.def.width / 2;
      list.forEach((o, i) => {
        const open = k.P.run.swing[i];
        if (open < 0.4) return;
        const reach = half - SWING.leaf * Math.sin((open * Math.PI) / 2);
        if (o.side * k.P.x > reach - 0.3 && k.P.z > o.at - 0.35 && k.P.z < o.at + 0.15) {
          if (k.P.vz > 1.2) k.bump('bumpDoor', 'Hit a door.');
          k.P.z = o.at - 0.36; k.P.vz = Math.min(k.P.vz, 0);
        }
      });
    },
  },
  // The end of the hallway backs away while you hurry and comes back when
  // you slow down. Hurrying is the slow way.
  recede: {
    pre(o, k) {
      k.steady = true;
      const hurry = k.P.vz > (k.def.pace?.steady ?? 1.2) + 0.25;
      const s = k.P.run.stretch ?? 0;
      k.P.run.stretch = Math.max(0, s + (hurry ? k.P.vz * o.rate : -o.settle) * k.dt);
      k.P.run.stretching = hurry ? 1 : 0;
      if (k.P.run.stretch > 1.5 && !k.P.run.taughtRecede) { k.P.run.taughtRecede = true; k.P.run.recedeHint = 4; }
      if ((k.P.run.recedeHint -= k.dt) > 0) k.prompt = 'Hold <kbd>Space</kbd> to walk slowly';
    },
  },

  // A narrow plank over a drop. The stacks under it sway and push you
  // sideways; Space spreads your arms. Off the edge, you fall.
  beam: {
    pre(list, k) {
      const b = list.find((o) => inside(k.P.z, o));
      if (!b) {
        if (list.some((o) => o.teach && approaching(k.P.z, o, o.from))) k.prompt = 'Hold <kbd>Space</kbd> to balance';
        return;
      }
      const push = swayAt(b, k.t);
      k.steady = true; k.lean = push; k.style = 'balance';
      k.P.vx += push * (b.teach ? 1.6 : 2.3) * (k.space ? 0.25 : 1) * k.dt * 1.6;
      k.prompt = b.teach ? 'Hold <kbd>Space</kbd> to balance · <kbd>A D</kbd> Steer' : '<kbd>Space</kbd> Balance';
    },
    post(list, k) {
      const b = list.find((o) => inside(k.P.z, o));
      if (b && k.P.z > b.from + 0.3 && Math.abs(k.P.x) > b.width / 2) {
        k.bump('slip', 'Slipped.');
        k.act({ kind: 'fall', dur: 0.8, from: k.P.z, to: k.P.z, then: { x: 0, z: b.from - 0.8 } });
      }
    },
  },

  // The ceiling keeps lowering; the body lowers with it, down to a crawl.
  ceiling: {
    pre(o, k) {
      k.low = clamp((1.95 - ceilingAt(k.def, k.P.z)) / 0.95, 0, 1);
      k.speed *= 1 - 0.45 * k.low;
    },
  },

  // Beams hanging lower than you stand. Space to duck under.
  duck: {
    pre(list, k) {
      for (const o of list) if (k.P.z > o.at - 2.6 && k.P.z < o.at - 0.3) {
        k.prompt = '<kbd>Space</kbd> Duck';
        if (k.spaceHit) k.act({ kind: 'duck', dur: 1.0, from: k.P.z, to: o.at + 0.9, sfx: 'duck' });
      }
    },
    post(list, k) {
      const top = BODY.height - k.low * (BODY.height - BODY.crawl);
      for (const o of list) if (top > o.clear && k.P.z > o.at - 0.4 && k.P.z < o.at + 0.3) {
        if (k.P.vz > 1.0) k.bump('bumpHead', 'Hit your head.');
        k.P.z = o.at - 0.42; k.P.vz = -1.2;
      }
    },
  },
};

export function runObstacles(phase, k) {
  for (const [kind, rule] of Object.entries(KINDS)) if (k.def[kind] && rule[phase]) rule[phase](k.def[kind], k);
}
