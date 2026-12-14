class_name ItemRegistry
extends RefCounted

const SHOP_SHELF_SLOTS: int = 4
const SHOP_REROLL_COST: int = 2

const TUNING := {
	"angels_reel_chance": 0.60,
	"angels_reel_cap": 0.95,
	"devils_reel_win_chance": 0.55,
	"devils_reel_cap": 0.90,
	"devils_reel_mult": 3.0,
	"taser_max_bet_mult": 5.0,
	"taser_range_m": 7.5,
	"quota_gun_fraction": 0.33,
	"drink_profit_mult": 2.0,
	"drink_duration_sec": 30.0,
	"drink_wobble_rad": 0.14,
	"time_machine_rewind_sec": 60.0,
	"time_machine_sample_sec": 2.0,
	"camera_bonus_fraction": 0.35,
	"camera_window_sec": 20.0,
	"stake_holder_power_per_stack": 0.20,
	"mic_duration_sec": 25.0,
	"mic_radius": 6.5,
	"mic_max_profit_bonus": 0.60,
	"insurance_loss_reduction": 0.25,
	"insurance_cap": 0.75,
	"confidence_profit_bonus": 0.50,
	"holy_statue_radius": 7.5,
	"holy_statue_charges": 3,
	"bonus_draw_base_chance": 0.15,
	"bonus_draw_per_extra": 0.10,
	"bonus_draw_cap": 0.95,
}

const BODY_PARTS := {
	"eye": {
		"id": "eye",
		"name_key": "shredder.part.eye",
		"desc_key": "shredder.desc.eye",
		"sell_tickets": 3,
		"buyback_tickets": 4,
	},
	"mouth": {
		"id": "mouth",
		"name_key": "shredder.part.mouth",
		"desc_key": "shredder.desc.mouth",
		"sell_tickets": 3,
		"buyback_tickets": 4,
	},
	"body": {
		"id": "body",
		"name_key": "shredder.part.body",
		"desc_key": "shredder.desc.body",
		"sell_tickets": 5,
		"buyback_tickets": 6,
	},
}

