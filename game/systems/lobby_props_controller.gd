class_name LobbyPropsController
extends Node3D

signal shop_stock_changed(stock: Array)
signal checkout_completed(item_ids: Array, total_cost: int)
signal sketchy_delivered(item_ids: Array)
signal hoop_scored(total_hoops: int)
signal test_buddy_whacked(hit_count: int)
signal toast_requested(msg: String)

const BAT_COOLDOWN_SEC: float = 0.45
const HOOP_SCORE_RADIUS: float = 0.44
const HOOP_COOLDOWN_SEC: float = 1.2

# Shop state
var shop_stock: Array[Dictionary] = []
var purchased_for_elevator: Array[String] = []
var sketchy_collected: bool = false
var held_shop_slot: int = -1

# Lobby sport & toy state
var hoops_scored: int = 0
var test_buddy_hits: int = 0
var _hoop_cooldown: float = 0.0
var _bat_cooldown: float = 0.0

# Wired 3D references
var _trailer_root: Node3D = null
var _slot_nodes: Array[Node3D] = []
var _slot_item_visuals: Dictionary = {} # slot_idx -> Node3D
var _checkout_anchor: Node3D = null
var _checkout_proxy: InteractProxy = null
var _checkout_lbl: Label3D = null
var _shredder_rollers: Array[Node3D] = []
var _hoop_sensor_pos: Vector3 = Vector3.ZERO
var _has_hoop_sensor: bool = false
var _ball_return_pos: Vector3 = Vector3(-1.5, 0.4, 9.5)
var _spawn_ball_cb: Callable = Callable()
var _tracked_ball: Node3D = null
var _ball_beacon: MeshInstance3D = null

# Test Buddy spring-back state
var _buddy_pivot: Node3D = null
var _buddy_angle: Vector2 = Vector2.ZERO # pitch (x), roll (z)
var _buddy_vel: Vector2 = Vector2.ZERO

# Body Shredder UI Modal
var _shredder_modal: CanvasLayer = null
var _shredder_body_effects: BodyPartEffects = null
var _ticket_getter: Callable = Callable()
var _ticket_delta_cb: Callable = Callable()
var _shredder_rows: Dictionary = {}
var _shredder_tickets_lbl: Label = null

var _rng: SeededRNG = SeededRNG.new("lobby-shop")
var _reroll_count: int = 0

func _play_sfx(sfx_name: String, pitch: float = 0.0) -> void:
	if is_inside_tree():
		var au := get_node_or_null("/root/Audio")
		if au != null and au.has_method("play_sfx"):
			au.call("play_sfx", sfx_name, pitch)

func _get_gs() -> Node:
	return get_node_or_null("/root/GameState") if is_inside_tree() else null

# ── Shop Logic (Headless-Testable & 3D-Synced) ───────────────────────────────
func roll_shop_stock(day_seed: String) -> Array[Dictionary]:
	_rng = SeededRNG.new(day_seed + "::shop::" + str(_reroll_count))
	shop_stock = ItemRegistry.roll_shop_stock(_rng, ItemRegistry.SHOP_SHELF_SLOTS)
	held_shop_slot = -1
	_rebuild_trailer_slot_visuals()
	_refresh_checkout_label()
	shop_stock_changed.emit(shop_stock)
	return shop_stock

func pickup_shelf_item(slot_idx: int, player: Node = null) -> Dictionary:
	if slot_idx < 0 or slot_idx >= shop_stock.size():
		return {"ok": false, "error_key": "shop.err_invalid_slot"}
	var entry: Dictionary = shop_stock[slot_idx]
	if bool(entry["purchased"]):
		return {"ok": false, "error_key": "shop.err_sold"}
	if held_shop_slot >= 0 and held_shop_slot != slot_idx:
		return_held_shop_item()
	held_shop_slot = slot_idx
	entry["in_box"] = false
	shop_stock[slot_idx] = entry
	var def := ItemRegistry.get_item(str(entry["id"]))
	if player != null and player.has_method("pickup_item"):
		player.call("pickup_item", "shop_item:" + str(entry["id"]), str(def.get("model_path", "")))
	_refresh_slot_visual_transform(slot_idx)
	return {"ok": true, "slot": slot_idx, "id": str(entry["id"])}

