// Long Haul – using each other's vehicles in a convoy (js/convoy.js carries the messages, main.js wires this in).
// A member's truck on this screen (a convoy Ghost) wears the normal vehicle targets: doors, hood, seats, fuel / oil /
// coolant caps, wheels and engine-bay parts, and the cargo bed. Whatever that changes is sent to the truck's owner as
// an "op"; their game applies it to the real vehicle and the next "veh" brings the result to everyone, while this
// screen shows it at once. Cargo taken out comes back as "give" (the owner's game lets go of it first, so nothing is
// ever duplicated). Getting in at the wheel asks for the keys: if the owner isn't driving it, their game hands the
// whole vehicle over and from then on it belongs to this player's journey.
// Items cross between worlds with a fresh id (each world numbers its own, and a clash would replace a prop).
import { ITEMS, itemLabel } from "./items.js";

// d: { convoy, vehicles, props, interaction, pockets, game, Vehicle, ws, notify, sfx, registerTargets, playing(),
//      seat(v), myName(), dropAt(item) }
export function makeShare(d) {
  const fresh = (item) => ({ ...item, id: d.ws.newId("I") });
  const reclaimIds = new Map();      // their id → ours, for a part pulled off a friend's truck that their game refused
  const ownerOf = (v) => [...d.convoy.members.values()].find((m) => m.ghost?.car === v) || null;
  const who = (id) => "@" + d.convoy.nameOf(id);
  let keyWait = null;

  // An item from a convoy friend: into the hands, else the pockets, else at your feet
  function receive(item) {
    if (!item || !ITEMS[item.type]) return null;
    item = fresh(item);
    if (!d.game.vehicle && d.interaction?.giveHeld(item)) return item;
    if (d.pockets.add?.(item)) return item;
    d.dropAt(item);
    return item;
  }

  return {
    // Make a member's truck usable here: its methods that change it send the change to the owner instead
    proxyVehicle(v, id) {
      const V = d.Vehicle.prototype;
      const send = (op) => d.convoy.request(id, { ...op, vid: v.vid });
      v.setDoor = (name, open) => {
        if (!(name in v.doorTarget)) return;
        v.doorTarget[name] = open ? 1 : 0; send({ op: "door", name, open: open ? 1 : 0 });
        d.sfx(name === "hood" ? (open ? "hood_open" : "hood_close") : (open ? "door_open" : "door_close"), { pos: v.pos });
      };
      v.toggleDoor = (name) => v.setDoor(name, !(v.doorTarget[name] > 0.5));
      v.addFluid = (fluid, litres) => {
        const took = V.addFluid.call(v, fluid, litres);
        if (took > 0) send({ op: "fluid", fluid, litres: took });
        return took;
      };
      v.repair = (amount = 40, what = "both") => { V.repair.call(v, amount, what); send({ op: "repair", amount, what }); };
      v.install = (slot, item) => {
        const why = v.canInstall(slot, item);
        if (why) return why;
        v.slots[slot] = { ...item }; v.rig?.slotsChanged(); send({ op: "install", slot, item });
        return null;
      };
      v.remove = (slot) => {
        const item = v.slots[slot];
        if (!item) return null;
        v.slots[slot] = null; v.rig?.slotsChanged(); send({ op: "remove", slot, itemId: item.id });
        const mine = fresh(item); reclaimIds.set(item.id, mine.id);
        return mine;
      };
      if (v.rig && d.registerTargets) d.registerTargets(v, v.rig);
    },

    // Loading a member's truck: the held item goes to their game, which puts it where it was aimed
    load(v, item, lpos, lyaw) {
      const m = ownerOf(v);
      if (m) d.convoy.request(m.id, { op: "put", vid: v.vid, item, lpos, lyaw });
      else receive(item);
    },

    // Getting in at the wheel of a member's truck: ask for the keys (they answer with a handover, or no)
    askForKeys(v) {
      const m = ownerOf(v);
      if (!m || keyWait) return false;
      d.convoy.request(m.id, { op: "drive", vid: v.vid });
      d.notify(`Asking @${m.name} for the keys…`, { icon: "🔑", key: "convoy-keys" });
      keyWait = { from: m.id, timer: setTimeout(() => { keyWait = null; d.notify(`No answer from @${m.name}.`, { icon: "🔑", key: "convoy-keys" }); }, 6000) };
      return true;
    },

    // Someone in the convoy did something to this player's vehicle (the one they drive or left parked)
    op(from, op) {
      const v = d.vehicles.byId.get(op.vid), g = d.game;
      const deny = (msg, extra = {}) => d.convoy.reply(from, "deny", { msg, ...extra });
      if (!v || (v !== g.vehicle && v !== g.parked)) {
        const back = op.op === "install" || op.op === "put" ? { item: op.item } : op.op === "remove" ? { reclaim: op.itemId } : {};
        if (op.op !== "door" && op.op !== "fluid" && op.op !== "repair") deny("That truck has moved on.", back);
        return;
      }
      const name = v.def.name, said = (text, icon = "⛟") => d.notify(`${who(from)} ${text}`, { icon, key: "convoy-op" });
      switch (op.op) {
        case "door": if (op.name in v.doorTarget) v.setDoor(op.name, !!op.open, true); break;
        case "fluid":
          if (["fuel", "oil", "coolant", "water"].includes(op.fluid)) v.addFluid(op.fluid, Math.max(0, Math.min(200, +op.litres || 0)));
          break;
        case "repair":
          if (["body", "engine", "both"].includes(op.what)) { v.repair(Math.max(0, Math.min(60, +op.amount || 0)), op.what); said(`patched up your ${name}.`, "🔧"); }
          break;
        case "install": {
          const why = op.item && ITEMS[op.item.type] ? v.canInstall(op.slot, op.item) : "That isn't a part.";
          if (why) { deny(`Couldn't fit it: ${why}`, { item: op.item }); break; }
          v.install(op.slot, fresh(op.item)); said(`fitted ${itemLabel(op.item)} to your ${name}.`, "🔧");
          break;
        }
        case "remove": {
          const it = v.slots[op.slot];
          if (!it || it.id !== op.itemId) { deny("Someone got there first.", { reclaim: op.itemId }); break; }
          v.remove(op.slot); said(`took the ${itemLabel(it)} off your ${name}.`, "🔧");
          break;
        }
        case "put": {
          if (!op.item || !ITEMS[op.item.type] || !Array.isArray(op.lpos)) { deny("Couldn't load that.", op.item ? { item: op.item } : {}); break; }
          v.cargo.items.push({ item: fresh(op.item), lpos: op.lpos.slice(0, 3).map(Number), lyaw: +op.lyaw || 0 });
          d.props.restoreCargo(v); v.modified?.();
          said(`loaded ${itemLabel(op.item)} into your ${name}.`);
          break;
        }
        case "take": {
          const p = d.props.cargoOf(v).find((c) => c.id === op.item || c.item?.id === op.item);
          if (!p) { deny("It's already gone."); break; }
          const item = d.props.remove(p);
          v.modified?.();
          d.convoy.reply(from, "give", { item });
          said(`took ${itemLabel(item)} from your ${name}.`);
          break;
        }
        case "drive": {
          if (v === g.vehicle) { deny(`@${d.myName()} is driving it.`); break; }
          if (v.seats.driver && v.seats.driver !== "player") { deny("Someone is at the wheel."); break; }
          // Hand the whole vehicle over: it leaves this world (and this save) and becomes theirs
          for (const k of Object.keys(v.seats)) if (v.seats[k]) v.releaseSeat(k);
          const rec = v.serialize();
          if (g.parked === v) g.parked = null;
          d.vehicles.remove(v, false); d.ws.vehicles.delete(v.id);
          d.convoy.reply(from, "handover", { rec });
          said(`took the keys to your ${name}.`, "🔑");
          break;
        }
      }
    },

    // Cargo taken from a member's truck arrived
    give(item, from) {
      const got = receive(item);
      if (got) d.notify(`Took ${itemLabel(got)} from ${who(from)}'s ${d.convoy.members.get(from)?.ghost?.car?.def.name || "truck"}.`, { icon: "⛟", key: "convoy-give" });
    },

    // A request was refused: undo what this screen already did
    deny(p, from) {
      const back = p.reclaim && (reclaimIds.get(p.reclaim) || p.reclaim);
      if (back) {                                    // a part you never really got
        if (d.interaction?.held?.id === back) d.interaction.consumeHeld(); else d.pockets.removeId?.(back);
        reclaimIds.delete(p.reclaim);
      }
      if (p.item) receive(p.item);                   // it didn't fit: here it is back
      if (keyWait && keyWait.from === from) { clearTimeout(keyWait.timer); keyWait = null; }
      d.notify(p.msg || `${who(from)}'s game said no.`, { icon: "⛟", key: "convoy-deny" });
    },

    // The keys arrived: the vehicle is this player's now (a new id in this world) and they're at the wheel
    takeOver(rec, from) {
      if (keyWait && keyWait.from === from) { clearTimeout(keyWait.timer); keyWait = null; }
      const slots = Object.fromEntries(Object.entries(rec.slots || {}).map(([k, it]) => [k, it ? fresh(it) : null]));
      const cargo = (rec.cargo || []).filter((c) => c && c.item && ITEMS[c.item.type]).map((c) => ({ ...c, item: fresh(c.item) }));
      const v = d.vehicles.spawnRecord({ ...rec, id: d.ws.newId("V"), seats: {}, slots, cargo });
      if (!v) return null;
      d.props.restoreCargo(v);
      d.notify(`${who(from)} handed you the keys to their ${v.def.name}.`, { icon: "🔑", key: "convoy-keys" });
      if (d.playing() && !d.game.vehicle && !d.game.riding) { if (d.interaction?.held) d.interaction.dropHeld?.(); d.seat(v); }
      else d.game.parked = d.game.parked || v;
      return v;
    },
  };
}
