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
