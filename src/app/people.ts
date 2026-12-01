import type { PersonView } from '../render/people';
import { GUEST_COLORS } from '../render/palette';
import type { Group, SimState } from '../sim/state';
import { objectById } from '../sim/world';

const GROUP_ICON: Partial<Record<Group['phase'], string>> = {
  waiting: '⏳',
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
    let icon = first && group ? (GROUP_ICON[group.phase] ?? '') : '';
    if (first && group?.phase === 'leaving' && group.angry) icon = '😠';
    const urgency =
      group && group.phase === 'waiting' ? Math.max(0, 1 - group.patience / 150) : 0;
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
      urgency,
    });
  }
  return out;
}
