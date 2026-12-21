class_name ItemManager
extends Node

signal inventory_changed
signal item_used(item_id: String, result: Dictionary)
signal drink_wobble_changed(roll_rad: float, intensity: float)
signal taser_applied(machine_id: String, max_bet_mult: float)
signal golden_chip_changed(machine_id: String, armed: bool)
signal time_rewound(snapshot: Dictionary)
signal holy_statue_deployed(pos: Vector3, radius: float, charges: int)
signal toast_requested(message: String)

var rng: SeededRNG = SeededRNG.new("items-default")
var body_effects: BodyPartEffects = null

# Inventory entries: { "uid": String, "id": String }
var inventory: Array[Dictionary] = []
var _uid_counter: int = 0

# Active runtime effects & timers
var drink_timer: float = 0.0
var drink_elapsed: float = 0.0
var mic_timer: float = 0.0
var mic_level: float = 0.0
var mic_manual_boost: float = 0.0

var golden_chip_armed: bool = false
var golden_chip_machine: String = ""
var taser_machines: Dictionary = {} # machine_id -> float max_bet_mult

# Recent win/loss tracking (Angel's Reel, Devil's Reel, Camera)
var last_loss: int = 0
var last_win: int = 0
var last_win_time_sec: float = -9999.0
var clock_sec: float = 0.0

# Time Machine 60s rolling snapshot ring buffer (sampled every 2s in casino)
var snapshots: Array[Dictionary] = []
var _snapshot_accum: float = 0.0

# Deployed Holy Statues: { "pos": Vector3, "radius": float, "charges": int, "node": Node3D }
var holy_statues: Array[Dictionary] = []
var _mic_aura_node: Node3D = null
var _world_parent: Node3D = null

func configure(p_seed: String, p_body_effects: BodyPartEffects = null, p_world_parent: Node3D = null) -> void:
	rng = SeededRNG.new(p_seed + "::items")
	body_effects = p_body_effects
	_world_parent = p_world_parent

func reset_day_effects() -> void:
	drink_timer = 0.0
	drink_elapsed = 0.0
	mic_timer = 0.0
	mic_level = 0.0
	mic_manual_boost = 0.0
	golden_chip_armed = false
	golden_chip_machine = ""
	taser_machines.clear()
	last_loss = 0
	last_win = 0
	last_win_time_sec = -9999.0
	snapshots.clear()
	_snapshot_accum = 0.0
	for st in holy_statues:
		var n := st.get("node", null) as Node
		if is_instance_valid(n):
			n.queue_free()
	holy_statues.clear()
	if is_instance_valid(_mic_aura_node):
		_mic_aura_node.visible = false
	drink_wobble_changed.emit(0.0, 0.0)

func reset_run() -> void:
	inventory.clear()
	reset_day_effects()
	inventory_changed.emit()

# ── Inventory Helpers ────────────────────────────────────────────────────────
func grant_item(item_id: String) -> Dictionary:
	if not ItemRegistry.has_item(item_id):
		return {}
	var def := ItemRegistry.get_item(item_id)
	var max_stack: int = int(def.get("max_stack", 10))
	if count_item(item_id) >= max_stack:
		return {}
	_uid_counter += 1
	var entry := {
		"uid": "it_%d_%s" % [_uid_counter, item_id],
		"id": item_id,
	}
	inventory.append(entry)
	inventory_changed.emit()
	return entry

func consume_item_by_uid(uid: String) -> bool:
	for i in range(inventory.size()):
		if str(inventory[i]["uid"]) == uid:
			inventory.remove_at(i)
			inventory_changed.emit()
			return true
	return false

func consume_first_of(item_id: String) -> bool:
	for i in range(inventory.size()):
		if str(inventory[i]["id"]) == item_id:
			inventory.remove_at(i)
			inventory_changed.emit()
			return true
	return false

func count_item(item_id: String) -> int:
	var c: int = 0
	for it in inventory:
		if str(it["id"]) == item_id:
			c += 1
	return c

