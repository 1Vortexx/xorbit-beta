// Background conversation blocking. One person speaks while the others respond to
// them. The same rig handles dialogue with or without a recorded voice.
export function updateConversation(group, dt, { reposition = false } = {}) {
  if ((group.t -= dt) > 0) return;
  const people = group.members.filter(n => n.state !== 'down' && !n.fly);
  if (people.length < 2) return;
  const previous = group.members[group.speaker];
  const choices = people.filter(n => n !== previous);
  const speaker = choices[Math.floor(Math.random() * choices.length)];
  const listeners = people.filter(n => n !== speaker);
  const addressee = listeners[Math.floor(Math.random() * listeners.length)];
  const duration = 2 + Math.random() * 3.2;

  group.speaker = group.members.indexOf(speaker);
  group.t = duration + .4 + Math.random() * 1.25;
  speaker.talkFor?.(duration);
  speaker.attendTo?.(addressee, duration);
  for (const listener of listeners) listener.attendTo?.(speaker, duration, true);

  // Occasionally shift one standing listener by a half-step inside their group.
  // Their original spot stays the anchor so the group never drifts into the road.
  if (!reposition || Math.random() > .55) return;
  const listener = listeners.find(n => !n.perch && !n.order);
  if (!listener) return;
  group.homes ??= new Map();
  if (!group.homes.has(listener)) group.homes.set(listener, { x: listener.pos.x, z: listener.pos.z });
  const home = group.homes.get(listener);
  const angle = Math.random() * Math.PI * 2;
  const x = home.x + Math.cos(angle) * .33;
  const z = home.z + Math.sin(angle) * .33;
  listener.shiftStance?.(x, z);
}