func drop_held_item_into_checkout(player: Node = null) -> Dictionary:
	if held_shop_slot < 0 or held_shop_slot >= shop_stock.size():
		return {"ok": false, "error_key": "shop.err_nothing_held"}
	var slot_idx := held_shop_slot
	var entry: Dictionary = shop_stock[slot_idx]
	entry["in_box"] = true
	shop_stock[slot_idx] = entry
	held_shop_slot = -1
	if player != null:
		if player.has_method("clear_held_item"):
			player.call("clear_held_item")
		else:
			player.set("held_item_type", "")
			player.set("held_item_scene", "")
	_refresh_slot_visual_transform(slot_idx)
	_refresh_checkout_label()
	shop_stock_changed.emit(shop_stock)
	return {"ok": true, "slot": slot_idx, "id": str(entry["id"])}

func return_held_shop_item(player: Node = null) -> bool:
	if held_shop_slot < 0 or held_shop_slot >= shop_stock.size():
		return false
	var slot_idx := held_shop_slot
	held_shop_slot = -1
	shop_stock[slot_idx]["in_box"] = false
	if player != null:
		if player.has_method("clear_held_item"):
			player.call("clear_held_item")
		else:
			player.set("held_item_type", "")
			player.set("held_item_scene", "")
	_refresh_slot_visual_transform(slot_idx)
	_refresh_checkout_label()
	return true

func handle_q_on_shop_item(player: Node, hovered_node: Node = null) -> Dictionary:
	if held_shop_slot < 0 or held_shop_slot >= shop_stock.size():
		return {"ok": false, "action": "none"}
	var near_box := (hovered_node != null and hovered_node == _checkout_proxy)
	if not near_box and player is Node3D:
		var ref_node: Node3D = _checkout_anchor if _checkout_anchor != null else _trailer_root
		if ref_node != null and is_instance_valid(ref_node):
			var dist := (player as Node3D).global_position.distance_to(ref_node.global_position)
			if dist <= 5.2:
				near_box = true
	if near_box:
		var res := drop_held_item_into_checkout(player)
		if bool(res.get("ok", false)):
			_play_sfx("btn_press")
			toast_requested.emit(tr("shop.placed_in_box"))
			res["action"] = "checkout"
		return res
	var ret := return_held_shop_item(player)
	if ret:
		_play_sfx("key_click")
		toast_requested.emit(tr("shop.returned_to_shelf"))
	return {"ok": ret, "action": "returned"}

func get_checkout_total_cost() -> int:
	var total: int = 0
	for entry in shop_stock:
		if bool(entry["in_box"]) and not bool(entry["purchased"]):
			total += int(entry["ticket_cost"])
	return total

func buy_checkout_items(current_tickets: int) -> Dictionary:
	var to_buy: Array[Dictionary] = []
	var total_cost: int = 0
	for entry in shop_stock:
		if bool(entry["in_box"]) and not bool(entry["purchased"]):
			to_buy.append(entry)
			total_cost += int(entry["ticket_cost"])
	if to_buy.is_empty():
		return {"ok": false, "error_key": "shop.err_empty_box", "ticket_delta": 0, "new_tickets": current_tickets}
	if current_tickets < total_cost:
		return {"ok": false, "error_key": "shop.err_no_tickets", "ticket_delta": 0, "new_tickets": current_tickets}

	var bought_ids: Array[String] = []
	for entry in to_buy:
		entry["purchased"] = true
		entry["in_box"] = false
		var id := str(entry["id"])
		bought_ids.append(id)
		purchased_for_elevator.append(id)
		_refresh_slot_visual_transform(int(entry["slot"]))

	sketchy_collected = false
	_refresh_checkout_label()
	checkout_completed.emit(bought_ids, total_cost)
	shop_stock_changed.emit(shop_stock)
	return {
		"ok": true,
		"bought_ids": bought_ids,
		"total_cost": total_cost,
		"ticket_delta": -total_cost,
		"new_tickets": current_tickets - total_cost,
	}

