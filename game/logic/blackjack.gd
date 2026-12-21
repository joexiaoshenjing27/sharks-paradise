class_name BlackjackLogic
extends RefCounted

const BJ_RANKS: Array[String] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
const BJ_SUITS: Array[String] = ["♠", "♥", "♦", "♣"]

static func create_shuffled_shoe(rng: SeededRNG, decks: int = 6) -> Array:
	var shoe: Array = []
	for _d in range(decks):
		for suit in BJ_SUITS:
			for rank in BJ_RANKS:
				shoe.append({"rank": rank, "suit": suit})
	return rng.shuffle(shoe)

static func card_point_value(rank: String) -> int:
	if rank == "A":
		return 11
	if rank == "K" or rank == "Q" or rank == "J":
		return 10
	return int(rank)

static func evaluate_hand(cards: Array) -> Dictionary:
	var total: int = 0
	var aces: int = 0
	for c in cards:
		var r: String = str(c["rank"])
		total += card_point_value(r)
		if r == "A":
			aces += 1
	while total > 21 and aces > 0:
		total -= 10
		aces -= 1
	var is_bj: bool = cards.size() == 2 and total == 21
	var is_bust: bool = total > 21
	return {
		"total": total,
		"is_soft": aces > 0,
		"is_blackjack": is_bj,
		"is_bust": is_bust,
	}

static func settle_outcome(player_cards: Array, dealer_cards: Array, wager: int) -> Dictionary:
	var p: Dictionary = evaluate_hand(player_cards)
	var d: Dictionary = evaluate_hand(dealer_cards)

	var mult: float = 0.0
	var result: String = "LOSE"
	if p["is_bust"]:
		mult = 0.0
		result = "BUST"
	elif p["is_blackjack"] and not d["is_blackjack"]:
		mult = 2.5
		result = "BLACKJACK"
	elif d["is_blackjack"] and not p["is_blackjack"]:
		mult = 0.0
		result = "DEALER_BJ"
	elif d["is_bust"] or int(p["total"]) > int(d["total"]):
		mult = 2.0
		result = "WIN"
	elif int(p["total"]) == int(d["total"]):
		mult = 1.0
		result = "PUSH"
	else:
		mult = 0.0
		result = "LOSE"

	var payout: int = int(floor(float(wager) * mult + 0.5))
	return {
		"player_total": int(p["total"]),
		"dealer_total": int(d["total"]),
		"result": result,
		"mult": mult,
		"payout": payout,
		"won": payout > wager,
	}

static func start_round(wager: int, _choice: Variant, rng: SeededRNG) -> Dictionary:
	var shoe: Array = create_shuffled_shoe(rng, 6)
	var p_cards: Array = [shoe.pop_back(), shoe.pop_back()]
	var d_cards: Array = [shoe.pop_back(), shoe.pop_back()]
	var p_eval: Dictionary = evaluate_hand(p_cards)
	var d_eval: Dictionary = evaluate_hand(d_cards)
	var state: Dictionary = {
		"wager": wager,
		"shoe": shoe,
		"player_cards": p_cards,
		"dealer_cards": d_cards,
		"doubled": false,
	}
	var auto_settle: bool = bool(p_eval["is_blackjack"]) or bool(d_eval["is_blackjack"])
	var outcome: Dictionary = {}
	if auto_settle:
		outcome = settle_outcome(p_cards, d_cards, wager)
		outcome["player_cards"] = p_cards.duplicate(true)
		outcome["dealer_cards"] = d_cards.duplicate(true)
		outcome["hide_hole"] = false
	return {
		"state": state,
		"public_init": {
			"player_cards": p_cards.duplicate(true),
			"dealer_cards": d_cards.duplicate(true),
			"hide_hole": not auto_settle,
			"player_total": int(p_eval["total"]),
			"can_double": not auto_settle,
		},
		"auto_settle": auto_settle,
		"outcome": outcome,
	}

static func _finish_dealer_turn(state: Dictionary) -> Dictionary:
	var shoe: Array = state["shoe"]
	var d_cards: Array = state["dealer_cards"]
	var p_cards: Array = state["player_cards"]
	var p_eval: Dictionary = evaluate_hand(p_cards)
	if not bool(p_eval["is_bust"]):
		while int(evaluate_hand(d_cards)["total"]) < 17 and not shoe.is_empty():
			d_cards.append(shoe.pop_back())
	var outcome: Dictionary = settle_outcome(p_cards, d_cards, int(state["wager"]))
	outcome["player_cards"] = p_cards.duplicate(true)
	outcome["dealer_cards"] = d_cards.duplicate(true)
	outcome["hide_hole"] = false
	return outcome

static func step_round(state: Dictionary, action: String, _payload: Dictionary, _rng: SeededRNG) -> Dictionary:
	var s: Dictionary = state.duplicate(true)
	var shoe: Array = s["shoe"]
	var p_cards: Array = s["player_cards"]
	var d_cards: Array = s["dealer_cards"]
	var extra_wager: int = 0

	if action == "double" and p_cards.size() == 2 and not bool(s.get("doubled", false)):
		extra_wager = int(s["wager"])
		s["wager"] = int(s["wager"]) + extra_wager
		s["doubled"] = true
		if not shoe.is_empty():
			p_cards.append(shoe.pop_back())
		var out_d: Dictionary = _finish_dealer_turn(s)
		return {
			"state": s,
			"step_data": {
				"action": "double",
				"player_cards": p_cards.duplicate(true),
				"dealer_cards": d_cards.duplicate(true),
				"hide_hole": false,
				"player_total": int(evaluate_hand(p_cards)["total"]),
				"can_double": false,
			},
			"finished": true,
			"outcome": out_d,
			"extra_wager": extra_wager,
		}

	if action == "hit":
		if not shoe.is_empty():
			p_cards.append(shoe.pop_back())
		var p_eval: Dictionary = evaluate_hand(p_cards)
		var auto_done: bool = int(p_eval["total"]) >= 21
		var out_h: Dictionary = _finish_dealer_turn(s) if auto_done else {}
		return {
			"state": s,
			"step_data": {
				"action": "hit",
				"player_cards": p_cards.duplicate(true),
				"dealer_cards": d_cards.duplicate(true),
				"hide_hole": not auto_done,
				"player_total": int(p_eval["total"]),
				"can_double": false,
			},
			"finished": auto_done,
			"outcome": out_h,
			"extra_wager": 0,
		}

	if action == "stand":
		var out_s: Dictionary = _finish_dealer_turn(s)
		return {
			"state": s,
			"step_data": {
				"action": "stand",
				"player_cards": p_cards.duplicate(true),
				"dealer_cards": d_cards.duplicate(true),
				"hide_hole": false,
				"player_total": int(evaluate_hand(p_cards)["total"]),
				"can_double": false,
			},
			"finished": true,
			"outcome": out_s,
			"extra_wager": 0,
		}

	# Reject unknown/invalid actions (e.g. second double after hit) without ending the hand
	return {
		"state": s,
		"step_data": {},
		"finished": false,
		"outcome": {},
		"extra_wager": 0,
	}
