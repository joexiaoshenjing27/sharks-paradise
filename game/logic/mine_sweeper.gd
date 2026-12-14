class_name MineSweeperLogic
extends RefCounted

const TOTAL_TILES: int = 25
const GRID_SIZE: int = 5
const MINE_OPTIONS: Array[int] = [3, 5, 10, 15]
const DEFAULT_MINE_COUNT: int = 5
const RTP_FACTOR: float = 0.97

static func normalize_mine_count(choice: Variant) -> int:
	var val: int = DEFAULT_MINE_COUNT
	if typeof(choice) == TYPE_DICTIONARY:
		var d: Dictionary = choice
		val = int(d.get("mine_count", d.get("mineCount", d.get("mines", DEFAULT_MINE_COUNT))))
	elif choice != null:
		val = int(choice)
	if val in MINE_OPTIONS:
		return val
	return DEFAULT_MINE_COUNT

static func calc_multiplier(gems_found: int, mine_count: int) -> float:
	if gems_found <= 0:
		return 0.0
	var count := normalize_mine_count(mine_count)
	var max_safe := TOTAL_TILES - count
	if gems_found > max_safe:
		return 0.0
	var prob: float = 1.0
	for i in range(gems_found):
		prob *= float(TOTAL_TILES - count - i) / float(TOTAL_TILES - i)
	if prob <= 0.0:
		return 0.0
	return maxf(1.01, floor((RTP_FACTOR / prob) * 100.0 + 0.5) / 100.0)

static func generate_board(rng: SeededRNG, mine_count: int = DEFAULT_MINE_COUNT) -> Dictionary:
	var count := normalize_mine_count(mine_count)
	var indices: Array = []
	for i in range(TOTAL_TILES):
		indices.append(i)
	var shuffled: Array = rng.shuffle(indices)
	var mine_set: Dictionary = {}
	for i in range(count):
		mine_set[int(shuffled[i])] = true

	var cells: Array = []
	for i in range(TOTAL_TILES):
		cells.append("mine" if mine_set.has(i) else "gem")
	return {
		"mine_count": count,
		"cells": cells,
	}