func reroll_shop(current_tickets: int, day_seed: String, player: Node = null) -> Dictionary:
	var cost: int = ItemRegistry.SHOP_REROLL_COST
	if current_tickets < cost:
		return {"ok": false, "error_key": "shop.err_no_tickets", "ticket_delta": 0, "new_tickets": current_tickets}
	if held_shop_slot >= 0 and player != null:
		if player.has_method("clear_held_item"):
			player.call("clear_held_item")
		else:
			player.set("held_item_type", "")
			player.set("held_item_scene", "")
	_reroll_count += 1
	var fresh := roll_shop_stock(day_seed)
	return {
		"ok": true,
		"stock": fresh,
		"ticket_delta": -cost,
		"new_tickets": current_tickets - cost,
	}

# ── Elevator Sketchy Guy Delivery ────────────────────────────────────────────
func collect_sketchy_items(item_manager: ItemManager) -> Dictionary:
	if sketchy_collected or purchased_for_elevator.is_empty():
		return {"ok": false, "delivered": [], "already_collected": sketchy_collected}
	var delivered: Array[String] = []
	for id in purchased_for_elevator:
		if item_manager != null:
			item_manager.grant_item(id)
		delivered.append(id)
	purchased_for_elevator.clear()
	sketchy_collected = true
	sketchy_delivered.emit(delivered)
	return {"ok": true, "delivered": delivered}

func wire_sketchy_guy(sketchy_node: Node3D, item_manager: ItemManager) -> void:
	if sketchy_node == null:
		return
	ItemManager._disable_shadows_recursive(sketchy_node)
	InteractProxy.attach(sketchy_node, Vector3(0.95, 1.95, 0.95), "elevator.sketchy", func(_p):
		var res := collect_sketchy_items(item_manager)
		if bool(res["ok"]):
			_play_sfx("win")
			toast_requested.emit("%s (+%d)" % [tr("elevator.sketchy_delivered"), (res["delivered"] as Array).size()])
		else:
			_play_sfx("key_click")
			var k := "elevator.sketchy_done" if bool(res["already_collected"]) else "elevator.sketchy_empty"
			toast_requested.emit(tr(k))
	, "", Vector3(0.0, 0.98, 0.0))