func get_active_items() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for it in inventory:
		if ItemRegistry.is_active(str(it["id"])):
			out.append(it)
	return out

func get_passive_counts() -> Dictionary:
	var counts: Dictionary = {}
	for it in inventory:
		var id := str(it["id"])
		if ItemRegistry.is_passive(id):
			counts[id] = int(counts.get(id, 0)) + 1
	return counts

## Stake Holder power scaling: 1.0 + 0.20 * stacks
func get_power_multiplier() -> float:
	var stacks: int = count_item("stake_holder")
	return 1.0 + float(stacks) * float(ItemRegistry.TUNING["stake_holder_power_per_stack"])

func get_effective_max_bet(machine_id: String, base_max_bet: int) -> int:
	if not taser_machines.has(machine_id):
		return base_max_bet
	var mult: float = float(taser_machines[machine_id])
	return int(round(float(base_max_bet) * mult))

func is_golden_chip_armed_for(machine_id: String) -> bool:
	if not golden_chip_armed:
		return false
	return golden_chip_machine.is_empty() or golden_chip_machine == machine_id

func has_any_recovery_item() -> bool:
	if count_item("golden_chip") > 0:
		return true
	if golden_chip_armed:
		if golden_chip_machine.is_empty():
			return true
		var gs := get_node_or_null("/root/GameState") if is_inside_tree() else null
		if gs == null:
			return true
		var mdict: Dictionary = gs.get("machines")
		if mdict.has(golden_chip_machine):
			return true
	if count_item("time_machine") > 0 and not snapshots.is_empty():
		return true
	if count_item("angels_reel") > 0 and last_loss > 0:
		return true
	if count_item("quota_gun") > 0 and (body_effects == null or not body_effects.get_owned_parts().is_empty()):
		return true
	return false

# ── Time Machine 60s Rolling Snapshot Buffer ─────────────────────────────────
func record_snapshot(snap: Dictionary) -> void:
	var entry := snap.duplicate(true)
	entry["t"] = clock_sec
	entry["last_loss"] = last_loss
	entry["last_win"] = last_win
	snapshots.append(entry)
	var window: float = float(ItemRegistry.TUNING["time_machine_rewind_sec"])
	var cutoff: float = clock_sec - window
	while snapshots.size() > 2 and float(snapshots[1]["t"]) < cutoff:
		snapshots.remove_at(0)

func get_rewind_snapshot() -> Dictionary:
	if snapshots.is_empty():
		return {}
	return snapshots[0].duplicate(true)

# ── Tick / Timers / Drink Wobble / Mic Aura ──────────────────────────────────
func tick(delta: float, in_casino: bool = false, snapshot_provider: Callable = Callable(), player_pos: Vector3 = Vector3.ZERO) -> void:
	clock_sec += delta
	if in_casino and snapshot_provider.is_valid():
		_snapshot_accum += delta
		var interval: float = float(ItemRegistry.TUNING["time_machine_sample_sec"])
		if _snapshot_accum >= interval:
			_snapshot_accum = 0.0
			var snap_val: Variant = snapshot_provider.call()
			if typeof(snap_val) == TYPE_DICTIONARY:
				record_snapshot(snap_val)

	if drink_timer > 0.0:
		drink_timer = maxf(0.0, drink_timer - delta)
		drink_elapsed += delta
		var amp: float = float(ItemRegistry.TUNING["drink_wobble_rad"])
		var roll_rad: float = sin(drink_elapsed * 4.0) * amp if drink_timer > 0.0 else 0.0
		var intensity: float = clampf(drink_timer / 4.0, 0.0, 1.0) if drink_timer > 0.0 else 0.0
		drink_wobble_changed.emit(roll_rad, intensity)
	elif drink_elapsed > 0.0:
		drink_elapsed = 0.0
		drink_wobble_changed.emit(0.0, 0.0)

	if mic_timer > 0.0:
		mic_timer = maxf(0.0, mic_timer - delta)
		mic_manual_boost = maxf(0.0, mic_manual_boost - delta * 0.8)
		if is_instance_valid(_mic_aura_node):
			_mic_aura_node.visible = mic_timer > 0.0
			_mic_aura_node.global_position = Vector3(player_pos.x, 0.05, player_pos.z)

