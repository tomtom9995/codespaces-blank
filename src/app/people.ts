import { loadLevel } from '../sim/load';
import { onDuty } from '../sim/shifts';
import { QUIT, wantsToQuit } from '../sim/staff';
import type { PersonView } from '../render/people';
import { GUEST_COLORS } from '../render/palette';
import type { Group, SimState } from '../sim/state';
import { objectById } from '../sim/world';

const GROUP_ICON: Partial<Record<Group['phase'], string>> = {
  waiting: '⏳',
  ordering: '✋',
  waitingFood: '🍽',
  paying: '💶',
};

const TASK_ICON: Record<string, string> = {
  cook: '🔥',
  clean: '🧽',
  takeOrder: '📝',
  collect: '💶',
  serve: '🍲',
};

/** Adapts sim entities to render-side person descriptions. */
export function toPersonViews(sim: SimState): PersonView[] {
  const groups = new Map(sim.groups.map((g) => [g.id, g]));
  const out: PersonView[] = [];
  for (const g of sim.guests) {
    const group = groups.get(g.groupId);
    const seat = g.seatId ? objectById(sim, g.seatId) : undefined;
    const sitting = !!seat && g.path.length === 0 && group?.phase !== 'leaving';
    const first = group?.memberIds[0] === g.id;
    let icon = '';
    let urgency = 0;
    if (first && group) {
      icon = GROUP_ICON[group.phase] ?? '';
      // Reaction to the food while eating (P3c): only for plates that stand out.
      if (group.phase === 'eating') icon = group.foodQuality >= 0.82 ? '😋' : group.foodQuality < 0.4 ? '😖' : '';
      if (group.phase === 'leaving' && group.angry) icon = '😠';
      if (group.phase === 'leaving' && !group.angry && group.satisfaction >= 0.8) icon = '😊';
      if (group.patienceMax > 0 && icon) urgency = Math.max(0, 1 - group.patience / group.patienceMax);
    }
    out.push({
      id: g.id,
      x: g.x,
      z: g.z,
      px: g.px,
      pz: g.pz,
      shirt: GUEST_COLORS[g.groupId % GUEST_COLORS.length] ?? 0x8fb8de,
      outfit: 'guest',
      sitting,
      faceRot: seat?.rot ?? 0,
      icon,
      busy: group?.phase === 'eating',
      urgency: urgency > 0.6 ? urgency : 0,
    });
  }
  const tasks = new Map(sim.tasks.map((t) => [t.id, t]));
  for (const s of sim.staff) {
    // Off shift, sick or on a course: not in the restaurant.
    if (!onDuty(sim, s)) continue;
    const t = s.taskId ? tasks.get(s.taskId) : undefined;
    let icon = '';
    if (t && s.path.length === 0 && s.timer > 0) icon = TASK_ICON[t.kind] ?? '';
    if (t?.kind === 'serve' && s.stage !== 'go') icon = '🍲';
    if (s.breakTicks > 0) icon = '☕';
    // Thinking about quitting: visible above the head whenever no task icon shows.
    const unhappy = wantsToQuit(s);
    if (!icon && unhappy) icon = '😤';
    // Overloaded right now (smoothed load in the red band).
    if (!icon && loadLevel(s.load ?? 0) === 'busy') icon = '🥵';
    out.push({
      id: s.id,
      x: s.x,
      z: s.z,
      px: s.px,
      pz: s.pz,
      shirt: 0,
      outfit: s.role,
      sitting: false,
      faceRot: 0,
      icon,
      busy: !!t && s.path.length === 0 && s.timer > 0,
      urgency: unhappy && icon === '😤' ? 1 - s.morale / QUIT.warn : 0,
    });
  }
  return out;
}