# ── 3D Wiring: Item Trailer ──────────────────────────────────────────────────
func wire_item_trailer(trailer_root: Node3D, day_seed: String, ticket_getter: Callable, ticket_delta_cb: Callable) -> void:
	_trailer_root = trailer_root
	_ticket_getter = ticket_getter
	_ticket_delta_cb = ticket_delta_cb
	ItemManager._disable_shadows_recursive(trailer_root)

	_slot_nodes.clear()
	for i in range(ItemRegistry.SHOP_SHELF_SLOTS):
		var sn := trailer_root.find_child("ItemSlot_%d" % i, true, false) as Node3D
		if sn != null:
			_slot_nodes.append(sn)
	_checkout_anchor = trailer_root.find_child("CheckoutAnchor", true, false) as Node3D

	var checkout_box := trailer_root.find_child("CheckoutBox", true, false) as Node3D
	if checkout_box != null:
		_checkout_proxy = InteractProxy.attach(checkout_box, Vector3(0.95, 0.55, 0.75), "shop.checkout_box", func(p):
			var res := drop_held_item_into_checkout(p)
			if bool(res["ok"]):
				_play_sfx("btn_press")
				toast_requested.emit(tr("shop.placed_in_box"))
			else:
				_play_sfx("key_click")
				toast_requested.emit(tr(str(res["error_key"])))
		)
		if _checkout_proxy != null and _checkout_proxy.has_method("set_front_facing"):
			_checkout_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.10)
		_checkout_lbl = Label3D.new()
		_checkout_lbl.font = UiFonts.main_font()
		_checkout_lbl.font_size = 34
		_checkout_lbl.pixel_size = 0.0028
		_checkout_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		_checkout_lbl.modulate = Color("#FFD23F")
		_checkout_lbl.outline_size = 6
		_checkout_lbl.outline_modulate = Color("#0F0C18")
		_checkout_lbl.position = Vector3(0.0, 0.55, 0.0)
		checkout_box.add_child(_checkout_lbl)

	var buy_btn := trailer_root.find_child("BuyButton", true, false) as Node3D
	if buy_btn != null:
		var buy_proxy := InteractProxy.attach(buy_btn, Vector3(0.45, 0.25, 0.35), "shop.buy_btn", func(_p):
			var cur_tix: int = int(_ticket_getter.call()) if _ticket_getter.is_valid() else 0
			var res := buy_checkout_items(cur_tix)
			if bool(res["ok"]):
				if _ticket_delta_cb.is_valid():
					_ticket_delta_cb.call(int(res["ticket_delta"]), "Item Trailer")
				_play_sfx("coin")
				toast_requested.emit(tr("shop.bought_ok"))
			else:
				_play_sfx("lose")
				toast_requested.emit(tr(str(res["error_key"])))
		)
		if buy_proxy != null and buy_proxy.has_method("set_front_facing"):
			buy_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.10)
		var buy_lbl := Label3D.new()
		buy_lbl.font = UiFonts.main_font()
		buy_lbl.font_size = 30
		buy_lbl.pixel_size = 0.0025
		buy_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		buy_lbl.modulate = Color("#4ADE80")
		buy_lbl.outline_size = 6
		buy_lbl.outline_modulate = Color("#0F0C18")
		buy_lbl.position = Vector3(0.0, 0.28, 0.0)
		buy_lbl.text = tr("shop.buy_btn")
		buy_btn.add_child(buy_lbl)

	var reroll_btn := trailer_root.find_child("RerollButton", true, false) as Node3D
	if reroll_btn != null:
		var rr_proxy := InteractProxy.attach(reroll_btn, Vector3(0.45, 0.25, 0.35), "shop.reroll_btn", func(p):
			var cur_tix: int = int(_ticket_getter.call()) if _ticket_getter.is_valid() else 0
			var res := reroll_shop(cur_tix, day_seed, p)
			if bool(res["ok"]):
				if _ticket_delta_cb.is_valid():
					_ticket_delta_cb.call(int(res["ticket_delta"]), "Shop Reroll")
				_play_sfx("btn_press")
				toast_requested.emit(tr("shop.rerolled"))
			else:
				_play_sfx("lose")
				toast_requested.emit(tr(str(res["error_key"])))
		)
		if rr_proxy != null and rr_proxy.has_method("set_front_facing"):
			rr_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.10)

	roll_shop_stock(day_seed)

func _rebuild_trailer_slot_visuals() -> void:
	for k in _slot_item_visuals.keys():
		var old_n := _slot_item_visuals[k] as Node
		if is_instance_valid(old_n):
			old_n.queue_free()
	_slot_item_visuals.clear()

	if _trailer_root == null or _slot_nodes.is_empty():
		return

	for i in range(mini(shop_stock.size(), _slot_nodes.size())):
		var entry: Dictionary = shop_stock[i]
		var def := ItemRegistry.get_item(str(entry["id"]))
		var holder := Node3D.new()
		holder.name = "ShelfItem_%d" % i
		var sc: PackedScene = load(str(def.get("model_path", "")))
		if sc != null:
			var mesh_root := sc.instantiate() as Node3D
			mesh_root.scale = Vector3.ONE * 1.18
			ItemManager._disable_shadows_recursive(mesh_root)
			holder.add_child(mesh_root)
		var slot_idx := i
		var label_txt := "%s (%d)" % [tr(str(def["name_key"])), int(entry["ticket_cost"])]
		InteractProxy.attach(holder, Vector3(0.42, 0.48, 0.42), "", func(p):
			var res := pickup_shelf_item(slot_idx, p)
			if bool(res["ok"]):
				_play_sfx("btn_press")
				toast_requested.emit(tr("shop.picked_item"))
		, label_txt)
		_slot_nodes[i].add_child(holder)
		_slot_item_visuals[i] = holder

func _refresh_slot_visual_transform(slot_idx: int) -> void:
	var n := _slot_item_visuals.get(slot_idx, null) as Node3D
	if n == null or not is_instance_valid(n):
		return
	var entry: Dictionary = shop_stock[slot_idx]
	if bool(entry["purchased"]) or held_shop_slot == slot_idx:
		n.visible = false
		return
	n.visible = true
	if bool(entry["in_box"]) and _checkout_anchor != null:
		var box_idx: int = slot_idx % 4
		var ox: float = -0.18 + float(box_idx % 2) * 0.36
		var oz: float = -0.14 + float(box_idx / 2) * 0.28
		n.global_position = _checkout_anchor.global_position + Vector3(ox, 0.02, oz)
		n.scale = Vector3.ONE * 0.72
	else:
		n.position = Vector3.ZERO
		n.scale = Vector3.ONE

