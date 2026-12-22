/*
  Where a dial without ends is drawn. Below one turn that is the value itself,
  in turns. From one turn on the whole ring is full, so 5.3 turns look just
  like 1.3 and whole turns can be left out unseen: that keeps a big change
  from spinning round and round.
*/
export interface Laps {
	/** The value, in turns */
	real: number
	/** Where it is drawn, or on its way to */
	goal: number
}

const full = (turns: number) => Math.abs(turns) >= 1
/** The same looks with as few whole turns as can be */
const least = (turns: number) => (full(turns) ? turns - Math.sign(turns) * (Math.floor(Math.abs(turns)) - 1) : turns)
/** Told apart from a hair less, which sums of fractions leave behind */
const tidy = (turns: number) => Number(turns.toFixed(9))

/** The next goal, and where to go on from (`shown` is where it is drawn now) */
export function nextLap(from: Laps, shown: number, to: number): Laps & { start: number } {
	const real = tidy(to)
	// A short way is gone in full, a longer one without its middle turns
	const by = real - from.real
	const goal = tidy(from.goal + (Math.abs(by) < 2 ? by : least(by)))
	if (!full(real)) return { real, goal: real, start: least(shown) }
	if (full(goal) && Math.sign(goal) === Math.sign(real) && Math.abs(goal) < 50) return { real, goal, start: shown }
	const near = least(real)
	// Turning back from a full ring to one that is full as well: a turn is added to both unseen
	if (full(shown) && Math.sign(shown) === Math.sign(real)) return { real, goal: near, start: near - by - (from.goal - shown) + (Math.abs(by) < 2 ? 0 : by - least(by)) }
	return { real, goal: near, start: shown }
}
