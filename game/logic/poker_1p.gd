class_name Poker1PLogic
extends RefCounted

const SUITS: Array[String] = ["♠", "♥", "♦", "♣"]
const RANKS: Array[String] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
const RANK_VALUES := {
	"2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8,
	"9": 9, "10": 10, "J": 11, "Q": 12, "K": 13, "A": 14,
}

const PAYTABLE: Array = [
	{"id": "royal_flush", "key": "poker.hand.royal_flush", "mult": 250.0},
	{"id": "straight_flush", "key": "poker.hand.straight_flush", "mult": 50.0},
	{"id": "four_kind", "key": "poker.hand.four_kind", "mult": 25.0},
	{"id": "full_house", "key": "poker.hand.full_house", "mult": 9.0},
	{"id": "flush", "key": "poker.hand.flush", "mult": 6.0},
	{"id": "straight", "key": "poker.hand.straight", "mult": 4.0},
	{"id": "three_kind", "key": "poker.hand.three_kind", "mult": 3.0},
	{"id": "two_pair", "key": "poker.hand.two_pair", "mult": 2.0},
	{"id": "jacks_better", "key": "poker.hand.jacks_better", "mult": 1.0},
]

const NO_HAND := {"id": "high_card", "key": "poker.hand.high_card", "mult": 0.0}

static func create_deck(rng: SeededRNG) -> Array:
	var deck: Array = []
	for suit in SUITS:
		for rank in RANKS:
			deck.append({"rank": rank, "suit": suit, "val": int(RANK_VALUES[rank])})
	return rng.shuffle(deck)

static func evaluate_hand(cards: Array) -> Dictionary:
	if cards.size() != 5:
		return NO_HAND.duplicate()

	var vals: Array[int] = []
	var suits: Array[String] = []
	for c in cards:
		var cd: Dictionary = c
		var r := str(cd.get("rank", "2"))
		var v: int = int(cd.get("val", RANK_VALUES.get(r, 2)))
		vals.append(v)
		suits.append(str(cd.get("suit", "♠")))
	vals.sort()

	var is_flush: bool = true
	for i in range(1, 5):
		if suits[i] != suits[0]:
			is_flush = false
			break

	var counts: Dictionary = {}
	for v in vals:
		counts[v] = int(counts.get(v, 0)) + 1

	var entries: Array = []
	for k in counts.keys():
		entries.append({"val": int(k), "count": int(counts[k])})
	entries.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		if int(a["count"]) != int(b["count"]):
			return int(a["count"]) > int(b["count"])
		return int(a["val"]) > int(b["val"])
	)

	var unique_vals: bool = entries.size() == 5
	var is_normal_straight: bool = unique_vals and (vals[4] - vals[0] == 4)
	var is_wheel_straight: bool = unique_vals and vals[0] == 2 and vals[1] == 3 and vals[2] == 4 and vals[3] == 5 and vals[4] == 14
	var is_straight: bool = is_normal_straight or is_wheel_straight
	var is_royal: bool = is_flush and is_normal_straight and vals[0] == 10 and vals[4] == 14

	var hand_id := "high_card"
	if is_royal:
		hand_id = "royal_flush"
	elif is_flush and is_straight:
		hand_id = "straight_flush"
	elif int(entries[0]["count"]) == 4:
		hand_id = "four_kind"
	elif int(entries[0]["count"]) == 3 and entries.size() > 1 and int(entries[1]["count"]) == 2:
		hand_id = "full_house"
	elif is_flush:
		hand_id = "flush"
	elif is_straight:
		hand_id = "straight"
	elif int(entries[0]["count"]) == 3:
		hand_id = "three_kind"
	elif int(entries[0]["count"]) == 2 and entries.size() > 1 and int(entries[1]["count"]) == 2:
		hand_id = "two_pair"
	elif int(entries[0]["count"]) == 2 and int(entries[0]["val"]) >= 11:
		hand_id = "jacks_better"

	for row in PAYTABLE:
		if str(row["id"]) == hand_id:
			return (row as Dictionary).duplicate()
	return NO_HAND.duplicate()

static func holds_to_mask(held: Array) -> int:
	var mask: int = 0
	for i in range(mini(5, held.size())):
		if bool(held[i]):
			mask |= (1 << i)
	return mask

static func mask_to_holds(mask: int) -> Array:
	var held: Array = []
	for i in range(5):
		held.append((mask & (1 << i)) != 0)
	return held