func _refresh_checkout_label() -> void:
	if _checkout_lbl == null or not is_instance_valid(_checkout_lbl):
		return
	var cnt := 0
	var total := 0
	for entry in shop_stock:
		if bool(entry["in_box"]) and not bool(entry["purchased"]):
			cnt += 1
			total += int(entry["ticket_cost"])
	if cnt > 0:
		_checkout_lbl.text = "%s (%d · %d %s)" % [tr("shop.checkout_box"), cnt, total, tr("save.tickets_fmt")]
	else:
		_checkout_lbl.text = tr("shop.checkout_box")

# ── 3D Wiring: Body Shredder + Terminal Modal ────────────────────────────────
func wire_body_shredder(shredder_root: Node3D, body_effects: BodyPartEffects, ticket_getter: Callable, ticket_delta_cb: Callable) -> void:
	_shredder_body_effects = body_effects
	_ticket_getter = ticket_getter
	_ticket_delta_cb = ticket_delta_cb
	ItemManager._disable_shadows_recursive(shredder_root)
	_shredder_rollers.clear()
	for rname in ["Roller_L", "Roller_R"]:
		var r := shredder_root.find_child(rname, true, false) as Node3D
		if r != null:
			_shredder_rollers.append(r)
	var shred_proxy := InteractProxy.attach(shredder_root, Vector3(2.1, 2.0, 1.7), "lobby.shredder", func(_p):
		_play_sfx("btn_press")
		open_shredder_modal()
	, "", Vector3(0.0, 1.0, 0.0))
	if shred_proxy != null and shred_proxy.has_method("set_front_facing"):
		shred_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.15)

func _input(event: InputEvent) -> void:
	if _shredder_modal != null and _shredder_modal.visible:
		if event is InputEventKey and event.pressed and not event.echo:
			var k := event as InputEventKey
			if k.keycode == KEY_ESCAPE:
				close_shredder_modal()
				get_viewport().set_input_as_handled()

func open_shredder_modal() -> void:
	if _shredder_modal == null:
		_build_shredder_modal()
	_refresh_shredder_modal()
	_shredder_modal.visible = true
	var gs := _get_gs()
	if gs != null:
		gs.set("ui_modal_open", true)
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func close_shredder_modal() -> void:
	if _shredder_modal != null:
		_shredder_modal.visible = false
	var gs := _get_gs()
	if gs != null:
		gs.set("ui_modal_open", false)
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)

func _build_shredder_modal() -> void:
	_shredder_modal = CanvasLayer.new()
	_shredder_modal.name = "BodyShredderModal"
	_shredder_modal.layer = 50
	_shredder_modal.visible = false
	add_child(_shredder_modal)

	var backdrop := ColorRect.new()
	backdrop.anchor_right = 1.0
	backdrop.anchor_bottom = 1.0
	backdrop.color = Color(0.04, 0.02, 0.06, 0.72)
	_shredder_modal.add_child(backdrop)

	var center := CenterContainer.new()
	center.anchor_right = 1.0
	center.anchor_bottom = 1.0
	_shredder_modal.add_child(center)

	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(560, 0)
	panel.theme = ThemeBuilder.get_theme()
	center.add_child(panel)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	panel.add_child(vb)

	var title := Label.new()
	title.text = tr("shredder.title")
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_font_size_override("font_size", 28)
	title.modulate = Color("#FACC15")
	vb.add_child(title)

	_shredder_tickets_lbl = Label.new()
	_shredder_tickets_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(_shredder_tickets_lbl)

	for pid in BodyPartEffects.PART_ORDER:
		var def := ItemRegistry.get_body_part(pid)
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)
		vb.add_child(row)

		var info_vb := VBoxContainer.new()
		info_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info_vb)

		var name_lbl := Label.new()
		name_lbl.text = tr(str(def["name_key"]))
		info_vb.add_child(name_lbl)

		var desc_lbl := Label.new()
		desc_lbl.text = tr(str(def["desc_key"]))
		desc_lbl.add_theme_font_size_override("font_size", 14)
		desc_lbl.modulate = Color(0.82, 0.84, 0.92)
		info_vb.add_child(desc_lbl)

		var btn := Button.new()
		btn.custom_minimum_size = Vector2(180, 44)
		var part_id := pid
		btn.pressed.connect(func(): _on_shredder_part_pressed(part_id))
		row.add_child(btn)
		_shredder_rows[pid] = btn

	var close_btn := Button.new()
	close_btn.text = tr("settings.close")
	close_btn.pressed.connect(close_shredder_modal)
	vb.add_child(close_btn)