func get_drunk_roll() -> float:
	if drink_timer <= 0.0:
		return 0.0
	return sin(drink_elapsed * 4.0) * float(ItemRegistry.TUNING["drink_wobble_rad"])

func set_mic_hum_boost(active: bool) -> void:
	if active and mic_timer > 0.0:
		mic_manual_boost = 1.0

# ── Host-Authoritative Bet Modifier Resolution ───────────────────────────────
## Order:
## 1. Loss (payout < wager): Golden Chip -> Holy Statue -> Insurance -> update last_loss
## 2. Win (payout > wager): Gambler's Confidence + Drink + Microphone -> update last_win -> Bonus Draw
func apply_bet_modifiers(wager: int, payout: int, won: bool, player_pos: Vector3 = Vector3.ZERO, machine_id: String = "", actual_deduct: int = -1) -> Dictionary:
	var T: Dictionary = ItemRegistry.TUNING
	var power: float = get_power_multiplier()
	var final_payout: int = payout
	var ticket_drops: int = 0
	var notes: Array[String] = []

	var chip_applies := is_golden_chip_armed_for(machine_id)
	var effective_cost: int = actual_deduct if actual_deduct >= 0 else wager
	var loss_avoided: bool = false
	var avoided_amount: int = 0

	if payout < wager:
		var loss: int = wager - payout
		if chip_applies:
			golden_chip_armed = false
			golden_chip_machine = ""
			if actual_deduct >= 0:
				final_payout = mini(wager, maxi(payout, actual_deduct))
			else:
				final_payout = wager
			avoided_amount = loss if actual_deduct == 0 else maxi(0, final_payout - payout)
			notes.append("golden_chip_saved")
			golden_chip_changed.emit(machine_id, false)
		else:
			var statue := _find_holy_statue_at(player_pos)
			if not statue.is_empty():
				statue["charges"] = int(statue["charges"]) - 1
				final_payout = wager
				avoided_amount = maxi(0, final_payout - payout)
				notes.append("holy_statue_blocked")
				if int(statue["charges"]) <= 0:
					_remove_holy_statue(statue)
			else:
				var ins_stacks: int = count_item("insurance")
				if ins_stacks > 0:
					var pct: float = minf(float(T["insurance_cap"]), float(T["insurance_loss_reduction"]) * float(ins_stacks) * power)
					var saved: int = int(round(float(loss) * pct))
					final_payout += saved
					avoided_amount = saved
					notes.append("insurance_saved")
		var net_loss: int = maxi(0, effective_cost - final_payout)
		loss_avoided = (net_loss == 0)
		if net_loss > 0:
			last_loss = net_loss
	elif payout == wager:
		if chip_applies:
			golden_chip_armed = false
			golden_chip_machine = ""
			# Free bet push: return only what was actually deducted (0 for a free bet) so pushes can't mint cash
			final_payout = actual_deduct if actual_deduct > 0 else 0
			notes.append("golden_chip_push")
			golden_chip_changed.emit(machine_id, false)
	elif payout > wager:
		var profit: int = payout - wager
		var extra_mult: float = 1.0

		var conf_stacks: int = count_item("gamblers_confidence")
		if conf_stacks > 0:
			extra_mult += float(T["confidence_profit_bonus"]) * float(conf_stacks) * power
			notes.append("confidence_boost")

		if drink_timer > 0.0:
			extra_mult += (float(T["drink_profit_mult"]) - 1.0) * power
			notes.append("drink_boost")

		var has_mouth: bool = true if body_effects == null else body_effects.can_use_microphone()
		if mic_timer > 0.0 and has_mouth:
			var lvl: float = maxf(0.25, maxf(mic_level, mic_manual_boost))
			extra_mult += float(T["mic_max_profit_bonus"]) * lvl * power
			notes.append("mic_boost")

		var boosted_profit: int = int(round(float(profit) * extra_mult))
		final_payout = wager + boosted_profit
		last_win = boosted_profit
		last_win_time_sec = clock_sec

		var bd_stacks: int = count_item("bonus_draw")
		if bd_stacks > 0:
			var chance: float = minf(
				float(T["bonus_draw_cap"]),
				(float(T["bonus_draw_base_chance"]) + float(bd_stacks - 1) * float(T["bonus_draw_per_extra"])) * power
			)
			if rng.next() < chance:
				ticket_drops = 1
				notes.append("bonus_draw_ticket")

	if chip_applies and golden_chip_armed:
		golden_chip_armed = false
		golden_chip_machine = ""
		golden_chip_changed.emit(machine_id, false)

	return {
		"final_payout": final_payout,
		"ticket_drops": ticket_drops,
		"notes": notes,
		"power": power,
		"loss_avoided": loss_avoided,
		"avoided_amount": avoided_amount,
	}

