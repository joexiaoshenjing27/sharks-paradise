class_name KenoLogic
extends RefCounted

const POOL_SIZE: int = 20
const DRAW_COUNT: int = 5
const MAX_PICKS: int = 5

const PAYOUTS: Dictionary = {
	1: [0.0, 3.2],
	2: [0.0, 0.8, 7.5],
	3: [0.0, 0.5, 2.5, 16.0],
	4: [0.0, 0.4, 1.8, 7.0, 32.0],
	5: [0.0, 0.5, 1.5, 4.5, 14.0, 45.0],
}

static func draw_balls(rng: SeededRNG) -> Array[int]:
	var pool: Array = []
	for i in range(1, POOL_SIZE + 1):
		pool.append(i)
	var shuffled: Array = rng.shuffle(pool)
	var out: Array[int] = []
	for i in range(mini(DRAW_COUNT, shuffled.size())):
		out.append(int(shuffled[i]))
	return out

static func normalize_picks(picks: Variant) -> Array[int]:
	var seen: Dictionary = {}
	var out: Array[int] = []
	if typeof(picks) == TYPE_ARRAY:
		for v in picks:
			var n: int = int(v)
			if n >= 1 and n <= POOL_SIZE and not seen.has(n):
				seen[n] = true
				out.append(n)
				if out.size() >= MAX_PICKS:
					break
	elif typeof(picks) == TYPE_INT:
		var n: int = int(picks)
		if n >= 1 and n <= POOL_SIZE:
			out.append(n)
	out.sort()
	return out

static func resolve_round(picks: Array, wager: int, rng: SeededRNG) -> Dictionary:
	var unique_picks: Array[int] = normalize_picks(picks)
	var drawn: Array[int] = draw_balls(rng)
	var drawn_set: Dictionary = {}
	for n in drawn:
		drawn_set[n] = true
	var matched: Array[int] = []
	for p in unique_picks:
		if drawn_set.has(p):
			matched.append(p)
	var table: Array = PAYOUTS.get(unique_picks.size(), PAYOUTS[5])
	var hits: int = matched.size()
	var mult: float = float(table[hits]) if hits < table.size() else 0.0
	var payout: int = int(floor(float(wager) * mult + 0.5))
	return {
		"picks": unique_picks,
		"drawn": drawn,
		"matched": matched,
		"hits": hits,
		"mult": mult,
		"payout": payout,
		"won": payout > wager,
	}

static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var picks: Array[int] = normalize_picks(choice)
	return resolve_round(picks, wager, rng)