func _refresh_shredder_modal() -> void:
	if _shredder_body_effects == null:
		return
	var gs := _get_gs()
	var fallback_tix: int = int(gs.get("tickets")) if gs != null else 0
	var cur_tix: int = int(_ticket_getter.call()) if _ticket_getter.is_valid() else fallback_tix
	if _shredder_tickets_lbl != null:
		_shredder_tickets_lbl.text = "%s: %d" % [tr("shredder.tickets"), cur_tix]
	for pid in _shredder_rows.keys():
		var btn := _shredder_rows[pid] as Button
		var def := ItemRegistry.get_body_part(str(pid))
		if _shredder_body_effects.has_part(str(pid)):
			btn.text = "%s (+%d)" % [tr("shredder.sell"), int(def["sell_tickets"])]
		else:
			btn.text = "%s (-%d)" % [tr("shredder.buyback"), int(def["buyback_tickets"])]

func _on_shredder_part_pressed(part_id: String) -> void:
	if _shredder_body_effects == null:
		return
	var gs := _get_gs()
	var fallback_tix: int = int(gs.get("tickets")) if gs != null else 0
	var cur_tix: int = int(_ticket_getter.call()) if _ticket_getter.is_valid() else fallback_tix
	var res: Dictionary
	if _shredder_body_effects.has_part(part_id):
		res = _shredder_body_effects.sell_part(part_id, cur_tix)
	else:
		res = _shredder_body_effects.buyback_part(part_id, cur_tix)
	if bool(res["ok"]):
		if _ticket_delta_cb.is_valid():
			_ticket_delta_cb.call(int(res["ticket_delta"]), "Body Shredder")
		_play_sfx("coin")
	else:
		_play_sfx("lose")
		toast_requested.emit(tr(str(res["error_key"])))
	_refresh_shredder_modal()

# ── 3D Wiring: Basketball Hoop & Ball Return ─────────────────────────────────
func wire_basketball_hoop(hoop_root: Node3D, return_pos: Vector3, spawn_ball_cb: Callable) -> void:
	ItemManager._disable_shadows_recursive(hoop_root)
	_ball_return_pos = return_pos
	_spawn_ball_cb = spawn_ball_cb
	var sensor := hoop_root.find_child("HoopSensorAnchor", true, false) as Node3D
	if sensor != null:
		_hoop_sensor_pos = sensor.global_position
		_has_hoop_sensor = true
	var ret_btn := hoop_root.find_child("ReturnButton", true, false) as Node3D
	if ret_btn != null:
		InteractProxy.attach(ret_btn, Vector3(0.35, 0.35, 0.30), "lobby.ball_return", func(_p):
			return_basketball()
		)

func register_basketball(ball_node: Node3D) -> void:
	_tracked_ball = ball_node
	if ball_node != null:
		ItemManager._disable_shadows_recursive(ball_node)
		# Floating orange finder beacon above loose ball
		_ball_beacon = MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.0
		cm.bottom_radius = 0.09
		cm.height = 0.18
		cm.radial_segments = 6
		_ball_beacon.mesh = cm
		_ball_beacon.position = Vector3(0, 0.42, 0)
		_ball_beacon.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var m := StandardMaterial3D.new()
		m.albedo_color = Color("#F97316")
		m.emission_enabled = true
		m.emission = Color("#F97316")
		m.emission_energy_multiplier = 1.4
		_ball_beacon.material_override = m
		ball_node.add_child(_ball_beacon)

func track_basketball(ball_node: Node3D) -> void:
	register_basketball(ball_node)