# ── Host-Authoritative Active Item Execution (All 11 Active Items) ───────────
## ctx keys (all optional):
##   uid: String, bank: int, quota: int, machine_id: String,
##   in_casino: bool, player_pos: Vector3, player_name: String
func use_item(item_id: String, ctx: Dictionary = {}) -> Dictionary:
	if not ItemRegistry.is_active(item_id):
		return {"ok": false, "consumed": false, "error_key": "item.err.not_active"}

	var uid: String = str(ctx.get("uid", ""))
	if uid.is_empty():
		for it in inventory:
			if str(it["id"]) == item_id:
				uid = str(it["uid"])
				break
	if uid.is_empty():
		return {"ok": false, "consumed": false, "error_key": "item.err.not_owned"}

	var T: Dictionary = ItemRegistry.TUNING
	var power: float = get_power_multiplier()
	var in_casino: bool = bool(ctx.get("in_casino", true))
	var res := {
		"ok": true,
		"item_id": item_id,
		"consumed": true,
		"bank_delta": 0,
		"power": power,
	}

	match item_id:
		"angels_reel":
			if last_loss <= 0:
				return {"ok": false, "consumed": false, "error_key": "item.err.no_loss"}
			var chance: float = minf(float(T["angels_reel_cap"]), float(T["angels_reel_chance"]) * power)
			var hit: bool = rng.next() < chance
			if hit:
				res["bank_delta"] = last_loss
				res["refunded"] = last_loss
				res["hit"] = true
				last_loss = 0
			else:
				res["hit"] = false
				res["refunded"] = 0

		"devils_reel":
			if last_win <= 0:
				return {"ok": false, "consumed": false, "error_key": "item.err.no_win"}
			if int(ctx.get("bank", 1)) <= 0:
				return {"ok": false, "consumed": false, "error_key": "keypad.not_enough_money"}
			var chance: float = minf(float(T["devils_reel_cap"]), float(T["devils_reel_win_chance"]) * power)
			var hit: bool = rng.next() < chance
			if hit:
				var bonus: int = int(round(float(last_win) * (float(T["devils_reel_mult"]) - 1.0) * power))
				res["bank_delta"] = bonus
				res["hit"] = true
			else:
				res["bank_delta"] = -last_win
				res["hit"] = false
			last_win = 0

		"taser":
			if not in_casino:
				return {"ok": false, "consumed": false, "error_key": "item.err.casino_only"}
			var mid: String = str(ctx.get("machine_id", ""))
			if mid.is_empty():
				return {"ok": false, "consumed": false, "error_key": "item.err.need_machine"}
			if taser_machines.has(mid):
				return {"ok": false, "consumed": false, "error_key": "keypad.taser_boost"}
			var mult: float = float(T["taser_max_bet_mult"]) * power
			taser_machines[mid] = mult
			res["machine_id"] = mid
			res["max_bet_mult"] = mult
			taser_applied.emit(mid, mult)

		"mystery_box":
			var pool: Array = []
			for def in ItemRegistry.ITEMS:
				var did := str(def["id"])
				if did != "mystery_box" and count_item(did) < int(def.get("max_stack", 10)):
					pool.append(did)
			if pool.is_empty():
				return {"ok": false, "consumed": false, "error_key": "item.err.unknown"}
			var prize_id: String = str(rng.pick(pool))
			consume_item_by_uid(uid)
			var granted := grant_item(prize_id)
			res["prize_id"] = prize_id
			res["granted_uid"] = str(granted.get("uid", ""))
			item_used.emit(item_id, res)
			return res

		"golden_chip":
			if not in_casino:
				return {"ok": false, "consumed": false, "error_key": "item.err.casino_only"}
			if golden_chip_armed:
				return {"ok": false, "consumed": false, "error_key": "keypad.golden_chip"}
			var mid: String = str(ctx.get("machine_id", ""))
			golden_chip_armed = true
			golden_chip_machine = mid
			res["machine_id"] = mid
			golden_chip_changed.emit(mid, true)

		"quota_gun":
			var sacrificed: String = ""
			if body_effects != null:
				sacrificed = body_effects.sacrifice_next_part()
				if sacrificed.is_empty():
					return {"ok": false, "consumed": false, "error_key": "item.err.no_body_parts"}
			var quota_val: int = int(ctx.get("quota", 1200))
			var payout: int = int(round(float(quota_val) * float(T["quota_gun_fraction"]) * power))
			res["bank_delta"] = payout
			res["sacrificed_part"] = sacrificed

		"drink":
			var dur: float = float(T["drink_duration_sec"]) * power
			drink_timer = maxf(drink_timer, dur)
			res["duration_sec"] = dur

		"time_machine":
			if snapshots.is_empty():
				return {"ok": false, "consumed": false, "error_key": "item.err.no_snapshot"}
			var snap := get_rewind_snapshot()
			last_loss = int(snap.get("last_loss", 0))
			last_win = int(snap.get("last_win", 0))
			res["snapshot"] = snap
			res["rewound_bank"] = int(snap.get("bank", 0))
			res["rewound_timer"] = float(snap.get("timer_remaining", 0.0))
			time_rewound.emit(snap)

		"camera":
			var age: float = clock_sec - last_win_time_sec
			if last_win <= 0 or age > float(T["camera_window_sec"]):
				return {"ok": false, "consumed": false, "error_key": "item.err.camera_expired"}
			var bonus: int = int(round(float(last_win) * float(T["camera_bonus_fraction"]) * power))
			res["bank_delta"] = bonus
			last_win = 0

		"microphone":
			if body_effects != null and not body_effects.can_use_microphone():
				return {"ok": false, "consumed": false, "error_key": "item.err.need_mouth"}
			var dur: float = float(T["mic_duration_sec"]) * power
			mic_timer = maxf(mic_timer, dur)
			res["duration_sec"] = dur
			res["radius"] = float(T["mic_radius"])
			_ensure_mic_aura_visual()

		"holy_statue":
			if not in_casino:
				return {"ok": false, "consumed": false, "error_key": "item.err.casino_only"}
			var pos: Vector3 = ctx.get("player_pos", Vector3.ZERO)
			var radius: float = float(T["holy_statue_radius"]) * sqrt(power)
			var charges: int = maxi(1, int(round(float(T["holy_statue_charges"]) * power)))
			var node := _spawn_holy_statue_visual(pos, radius)
			holy_statues.append({
				"pos": pos,
				"radius": radius,
				"charges": charges,
				"node": node,
			})
			res["pos"] = pos
			res["radius"] = radius
			res["charges"] = charges
			holy_statue_deployed.emit(pos, radius, charges)

		_:
			return {"ok": false, "consumed": false, "error_key": "item.err.unknown"}

	consume_item_by_uid(uid)
	item_used.emit(item_id, res)
	return res

