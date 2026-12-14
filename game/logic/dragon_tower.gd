class_name DragonTowerLogic
extends RefCounted

const DIFFICULTIES := {
	"easy": {
		"id": "easy",
		"cols": 4,
		"bombs_per_row": 1,
		"rows": 6,
		"mults": [1.28, 1.68, 2.22, 2.95, 3.92, 5.20],
	},
	"medium": {
		"id": "medium",
		"cols": 3,
		"bombs_per_row": 1,
		"rows": 6,
		"mults": [1.44, 2.12, 3.15, 4.68, 6.95, 10.30],
	},
	"hard": {
		"id": "hard",
		"cols": 3,
		"bombs_per_row": 2,
		"rows": 6,
		"mults": [2.85, 8.20, 23.50, 67.00, 190.00, 540.00],
	},
}

const VALID_DIFFICULTIES: Array[String] = ["easy", "medium", "hard"]

static func normalize_difficulty(choice: Variant) -> String:
	var raw := ""
	if typeof(choice) == TYPE_DICTIONARY:
		var d: Dictionary = choice
		raw = str(d.get("difficulty", d.get("difficultyId", d.get("id", "medium"))))
	elif choice != null:
		raw = str(choice)
	raw = raw.strip_edges().to_lower()
	if DIFFICULTIES.has(raw):
		return raw
	return "medium"

static func get_difficulty_config(difficulty_id: String) -> Dictionary:
	var key := normalize_difficulty(difficulty_id)
	return (DIFFICULTIES[key] as Dictionary).duplicate(true)

static func generate_grid(rng: SeededRNG, difficulty_id: String = "medium") -> Dictionary:
	var key := normalize_difficulty(difficulty_id)
	var cfg: Dictionary = DIFFICULTIES[key]
	var num_rows: int = int(cfg["rows"])
	var num_cols: int = int(cfg["cols"])
	var bombs_per_row: int = int(cfg["bombs_per_row"])

	var rows: Array = []
	for _r in range(num_rows):
		var indices: Array = []
		for c in range(num_cols):
			indices.append(c)
		var shuffled: Array = rng.shuffle(indices)
		var bomb_cols: Dictionary = {}
		for b in range(bombs_per_row):
			bomb_cols[int(shuffled[b])] = true
		var row: Array = []
		for c in range(num_cols):
			row.append("bomb" if bomb_cols.has(c) else "egg")
		rows.append(row)

	return {
		"difficulty": key,
		"cols": num_cols,
		"rows_count": num_rows,
		"bombs_per_row": bombs_per_row,
		"mults": (cfg["mults"] as Array).duplicate(),
		"rows": rows,
	}

