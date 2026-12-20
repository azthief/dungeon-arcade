// The warning on the floor and the hit test share the same dimensions.
export const ASHVAEL_COUNTER = { reach: 132, halfWidth: 34, height: 48, windupMs: 560 } as const;

// Exclude unavailable moves and avoid repeating the last attack. With only
// two options, reduce its odds instead so the boss doesn't simply alternate.
export function chooseBossMove<T extends string>(weights: Record<T, number>, previous?: T): T {
  const possible = (Object.keys(weights) as T[]).filter(move => weights[move] > 0);
  if (!possible.length) throw new Error('A boss needs at least one available action');
  if (possible.length === 1) return possible[0];
  const repeatScale = possible.length === 2 ? 0.35 : 0;
  const weight = (move: T) => weights[move] * (move === previous ? repeatScale : 1);
  let roll = Math.random() * possible.reduce((sum, move) => sum + weight(move), 0);
  for (const move of possible) {
    roll -= weight(move);
    if (roll < 0) return move;
  }
  return possible.find(move => move !== previous)!;
}