# ── Internal 3D Aura & Statue Helpers (Zero Shadow Casting!) ─────────────────
func _find_holy_statue_at(pos: Vector3) -> Dictionary:
	for st in holy_statues:
		if int(st["charges"]) <= 0:
			continue
		var sp: Vector3 = st["pos"]
		var d: float = Vector2(pos.x - sp.x, pos.z - sp.z).length()
		if d <= float(st["radius"]):
			return st
	return {}

func _remove_holy_statue(statue: Dictionary) -> void:
	var n := statue.get("node", null) as Node
	if is_instance_valid(n):
		n.queue_free()
	holy_statues.erase(statue)

func _spawn_holy_statue_visual(pos: Vector3, radius: float) -> Node3D:
	if _world_parent == null or not is_instance_valid(_world_parent):
		return null
	var root := Node3D.new()
	root.name = "DeployedHolyStatue"
	root.position = Vector3(pos.x, 0.0, pos.z)
	var sc: PackedScene = load("res://assets/models/item_holy_statue.glb")
	if sc != null:
		var m := sc.instantiate() as Node3D
		m.scale = Vector3.ONE * 3.6
		_disable_shadows_recursive(m)
		root.add_child(m)
	var ring := _build_aura_ring(radius, Color("#FDE047"))
	root.add_child(ring)
	_world_parent.add_child(root)
	return root