static func resolve_draw(initial_cards: Array, replacement_cards: Array, held_flags: Array, wager: int) -> Dictionary:
	var final_cards: Array = []
	var replaced_indices: Array = []
	for i in range(5):
		var is_held: bool = i < held_flags.size() and bool(held_flags[i])
		if is_held:
			final_cards.append((initial_cards[i] as Dictionary).duplicate())
		else:
			final_cards.append((replacement_cards[i] as Dictionary).duplicate())
			replaced_indices.append(i)
	var eval_res: Dictionary = evaluate_hand(final_cards)
	var mult: float = float(eval_res["mult"])
	var payout: int = int(floor(float(wager) * mult + 0.5))
	return {
		"game": "poker_1p",
		"final_cards": final_cards,
		"replaced_indices": replaced_indices,
		"held": held_flags.duplicate(),
		"held_mask": holds_to_mask(held_flags),
		"hand_id": str(eval_res["id"]),
		"hand_key": str(eval_res["key"]),
		"mult": mult,
		"payout": payout,
		"won": mult > 0.0,
	}

static func start_round(wager: int, _choice: Variant, rng: SeededRNG) -> Dictionary:
	var deck := create_deck(rng)
	var initial_cards: Array = deck.slice(0, 5)
	var replacement_cards: Array = deck.slice(5, 10)
	var init_eval := evaluate_hand(initial_cards)
	var held := [false, false, false, false, false]
	var state := {
		"wager": wager,
		"initial_cards": initial_cards,
		"replacement_cards": replacement_cards,
		"held": held,
		"finished": false,
	}
	var public_init := {
		"game": "poker_1p",
		"wager": wager,
		"cards": initial_cards.duplicate(true),
		"held": held.duplicate(),
		"held_mask": 0,
		"preview_hand_id": str(init_eval["id"]),
		"preview_hand_key": str(init_eval["key"]),
		"preview_mult": float(init_eval["mult"]),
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
	var held: Array = next_state.get("held", [false, false, false, false, false])

	if act == "toggle_hold" or act == "hold":
		var idx: int = int(payload.get("index", payload.get("card", -1)))
		if idx < 0 or idx >= 5:
			return {
				"state": next_state,
				"step_data": {"valid": false, "reason": "invalid_card_index"},
				"finished": false,
				"outcome": {},
				"extra_wager": 0,
			}
		held[idx] = not bool(held[idx])
		next_state["held"] = held
		return {
			"state": next_state,
			"step_data": {
				"valid": true,
				"action": "toggle_hold",
				"index": idx,
				"is_held": bool(held[idx]),
				"held": held.duplicate(),
				"held_mask": holds_to_mask(held),
			},
			"finished": false,
			"outcome": {},
			"extra_wager": 0,
		}

	if act == "set_holds":
		if payload.has("mask"):
			held = mask_to_holds(int(payload["mask"]))
		elif payload.has("held") and typeof(payload["held"]) == TYPE_ARRAY:
			var arr: Array = payload["held"]
			held = []
			for i in range(5):
				held.append(i < arr.size() and bool(arr[i]))
		next_state["held"] = held
		return {
			"state": next_state,
			"step_data": {
				"valid": true,
				"action": "set_holds",
				"held": held.duplicate(),
				"held_mask": holds_to_mask(held),
			},
			"finished": false,
			"outcome": {},
			"extra_wager": 0,
		}

	if act == "draw":
		if payload.has("mask"):
			held = mask_to_holds(int(payload["mask"]))
		elif payload.has("held") and typeof(payload["held"]) == TYPE_ARRAY:
			var arr: Array = payload["held"]
			held = []
			for i in range(5):
				held.append(i < arr.size() and bool(arr[i]))
		next_state["held"] = held
		next_state["finished"] = true

		var wager: int = int(next_state.get("wager", 0))
		var outcome := resolve_draw(
			next_state["initial_cards"],
			next_state["replacement_cards"],
			held,
			wager
		)
		return {
			"state": next_state,
			"step_data": {
				"valid": true,
				"action": "draw",
				"cards": (outcome["final_cards"] as Array).duplicate(true),
				"replaced_indices": (outcome["replaced_indices"] as Array).duplicate(),
				"held": held.duplicate(),
				"held_mask": holds_to_mask(held),
				"hand_id": str(outcome["hand_id"]),
				"hand_key": str(outcome["hand_key"]),
				"mult": float(outcome["mult"]),
				"payout": int(outcome["payout"]),
			},
			"finished": true,
			"outcome": outcome,
			"extra_wager": 0,
		}

	return {
		"state": next_state,
		"step_data": {"valid": false, "reason": "unknown_action"},
		"finished": false,
		"outcome": {},
		"extra_wager": 0,
	}
