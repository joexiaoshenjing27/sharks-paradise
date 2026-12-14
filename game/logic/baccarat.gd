class_name BaccaratLogic
extends RefCounted

const RANKS: Array[String] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
const SUITS: Array[String] = ["♠", "♥", "♦", "♣"]
const VALID_SPOTS: Array[String] = ["player", "banker", "tie"]

const PAYOUT_PLAYER: float = 2.0
const PAYOUT_BANKER: float = 1.95
const PAYOUT_TIE: float = 9.0

static func normalize_spot(choice: Variant) -> String:
	var raw := ""
	if typeof(choice) == TYPE_DICTIONARY:
		var d: Dictionary = choice
		raw = str(d.get("spot", d.get("spotId", d.get("bet_spot", ""))))
	elif choice != null:
		raw = str(choice)
	raw = raw.strip_edges().to_lower()
	if raw in VALID_SPOTS:
		return raw
	return "player"

static func is_valid_choice(choice: Variant) -> bool:
	var raw := ""
	if typeof(choice) == TYPE_DICTIONARY:
		var d: Dictionary = choice
		raw = str(d.get("spot", d.get("spotId", d.get("bet_spot", ""))))
	elif choice != null:
		raw = str(choice)
	return raw.strip_edges().to_lower() in VALID_SPOTS

static func create_shoe(rng: SeededRNG, decks: int = 8) -> Array:
	var shoe: Array = []
	for _d in range(decks):
		for suit in SUITS:
			for rank in RANKS:
				shoe.append({"rank": rank, "suit": suit})
	return rng.shuffle(shoe)

static func card_points(rank: String) -> int:
	if rank == "A":
		return 1
	if rank == "10" or rank == "J" or rank == "Q" or rank == "K":
		return 0
	return int(rank)

static func hand_total(cards: Array) -> int:
	var sum: int = 0
	for c in cards:
		var cd: Dictionary = c
		sum += card_points(str(cd.get("rank", "0")))
	return sum % 10

## Authentic Punto Banco Banker 3rd-card draw tableau.
## p3_points == -1 means Player stood on 2 cards.
static func should_banker_draw(banker_init: int, p3_points: int) -> bool:
	if p3_points < 0:
		return banker_init <= 5
	if banker_init <= 2:
		return true
	if banker_init == 3:
		return p3_points != 8
	if banker_init == 4:
		return p3_points >= 2 and p3_points <= 7
	if banker_init == 5:
		return p3_points >= 4 and p3_points <= 7
	if banker_init == 6:
		return p3_points == 6 or p3_points == 7
	return false

## Resolves an official Punto Banco hand from a pre-ordered card array (index 0 drawn first).
static func resolve_from_cards(cards_stream: Array, wager: int, bet_spot: String) -> Dictionary:
	var spot := normalize_spot(bet_spot)
	var cursor: int = 0
	var p_cards: Array = [cards_stream[cursor], cards_stream[cursor + 2]]
	var b_cards: Array = [cards_stream[cursor + 1], cards_stream[cursor + 3]]
	cursor = 4

	var deal_order: Array = [
		{"who": "player", "card": p_cards[0]},
		{"who": "banker", "card": b_cards[0]},
		{"who": "player", "card": p_cards[1]},
		{"who": "banker", "card": b_cards[1]},
	]

	var p_init: int = hand_total(p_cards)
	var b_init: int = hand_total(b_cards)
	var is_natural: bool = (p_init >= 8 or b_init >= 8)

	if not is_natural:
		var p3_val: int = -1
		if p_init <= 5:
			var p3: Dictionary = cards_stream[cursor]
			cursor += 1
			p_cards.append(p3)
			deal_order.append({"who": "player", "card": p3})
			p3_val = card_points(str(p3["rank"]))

		if should_banker_draw(b_init, p3_val):
			var b3: Dictionary = cards_stream[cursor]
			cursor += 1
			b_cards.append(b3)
			deal_order.append({"who": "banker", "card": b3})

	var p_total: int = hand_total(p_cards)
	var b_total: int = hand_total(b_cards)
	var winner := "tie"
	if p_total > b_total:
		winner = "player"
	elif b_total > p_total:
		winner = "banker"

	var mult: float = 0.0
	if spot == "tie":
		mult = PAYOUT_TIE if winner == "tie" else 0.0
	elif spot == "player":
		if winner == "player":
			mult = PAYOUT_PLAYER
		elif winner == "tie":
			mult = 1.0
	else:
		if winner == "banker":
			mult = PAYOUT_BANKER
		elif winner == "tie":
			mult = 1.0

	var payout: int = int(floor(float(wager) * mult + 0.5))
	var is_push: bool = (winner == "tie" and spot != "tie")
	return {
		"game": "baccarat",
		"player_cards": p_cards,
		"banker_cards": b_cards,
		"deal_order": deal_order,
		"player_total": p_total,
		"banker_total": b_total,
		"is_natural": is_natural,
		"winner": winner,
		"bet_spot": spot,
		"mult": mult,
		"payout": payout,
		"won": payout > wager,
		"push": is_push,
	}

static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var shoe := create_shoe(rng, 8)
	var top_six: Array = []
	for _i in range(6):
		top_six.append(shoe.pop_back())
	return resolve_from_cards(top_six, wager, normalize_spot(choice))