func _ensure_mic_aura_visual() -> void:
	if _world_parent == null or not is_instance_valid(_world_parent):
		return
	if _mic_aura_node == null or not is_instance_valid(_mic_aura_node):
		_mic_aura_node = _build_aura_ring(float(ItemRegistry.TUNING["mic_radius"]), Color("#F472B6"))
		_mic_aura_node.name = "MicrophoneAura"
		_world_parent.add_child(_mic_aura_node)
	_mic_aura_node.visible = true

func _build_aura_ring(radius: float, col: Color) -> Node3D:
	var g := Node3D.new()
	var mi := MeshInstance3D.new()
	var tm := TorusMesh.new()
	tm.inner_radius = maxf(0.1, radius - 0.14)
	tm.outer_radius = radius
	tm.rings = 24
	tm.ring_segments = 6
	mi.mesh = tm
	mi.position.y = 0.05
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(col.r, col.g, col.b, 0.78)
	mat.emission_enabled = true
	mat.emission = col
	mat.emission_energy_multiplier = 1.2
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mi.material_override = mat
	g.add_child(mi)
	return g

static func _disable_shadows_recursive(node: Node) -> void:
	if node is GeometryInstance3D:
		(node as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for ch in node.get_children():
		_disable_shadows_recursive(ch)

func to_save_dict() -> Dictionary:
	var inv_out: Array = []
	for it in inventory:
		inv_out.append({"uid": str(it.get("uid", "")), "id": str(it.get("id", ""))})
	return {
		"inventory": inv_out,
		"uid_counter": _uid_counter,
		"taser_machines": taser_machines.duplicate(true),
		"golden_chip_armed": golden_chip_armed,
		"golden_chip_machine": golden_chip_machine,
	}

func from_save_dict(d: Dictionary) -> void:
	reset_run()
	_uid_counter = int(d.get("uid_counter", 0))
	var inv_in = d.get("inventory", [])
	if typeof(inv_in) == TYPE_ARRAY:
		for entry in inv_in:
			if typeof(entry) == TYPE_DICTIONARY:
				var iid := str(entry.get("id", ""))
				if ItemRegistry.has_item(iid):
					var uid := str(entry.get("uid", ""))
					if uid.is_empty():
						_uid_counter += 1
						uid = "it_%d_%s" % [_uid_counter, iid]
					inventory.append({"uid": uid, "id": iid})
	var tm = d.get("taser_machines", {})
	if typeof(tm) == TYPE_DICTIONARY:
		taser_machines = (tm as Dictionary).duplicate(true)
	golden_chip_armed = bool(d.get("golden_chip_armed", false))
	golden_chip_machine = str(d.get("golden_chip_machine", ""))
	inventory_changed.emit()