func return_basketball() -> void:
	if is_instance_valid(_tracked_ball):
		_tracked_ball.queue_free()
		_tracked_ball = null
	if _spawn_ball_cb.is_valid():
		_spawn_ball_cb.call(_ball_return_pos)
	_play_sfx("btn_press")
	toast_requested.emit(tr("lobby.ball_returned"))

# ── 3D Wiring: Baseball Bat & Test Buddy Knockdown Spring-Back ───────────────
var _buddy_root: Node3D = null

func wire_test_buddy(buddy_root: Node3D) -> void:
	ItemManager._disable_shadows_recursive(buddy_root)
	_buddy_root = buddy_root
	_buddy_pivot = buddy_root.find_child("BuddyPivot", true, false) as Node3D
	InteractProxy.attach(buddy_root, Vector3(0.95, 1.75, 0.95), "lobby.test_buddy", func(p):
		var forward := Vector3(0, 0, -1)
		if p is Node3D:
			forward = -(p as Node3D).global_transform.basis.z
		whack_test_buddy(forward, 14.0)
	, "", Vector3(0.0, 0.88, 0.0))

func try_bat_whack(origin: Vector3, forward: Vector3) -> bool:
	if _buddy_root == null or not is_instance_valid(_buddy_root):
		return false
	var target_pos := _buddy_root.global_position + Vector3(0.0, 0.95, 0.0)
	var to_buddy := target_pos - origin
	var dist := to_buddy.length()
	if dist > 4.2:
		return false
	var dir := forward.normalized()
	var aim_dot := dir.dot(to_buddy.normalized()) if dist > 0.05 else 1.0
	if aim_dot < 0.25:
		return false
	return whack_test_buddy(dir, 16.0)

func whack_test_buddy(hit_dir: Vector3, strength: float = 12.0) -> bool:
	if _bat_cooldown > 0.0:
		return false
	_bat_cooldown = BAT_COOLDOWN_SEC
	test_buddy_hits += 1
	var dir2 := Vector2(hit_dir.x, hit_dir.z)
	if dir2.length_squared() < 0.001:
		dir2 = Vector2(0.0, -1.0)
	dir2 = dir2.normalized()
	_buddy_vel += Vector2(dir2.y * strength, -dir2.x * strength)
	_play_sfx("win", 0.05)
	test_buddy_whacked.emit(test_buddy_hits)
	toast_requested.emit(tr("lobby.buddy_whack"))
	return true

func _process(delta: float) -> void:
	# Spin Body Shredder rollers slowly
	for i in range(_shredder_rollers.size()):
		var r := _shredder_rollers[i]
		if is_instance_valid(r):
			r.rotate_x(delta * (2.6 if i == 0 else -2.6))

	# Bat cooldown
	if _bat_cooldown > 0.0:
		_bat_cooldown = maxf(0.0, _bat_cooldown - delta)

	# Test Buddy damped spring-back physics
	if _buddy_pivot != null and is_instance_valid(_buddy_pivot):
		var k: float = 28.0
		var c: float = 4.2
		var acc := -_buddy_angle * k - _buddy_vel * c
		_buddy_vel += acc * delta
		_buddy_angle += _buddy_vel * delta
		_buddy_angle.x = clampf(_buddy_angle.x, -1.35, 1.35)
		_buddy_angle.y = clampf(_buddy_angle.y, -1.35, 1.35)
		_buddy_pivot.rotation.x = _buddy_angle.x
		_buddy_pivot.rotation.z = _buddy_angle.y

	# Basketball hoop rim score detection
	if _hoop_cooldown > 0.0:
		_hoop_cooldown = maxf(0.0, _hoop_cooldown - delta)
	elif _has_hoop_sensor and is_instance_valid(_tracked_ball):
		var dist := _tracked_ball.global_position.distance_to(_hoop_sensor_pos)
		if dist <= HOOP_SCORE_RADIUS:
			_hoop_cooldown = HOOP_COOLDOWN_SEC
			hoops_scored += 1
			_play_sfx("win")
			hoop_scored.emit(hoops_scored)
			toast_requested.emit("%s (%d)" % [tr("lobby.hoop_swish"), hoops_scored])