const ITEMS: Array[Dictionary] = [
	{
		"id": "angels_reel",
		"type": "active",
		"ticket_cost": 3,
		"model_path": "res://assets/models/item_angels_reel.glb",
		"name_key": "item.angels_reel.name",
		"desc_key": "item.angels_reel.desc",
		"hand_grip_type": "cradle",
		"max_stack": 5,
		"color_hex": "#FEF08A",
	},
	{
		"id": "devils_reel",
		"type": "active",
		"ticket_cost": 3,
		"model_path": "res://assets/models/item_devils_reel.glb",
		"name_key": "item.devils_reel.name",
		"desc_key": "item.devils_reel.desc",
		"hand_grip_type": "cradle",
		"max_stack": 5,
		"color_hex": "#EF4444",
	},
	{
		"id": "taser",
		"type": "active",
		"ticket_cost": 4,
		"model_path": "res://assets/models/item_taser.glb",
		"name_key": "item.taser.name",
		"desc_key": "item.taser.desc",
		"hand_grip_type": "pistol",
		"max_stack": 5,
		"color_hex": "#38BDF8",
	},
	{
		"id": "mystery_box",
		"type": "active",
		"ticket_cost": 4,
		"model_path": "res://assets/models/item_mystery_box.glb",
		"name_key": "item.mystery_box.name",
		"desc_key": "item.mystery_box.desc",
		"hand_grip_type": "cradle",
		"max_stack": 5,
		"color_hex": "#C084FC",
	},
	{
		"id": "golden_chip",
		"type": "active",
		"ticket_cost": 4,
		"model_path": "res://assets/models/item_golden_chip.glb",
		"name_key": "item.golden_chip.name",
		"desc_key": "item.golden_chip.desc",
		"hand_grip_type": "cradle",
		"max_stack": 5,
		"color_hex": "#FACC15",
	},
	{
		"id": "quota_gun",
		"type": "active",
		"ticket_cost": 5,
		"model_path": "res://assets/models/item_quota_gun.glb",
		"name_key": "item.quota_gun.name",
		"desc_key": "item.quota_gun.desc",
		"hand_grip_type": "pistol",
		"max_stack": 3,
		"color_hex": "#F97316",
	},
	{
		"id": "drink",
		"type": "active",
		"ticket_cost": 5,
		"model_path": "res://assets/models/item_drink.glb",
		"name_key": "item.drink.name",
		"desc_key": "item.drink.desc",
		"hand_grip_type": "handle",
		"max_stack": 5,
		"color_hex": "#4ADE80",
	},
	{
		"id": "time_machine",
		"type": "active",
		"ticket_cost": 6,
		"model_path": "res://assets/models/item_time_machine.glb",
		"name_key": "item.time_machine.name",
		"desc_key": "item.time_machine.desc",
		"hand_grip_type": "cradle",
		"max_stack": 3,
		"color_hex": "#60A5FA",
	},
	{
		"id": "camera",
		"type": "active",
		"ticket_cost": 6,
		"model_path": "res://assets/models/item_camera.glb",
		"name_key": "item.camera.name",
		"desc_key": "item.camera.desc",
		"hand_grip_type": "cradle",
		"max_stack": 5,
		"color_hex": "#94A3B8",
	},
	{
		"id": "microphone",
		"type": "active",
		"ticket_cost": 6,
		"model_path": "res://assets/models/item_microphone.glb",
		"name_key": "item.microphone.name",
		"desc_key": "item.microphone.desc",
		"hand_grip_type": "handle",
		"max_stack": 5,
		"color_hex": "#F472B6",
	},
	{
		"id": "holy_statue",
		"type": "active",
		"ticket_cost": 7,
		"model_path": "res://assets/models/item_holy_statue.glb",
		"name_key": "item.holy_statue.name",
		"desc_key": "item.holy_statue.desc",
		"hand_grip_type": "cradle",
		"max_stack": 5,
		"color_hex": "#FDE047",
	},
	{
		"id": "stake_holder",
		"type": "passive",
		"ticket_cost": 6,
		"model_path": "res://assets/models/item_stake_holder.glb",
		"name_key": "item.stake_holder.name",
		"desc_key": "item.stake_holder.desc",
		"hand_grip_type": "cradle",
		"max_stack": 10,
		"color_hex": "#A78BFA",
	},
	{
		"id": "insurance",
		"type": "passive",
		"ticket_cost": 7,
		"model_path": "res://assets/models/item_insurance.glb",
		"name_key": "item.insurance.name",
		"desc_key": "item.insurance.desc",
		"hand_grip_type": "cradle",
		"max_stack": 10,
		"color_hex": "#2DD4BF",
	},
	{
		"id": "gamblers_confidence",
		"type": "passive",
		"ticket_cost": 7,
		"model_path": "res://assets/models/item_gamblers_confidence.glb",
		"name_key": "item.gamblers_confidence.name",
		"desc_key": "item.gamblers_confidence.desc",
		"hand_grip_type": "cradle",
		"max_stack": 10,
		"color_hex": "#FB923C",
	},
	{
		"id": "bonus_draw",
		"type": "passive",
		"ticket_cost": 8,
		"model_path": "res://assets/models/item_bonus_draw.glb",
		"name_key": "item.bonus_draw.name",
		"desc_key": "item.bonus_draw.desc",
		"hand_grip_type": "cradle",
		"max_stack": 10,
		"color_hex": "#34D399",
	},
]

static var _by_id: Dictionary = {}

static func _ensure_index() -> void:
	if _by_id.is_empty():
		for item in ITEMS:
			_by_id[str(item["id"])] = item

static func get_all_items() -> Array[Dictionary]:
	return ITEMS

static func get_item(item_id: String) -> Dictionary:
	_ensure_index()
	return _by_id.get(item_id, {})

static func has_item(item_id: String) -> bool:
	_ensure_index()
	return _by_id.has(item_id)

static func is_passive(item_id: String) -> bool:
	var it := get_item(item_id)
	return not it.is_empty() and str(it["type"]) == "passive"

static func is_active(item_id: String) -> bool:
	var it := get_item(item_id)
	return not it.is_empty() and str(it["type"]) == "active"

static func get_active_ids() -> Array[String]:
	var out: Array[String] = []
	for it in ITEMS:
		if str(it["type"]) == "active":
			out.append(str(it["id"]))
	return out

static func get_passive_ids() -> Array[String]:
	var out: Array[String] = []
	for it in ITEMS:
		if str(it["type"]) == "passive":
			out.append(str(it["id"]))
	return out

static func get_body_part(part_id: String) -> Dictionary:
	return BODY_PARTS.get(part_id, {})

static func roll_shop_stock(rng: SeededRNG, count: int = SHOP_SHELF_SLOTS) -> Array[Dictionary]:
	var pool: Array = []
	for it in ITEMS:
		pool.append(it)
	var shuffled: Array = rng.shuffle(pool)
	var out: Array[Dictionary] = []
	for i in range(mini(count, shuffled.size())):
		var def: Dictionary = shuffled[i]
		out.append({
			"slot": i,
			"id": str(def["id"]),
			"ticket_cost": int(def["ticket_cost"]),
			"in_box": false,
			"purchased": false,
		})
	return out
