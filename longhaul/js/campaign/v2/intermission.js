import { Vector3 } from 'three';
import { addTarget } from '../../core/targets.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Intermission {
  constructor(campaign) {
    this.campaign = campaign;
    const { world, places } = campaign;
    const home = places.home;
    const depot = places.depot;
    this.bed = {
      mesh: world.homeBuilding.bed,
      pos: new Vector3(home.x + 4, home.y + .65, home.z + 3),
      label: 'Cal’s bed',
    };
    this.depotParking = {
      mesh: world.group,
      pos: new Vector3(depot.x + 1, depot.y + .5, depot.z - 22),
      label: 'Service Depot parking',
    };
    this.schoolEntrance = {
      mesh: world.group,
      pos: new Vector3(places.school.x, places.school.y + .5, places.school.z - 16),
      label: 'Westhaven High School',
    };
    addTarget(this.bed.mesh, {
      id: 'lh2:home:bed',
      name: this.bed.label,
      reach: 2.4,
      actions: () => this.rest?.phase === 'home'
        ? [{ key: 'use', label: 'Sleep until morning', run: () => this.sleep() }]
        : [],
    });
  }

  get rest() { return this.campaign.st.intermission; }
  get goingToDepot() { return this.campaign.st.mission === 'P02'; }
  get target() {
    if (this.rest.phase === 'home') return this.bed;
    return this.goingToDepot ? this.depotParking : this.schoolEntrance;
  }
  get objective() {
    if (this.rest.phase === 'home') return 'Go home and sleep · Reed house, No. 13';
    if (!this.goingToDepot) return 'Return to Westhaven High · Meet Grevyn after hours';
    return 'Drive to the Service Depot · Use Highway 9 and park out front';
  }

  placePickup() {
    const { st, ctx, places } = this.campaign;
    if (st.facts.homePickupReady || !ctx.placeHomePickup) return;
    ctx.placeHomePickup(places.home.x + 10.5, places.home.z - 1, Math.PI);
    st.facts.homePickupReady = true;
  }

  sleep() {
    const c = this.campaign;
    const player = c.ctx.player();
    if (this.rest?.phase !== 'home' || c.playing || !player.onFoot
        || c.world.indoorAt(player.pos.x, player.pos.z) !== c.world.homeBuilding
        || distance(player.pos, this.bed.pos) > 2.4) return false;
    const rest = this.rest;
    return !!c.ctx.sleepAtHome?.(() => {
      if (!c.active || c.st.intermission !== rest) return;
      rest.phase = 'travel';
    });
  }

  update() {
    const c = this.campaign;
    if (this.rest.phase !== 'travel' || c.handoff > 0) return;
    const player = c.ctx.player();
    const gap = distance(player.pos, this.target.pos);
    if (this.goingToDepot) {
      if (!player.vehicle) return;
      if (!this.rest.drove && gap > 32 && Math.abs(player.speed) > 1) {
        this.rest.drove = true;
        c.checkpoint();
      }
      if (!this.rest.drove || gap > 14 || Math.abs(player.speed) > 1) return;
    } else if (!player.onFoot || gap > 9) return;

    c.st.intermission = null;
    c.hints.reset();
    c.ctx.notify(this.goingToDepot ? 'You’ve arrived. Head inside the Service Depot.' : 'You’ve arrived. Meet Grevyn inside.');
    c.checkpoint();
  }
}