static func start_round(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var mine_count := normalize_mine_count(choice)
	var board := generate_board(rng, mine_count)
	var next_mult := calc_multiplier(1, mine_count)
	var state := {
		"wager": wager,
		"mine_count": mine_count,
		"cells": board["cells"],
		"revealed": [],
		"gems_found": 0,
		"current_mult": 0.0,
		"next_mult": next_mult,
		"finished": false,
		"busted": false,
	}
	var public_init := {
		"game": "mine_sweeper",
		"wager": wager,
		"mine_count": mine_count,
		"total_tiles": TOTAL_TILES,
		"safe_total": TOTAL_TILES - mine_count,
		"gems_found": 0,
		"current_mult": 0.0,
		"next_mult": next_mult,
		"can_cashout": false,
	}
	return {
		"state": state,
		"public_init": public_init,
		"auto_settle": false,
		"outcome": {},
	}

static func step_round(state: Dictionary, action: String, payload: Dictionary, _rng: SeededRNG) -> Dictionary:
	var next_state := state.duplicate(true)
	if bool(next_state.get("finished", false)):
		return {
			"state": next_state,
			"step_data": {"valid": false, "reason": "already_finished"},
			"finished": true,
			"outcome": {},
			"extra_wager": 0,
		}

	var act := action.strip_edges().to_lower()
	var wager: int = int(next_state.get("wager", 0))
	var mine_count: int = int(next_state.get("mine_count", DEFAULT_MINE_COUNT))
	var cells: Array = next_state.get("cells", [])
	var revealed: Array = next_state.get("revealed", [])
	var gems_found: int = int(next_state.get("gems_found", 0))
	var current_mult: float = float(next_state.get("current_mult", 0.0))

	if act == "cash_out" or act == "cashout":
		if gems_found <= 0:
			return {
				"state": next_state,
				"step_data": {"valid": false, "reason": "no_gems_revealed"},
				"finished": false,
				"outcome": {},
				"extra_wager": 0,
			}
		var payout: int = int(floor(float(wager) * current_mult + 0.5))
		next_state["finished"] = true
		var outcome := {
			"game": "mine_sweeper",
			"result": "CASHOUT",
			"mine_count": mine_count,
			"gems_found": gems_found,
			"mult": current_mult,
			"payout": payout,
			"won": payout > 0,
			"busted": false,
			"cells": cells.duplicate(),
			"revealed": revealed.duplicate(),
		}
		return {
			"state": next_state,
			"step_data": {
				"valid": true,
				"action": "cash_out",
				"gems_found": gems_found,
				"current_mult": current_mult,
				"payout": payout,
				"cells": cells.duplicate(),
			},
			"finished": true,
			"outcome": outcome,
			"extra_wager": 0,
		}

	if act == "pick" or act == "reveal" or act == "tile":
		var idx: int = int(payload.get("tile", payload.get("index", -1)))
		if idx < 0 or idx >= TOTAL_TILES or revealed.has(idx):
			return {
				"state": next_state,
				"step_data": {"valid": false, "reason": "invalid_or_revealed_tile"},
				"finished": false,
				"outcome": {},
				"extra_wager": 0,
			}

		revealed.append(idx)
		next_state["revealed"] = revealed
		var cell := str(cells[idx])

		if cell == "mine":
			next_state["finished"] = true
			next_state["busted"] = true
			next_state["current_mult"] = 0.0
			var boom_outcome := {
				"game": "mine_sweeper",
				"result": "BOOM",
				"mine_count": mine_count,
				"gems_found": gems_found,
				"hit_tile": idx,
				"mult": 0.0,
				"payout": 0,
				"won": false,
				"busted": true,
				"cells": cells.duplicate(),
				"revealed": revealed.duplicate(),
			}
			return {
				"state": next_state,
				"step_data": {
					"valid": true,
					"action": "pick",
					"tile": idx,
					"cell": "mine",
					"safe": false,
					"gems_found": gems_found,
					"current_mult": 0.0,
					"next_mult": 0.0,
					"can_cashout": false,
					"cells": cells.duplicate(),
				},
				"finished": true,
				"outcome": boom_outcome,
				"extra_wager": 0,
			}

		# Safe gem revealed!
		gems_found += 1
		var new_mult := calc_multiplier(gems_found, mine_count)
		var safe_total := TOTAL_TILES - mine_count
		var all_cleared: bool = (gems_found >= safe_total)
		var upcoming_mult: float = 0.0 if all_cleared else calc_multiplier(gems_found + 1, mine_count)
		next_state["gems_found"] = gems_found
		next_state["current_mult"] = new_mult
		next_state["next_mult"] = upcoming_mult

		var step_data := {
			"valid": true,
			"action": "pick",
			"tile": idx,
			"cell": "gem",
			"safe": true,
			"gems_found": gems_found,
			"safe_total": safe_total,
			"current_mult": new_mult,
			"next_mult": upcoming_mult,
			"can_cashout": not all_cleared,
			"all_cleared": all_cleared,
		}

		if all_cleared:
			next_state["finished"] = true
			var clear_payout: int = int(floor(float(wager) * new_mult + 0.5))
			var clear_outcome := {
				"game": "mine_sweeper",
				"result": "ALL_CLEAR",
				"mine_count": mine_count,
				"gems_found": gems_found,
				"mult": new_mult,
				"payout": clear_payout,
				"won": true,
				"busted": false,
				"cells": cells.duplicate(),
				"revealed": revealed.duplicate(),
			}
			step_data["cells"] = cells.duplicate()
			return {
				"state": next_state,
				"step_data": step_data,
				"finished": true,
				"outcome": clear_outcome,
				"extra_wager": 0,
			}

		return {
			"state": next_state,
			"step_data": step_data,
			"finished": false,
			"outcome": {},
			"extra_wager": 0,
		}

	return {
		"state": next_state,
		"step_data": {"valid": false, "reason": "unknown_action"},
		"finished": false,
		"outcome": {},
		"extra_wager": 0,
	}
