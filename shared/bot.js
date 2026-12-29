/** A legal baseline. It takes the option the rules engine scored highest for this seat. */

export function chooseAction(view) {
  const options = view?.options ?? [];
  if (!options.length) throw new Error('There is no legal move.');
  let best = options[0];
  for (const option of options) if (option.hint > best.hint) best = option;
  return {
    type: best.type,
    spaceId: best.spaceId,
    handIndex: best.handIndex ?? 0,
    missionId: best.missionId,
  };
}
