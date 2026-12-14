class_name FloorLayout
extends RefCounted

const FLOOR1_GAMES := [
	"roulette",
	"wheel_of_fortune",
	"duck_race",
	"blackjack",
	"slots",
	"street_craps",
]

## Generates a deterministic back-to-back paired layout for Floors 1-4.
## Copies per game = max(2, ceil(player_count / 2.0)), total >= max(12, 2 * player_count + 4).
## Walkways between pods are >= 3.5 m wide.
static func generate(day_seed: String, player_count: int = 1, floor_num: int = 1) -> Dictionary:
	var n: int = clampi(player_count, 1, 6)
	var fl: int = FloorThemes.clamp_floor(floor_num)
	var copies_per_game: int = maxi(2, int(ceil(float(n) / 2.0)))
	var min_total: int = maxi(12, 2 * n + 4)
	var needed_games: int = maxi(6, int(ceil(float(min_total) / float(copies_per_game))))
	var ordered_games: Array[String] = FloorThemes.select_floor_games(fl, day_seed, needed_games)

	# Build pairs of identical games placed back-to-back
	var pairs: Array = []
	var counts: Dictionary = {}
	for g in ordered_games:
		counts[g] = 0
		var remaining: int = copies_per_game
		while remaining >= 2:
			counts[g] += 1
			var id_a := "%s_%d" % [g, counts[g]]
			counts[g] += 1
			var id_b := "%s_%d" % [g, counts[g]]
			pairs.append({"game": g, "a": id_a, "b": id_b})
			remaining -= 2
		if remaining == 1:
			counts[g] += 1
			var id_a := "%s_%d" % [g, counts[g]]
			counts[g] += 1
			var id_b := "%s_%d" % [g, counts[g]]
			pairs.append({"game": g, "a": id_a, "b": id_b})

	# Ensure total machines >= max(12, 2 * n + 4)
	var extra_idx := 0
	while pairs.size() * 2 < min_total:
		var g: String = ordered_games[extra_idx % ordered_games.size()]
		counts[g] = int(counts.get(g, 0)) + 1
		var id_a := "%s_%d" % [g, counts[g]]
		counts[g] += 1
		var id_b := "%s_%d" % [g, counts[g]]
		pairs.append({"game": g, "a": id_a, "b": id_b})
		extra_idx += 1

	# Lay out back-to-back pods in 3 columns of pairs with generous >= 3.5 m walkways
	var cols: int = 3
	var rows: int = int(ceil(float(pairs.size()) / float(cols)))
	var pod_spacing_x: float = 9.8
	var pod_spacing_z: float = 10.8
	var back_offset_z: float = 2.10

	var machines: Array = []
	var start_x: float = -float(cols - 1) * pod_spacing_x * 0.5
	var start_z: float = -float(rows - 1) * pod_spacing_z * 0.5 - 2.0

	for idx in range(pairs.size()):
		var pair: Dictionary = pairs[idx]
		var col: int = idx % cols
		var row: int = idx / cols
		var cx: float = start_x + float(col) * pod_spacing_x
		var cz: float = start_z + float(row) * pod_spacing_z
		# Front machine faces +Z (towards player approach)
		machines.append({
			"id": pair["a"],
			"game": pair["game"],
			"copy": int(String(pair["a"]).split("_")[-1]),
			"x": cx,
			"z": cz + back_offset_z,
			"rot_y": 0.0,
		})
		# Back machine faces -Z (back-to-back)
		machines.append({
			"id": pair["b"],
			"game": pair["game"],
			"copy": int(String(pair["b"]).split("_")[-1]),
			"x": cx,
			"z": cz - back_offset_z,
			"rot_y": PI,
		})

	var room_w: float = maxf(38.0, float(cols) * pod_spacing_x + 12.0)
	var room_d: float = maxf(36.0, float(rows) * pod_spacing_z + 14.0)
	return {
		"floor": fl,
		"player_count": n,
		"room_width": room_w,
		"room_depth": room_d,
		"machines": machines,
	}