static func start_round(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var diff := normalize_difficulty(choice)
	var grid := generate_grid(rng, diff)
	var state := {
		"wager": wager,
		"difficulty": diff,
		"cols": int(grid["cols"]),
		"rows_count": int(grid["rows_count"]),
		"bombs_per_row": int(grid["bombs_per_row"]),
		"mults": grid["mults"],
		"rows": grid["rows"],
		"current_row": 0,
		"cleared_rows": 0,
		"picks": [],
		"current_mult": 0.0,
		"finished": false,
		"busted": false,
	}
	var public_init := {
		"game": "dragon_tower",
		"wager": wager,
		"difficulty": diff,
		"cols": int(grid["cols"]),
		"rows_count": int(grid["rows_count"]),
		"mults": (grid["mults"] as Array).duplicate(),
		"current_row": 0,
		"cleared_rows": 0,
		"current_mult": 0.0,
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
	var cols: int = int(next_state.get("cols", 3))
	var rows_count: int = int(next_state.get("rows_count", 6))
	var current_row: int = int(next_state.get("current_row", 0))
	var cleared_rows: int = int(next_state.get("cleared_rows", 0))
	var current_mult: float = float(next_state.get("current_mult", 0.0))
	var mults: Array = next_state.get("mults", [])
	var rows: Array = next_state.get("rows", [])

	if act == "cash_out" or act == "cashout":
		if cleared_rows <= 0:
			return {
				"state": next_state,
				"step_data": {"valid": false, "reason": "no_rows_cleared"},
				"finished": false,
				"outcome": {},
				"extra_wager": 0,
			}
		var payout: int = int(floor(float(wager) * current_mult + 0.5))
		next_state["finished"] = true
		var outcome := {
			"game": "dragon_tower",
			"result": "CASHOUT",
			"difficulty": str(next_state["difficulty"]),
			"cleared_rows": cleared_rows,
			"mult": current_mult,
			"payout": payout,
			"won": payout > 0,
			"busted": false,
			"rows": rows.duplicate(true),
			"picks": (next_state["picks"] as Array).duplicate(true),
		}
		return {
			"state": next_state,
			"step_data": {
				"valid": true,
				"action": "cash_out",
				"cleared_rows": cleared_rows,
				"current_mult": current_mult,
				"payout": payout,
				"rows": rows.duplicate(true),
			},
			"finished": true,
			"outcome": outcome,
			"extra_wager": 0,
		}

	if act == "pick" or act == "tile" or act == "climb":
		var row_idx: int = int(payload.get("row", current_row))
		var col_idx: int = int(payload.get("col", -1))
		if row_idx != current_row or col_idx < 0 or col_idx >= cols or row_idx < 0 or row_idx >= rows_count:
			return {
				"state": next_state,
				"step_data": {"valid": false, "reason": "invalid_tile"},
				"finished": false,
				"outcome": {},
				"extra_wager": 0,
			}

		var row_cells: Array = rows[row_idx]
		var cell: String = str(row_cells[col_idx])
		var safe: bool = (cell == "egg")
		var picks: Array = next_state["picks"]
		picks.append({"row": row_idx, "col": col_idx, "cell": cell, "safe": safe})
		next_state["picks"] = picks

		if not safe:
			next_state["finished"] = true
			next_state["busted"] = true
			next_state["current_mult"] = 0.0
			var bust_outcome := {
				"game": "dragon_tower",
				"result": "BUST",
				"difficulty": str(next_state["difficulty"]),
				"cleared_rows": cleared_rows,
				"bust_row": row_idx,
				"bust_col": col_idx,
				"mult": 0.0,
				"payout": 0,
				"won": false,
				"busted": true,
				"rows": rows.duplicate(true),
				"picks": picks.duplicate(true),
			}
			return {
				"state": next_state,
				"step_data": {
					"valid": true,
					"action": "pick",
					"row": row_idx,
					"col": col_idx,
					"cell": cell,
					"safe": false,
					"row_reveal": row_cells.duplicate(),
					"rows": rows.duplicate(true),
					"cleared_rows": cleared_rows,
					"current_row": current_row,
					"current_mult": 0.0,
					"can_cashout": false,
				},
				"finished": true,
				"outcome": bust_outcome,
				"extra_wager": 0,
			}

		# Safe dragon egg revealed!
		var new_mult: float = float(mults[row_idx])
		var new_cleared: int = cleared_rows + 1
		var is_top: bool = (row_idx == rows_count - 1)
		next_state["cleared_rows"] = new_cleared
		next_state["current_mult"] = new_mult
		next_state["current_row"] = row_idx + 1

		var step_data := {
			"valid": true,
			"action": "pick",
			"row": row_idx,
			"col": col_idx,
			"cell": cell,
			"safe": true,
			"row_reveal": row_cells.duplicate(),
			"cleared_rows": new_cleared,
			"current_row": row_idx + 1,
			"current_mult": new_mult,
			"can_cashout": not is_top,
			"is_top": is_top,
		}

		if is_top:
			next_state["finished"] = true
			var top_payout: int = int(floor(float(wager) * new_mult + 0.5))
			var top_outcome := {
				"game": "dragon_tower",
				"result": "TOP_CLEAR",
				"difficulty": str(next_state["difficulty"]),
				"cleared_rows": new_cleared,
				"mult": new_mult,
				"payout": top_payout,
				"won": true,
				"busted": false,
				"rows": rows.duplicate(true),
				"picks": picks.duplicate(true),
			}
			step_data["rows"] = rows.duplicate(true)
			return {
				"state": next_state,
				"step_data": step_data,
				"finished": true,
				"outcome": top_outcome,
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
