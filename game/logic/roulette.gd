class_name RouletteLogic
extends RefCounted

const ROULETTE_WHEEL: Array[int] = [
	0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
	5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
]

const ROULETTE_RED: Dictionary = {
	1: true, 3: true, 5: true, 7: true, 9: true, 12: true, 14: true, 16: true, 18: true,
	19: true, 21: true, 23: true, 25: true, 27: true, 30: true, 32: true, 34: true, 36: true,
}

static func get_color(num: int) -> String:
	if num == 0:
		return "green"
	return "red" if ROULETTE_RED.has(num) else "black"

static func is_spot_winner(spot_id: String, num: int) -> bool:
	if spot_id.begins_with("num:"):
		return int(spot_id.substr(4)) == num
	if num == 0:
		return false
	match spot_id:
		"red":
			return ROULETTE_RED.has(num)
		"black":
			return not ROULETTE_RED.has(num)
		"even":
			return num % 2 == 0
		"odd":
			return num % 2 == 1
		"low":
			return num >= 1 and num <= 18
		"high":
			return num >= 19 and num <= 36
		"dozen1":
			return num >= 1 and num <= 12
		"dozen2":
			return num >= 13 and num <= 24
		"dozen3":
			return num >= 25 and num <= 36
		"col1":
			return num % 3 == 1
		"col2":
			return num % 3 == 2
		"col3":
			return num % 3 == 0
		_:
			return false

static func get_spot_multiplier(spot_id: String) -> int:
	if spot_id.begins_with("num:"):
		return 36
	if spot_id.begins_with("dozen") or spot_id.begins_with("col"):
		return 3
	return 2

static func resolve_spin(bets: Dictionary, rng: SeededRNG) -> Dictionary:
	var pocket_index: int = rng.int_range(0, ROULETTE_WHEEL.size() - 1)
	var number: int = ROULETTE_WHEEL[pocket_index]
	var color: String = get_color(number)

	var total_bet: int = 0
	var payout: int = 0
	var winning_spots: Array[String] = []
	var losing_spots: Array[String] = []

	for spot_id in bets.keys():
		var amount: int = int(bets[spot_id])
		if amount <= 0:
			continue
		total_bet += amount
		if is_spot_winner(str(spot_id), number):
			payout += int(floor(float(amount * get_spot_multiplier(str(spot_id))) + 0.5))
			winning_spots.append(str(spot_id))
		else:
			losing_spots.append(str(spot_id))

	return {
		"pocket_index": pocket_index,
		"number": number,
		"color": color,
		"total_bet": total_bet,
		"payout": payout,
		"won": payout > total_bet,
		"mult": float(payout) / float(total_bet) if total_bet > 0 else 0.0,
		"winning_spots": winning_spots,
		"losing_spots": losing_spots,
	}

static func pocket_local_angle(pocket_index: int) -> float:
	return (float(pocket_index) / float(ROULETTE_WHEEL.size())) * TAU

static func target_ball_angle_for_pocket(pocket_index: int, wheel_rot_y: float) -> float:
	return pocket_local_angle(pocket_index) - wheel_rot_y

static func pocket_index_from_visual_angles(wheel_rot_y: float, ball_angle: float) -> int:
	var local_angle: float = fposmod(ball_angle + wheel_rot_y, TAU)
	var step: float = TAU / float(ROULETTE_WHEEL.size())
	return int(round(local_angle / step)) % ROULETTE_WHEEL.size()

static func normalize_choice_to_bets(wager: int, choice: Variant) -> Dictionary:
	var bets: Dictionary = {}
	if typeof(choice) == TYPE_STRING:
		var s: String = str(choice)
		if not s.is_empty():
			bets[s] = wager
	elif typeof(choice) == TYPE_ARRAY:
		var spots: Array[String] = []
		var seen: Dictionary = {}
		for v in choice:
			var sp: String = str(v)
			if not sp.is_empty() and not seen.has(sp):
				seen[sp] = true
				spots.append(sp)
		if not spots.is_empty():
			var base_amt: int = maxi(1, int(floor(float(wager) / float(spots.size()))))
			var rem: int = maxi(0, wager - base_amt * spots.size())
			for i in range(spots.size()):
				bets[spots[i]] = base_amt + (rem if i == 0 else 0)
	elif typeof(choice) == TYPE_DICTIONARY:
		for k in choice.keys():
			var amt: int = int(choice[k])
			if amt > 0:
				bets[str(k)] = amt
	return bets

static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var bets: Dictionary = normalize_choice_to_bets(wager, choice)
	if bets.is_empty():
		bets["red"] = wager
	return resolve_spin(bets, rng)
