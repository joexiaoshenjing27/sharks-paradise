class_name MineSweeperController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 3

var _mine_count: int = MineSweeperLogic.DEFAULT_MINE_COUNT
var _is_active: bool = false
var _gems_found: int = 0
var _current_mult: float = 0.0
var _next_mult: float = 1.21
var _busted: bool = false
var _anim_t: float = 0.0

var _tiles: Array[MeshInstance3D] = []
var _tile_labels: Array[Label3D] = []
var _tile_revealed: Array[bool] = []
var _choice_nodes: Dictionary = {} # int mine_count -> MeshInstance3D
var _choice_labels: Dictionary = {} # int mine_count -> Label3D
var _cashout_node: MeshInstance3D
var _cashout_lbl: Label3D
var _beacon_node: MeshInstance3D
var _hud_lbl: Label3D

var _mat_hidden: StandardMaterial3D
var _mat_gem: StandardMaterial3D
var _mat_mine: StandardMaterial3D
var _mat_opt_on: StandardMaterial3D
var _mat_opt_off: StandardMaterial3D
var _mat_cash_on: StandardMaterial3D
var _mat_cash_off: StandardMaterial3D
var _mat_beacon: StandardMaterial3D

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num
	_init_materials()
	if _model == null:
		return
	_wire_controls()
	_build_hud()
	apply_choice_visual(_mine_count)
	_reset_grid_visuals()
	refresh_language()

func _init_materials() -> void:
	_mat_hidden = _make_mat(Color("#4B5563"), Color.BLACK, 0.0, 0.65)
	_mat_gem = _make_mat(Color("#10B981"), Color("#34D399"), 1.05, 0.35)
	_mat_mine = _make_mat(Color("#DC2626"), Color("#FF3B30"), 1.25, 0.38)
	_mat_opt_on = _make_mat(Color("#EF4444"), Color("#F87171"), 0.95, 0.42)
	_mat_opt_off = _make_mat(Color("#451A1A"), Color.BLACK, 0.0, 0.78)
	_mat_cash_on = _make_mat(Color("#22C55E"), Color("#3EE06B"), 1.15, 0.42)
	_mat_cash_off = _make_mat(Color("#1F3A28"), Color.BLACK, 0.0, 0.80)
	_mat_beacon = _make_mat(Color("#EF4444"), Color("#FF3B30"), 1.30, 0.30)

func _make_mat(albedo: Color, emit: Color, emit_energy: float, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = albedo
	m.roughness = rough
	if emit_energy > 0.0:
		m.emission_enabled = true
		m.emission = emit
		m.emission_energy_multiplier = emit_energy
	return m

func _wire_controls() -> void:
	_tiles.clear()
	_tile_labels.clear()
	_tile_revealed.clear()

	# 5x5 = 25 lightweight culled tiles sharing materials
	for i in range(MineSweeperLogic.TOTAL_TILES):
		var idx := i
		var tnode := _model.find_child("Tile_%d" % i, true, false) as MeshInstance3D
		_tile_revealed.append(false)
		if tnode != null:
			tnode.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			tnode.visibility_range_end = 7.5
			tnode.material_override = _mat_hidden
			_tiles.append(tnode)
			InteractProxy.attach(
				tnode,
				Vector3(0.20, 0.07, 0.18),
				"ms.pick_tile",
				func(_p): _on_tile_clicked(idx)
			)
			var lbl := _make_label(34, 0.0022, 6.5)
			lbl.position = Vector3(0.0, 0.036, 0.0)
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			tnode.add_child(lbl)
			_tile_labels.append(lbl)
		else:
			_tiles.append(null)
			_tile_labels.append(null)

	# Mine count selector buttons (3 / 5 / 10 / 15)
	for opt in MineSweeperLogic.MINE_OPTIONS:
		var count_val: int = opt
		var n := _model.find_child("Choice_mines_%d" % count_val, true, false) as MeshInstance3D
		if n == null:
			continue
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		n.visibility_range_end = 12.0
		_choice_nodes[count_val] = n
		InteractProxy.attach(
			n,
			Vector3(0.26, 0.08, 0.18),
			"ms.mines_opt",
			func(_p): _request_choice(count_val)
		)
		var clbl := _make_label(30, 0.0022, 6.5)
		clbl.position = Vector3(0.0, 0.038, 0.0)
		clbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		n.add_child(clbl)
		_choice_labels[count_val] = clbl

	# Cash Out button
	_cashout_node = _model.find_child("Action_cashout", true, false) as MeshInstance3D
	if _cashout_node != null:
		_cashout_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_cashout_node.visibility_range_end = 12.0
		InteractProxy.attach(
			_cashout_node,
			Vector3(0.48, 0.09, 0.20),
			"ms.cash_out",
			func(_p): _request_action({"action": "cash_out"})
		)
		_cashout_lbl = _make_label(34, 0.0025, 6.5)
		_cashout_lbl.position = Vector3(0.0, 0.044, 0.0)
		_cashout_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		_cashout_node.add_child(_cashout_lbl)

	_beacon_node = _model.find_child("BeaconDome", true, false) as MeshInstance3D
	if _beacon_node != null:
		_beacon_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_beacon_node.visibility_range_end = 12.0
		_beacon_node.material_override = _mat_beacon

func _build_hud() -> void:
	var anchor := _model.find_child("HudAnchor", true, false) as Node3D
	if anchor != null:
		_hud_lbl = _make_label(34, 0.0028, 12.0)
		_hud_lbl.modulate = Color("#6EE7B7")
		_hud_lbl.position = Vector3(0.0, 0.0, 0.03)
		anchor.add_child(_hud_lbl)

func _make_label(font_size: int, pixel_size: float, vis_end: float) -> Label3D:
	var lbl := Label3D.new()
	lbl.font = UiFonts.main_font()
	lbl.font_size = font_size
	lbl.pixel_size = pixel_size
	lbl.outline_size = 0
	lbl.visibility_range_end = vis_end
	lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return lbl

func get_default_choice() -> Variant:
	return MineSweeperLogic.DEFAULT_MINE_COUNT

func needs_choice() -> bool:
	return false

func has_valid_choice(choice: Variant) -> bool:
	var v := MineSweeperLogic.normalize_mine_count(choice)
	return v in MineSweeperLogic.MINE_OPTIONS

func get_bet_button_key() -> String:
	return "btn.start"

func apply_choice_visual(choice: Variant) -> void:
	_mine_count = MineSweeperLogic.normalize_mine_count(choice)
	_next_mult = MineSweeperLogic.calc_multiplier(1, _mine_count)
	for opt in _choice_nodes.keys():
		var m := _choice_nodes[opt] as MeshInstance3D
		if m != null:
			m.material_override = _mat_opt_on if int(opt) == _mine_count else _mat_opt_off
	_refresh_hud()

func on_round_start(round_data: Dictionary) -> void:
	_is_active = true
	_busted = false
	if round_data.has("mine_count"):
		_mine_count = MineSweeperLogic.normalize_mine_count(round_data["mine_count"])
		apply_choice_visual(_mine_count)
	_gems_found = int(round_data.get("gems_found", 0))
	_current_mult = float(round_data.get("current_mult", 0.0))
	_next_mult = float(round_data.get("next_mult", MineSweeperLogic.calc_multiplier(1, _mine_count)))
	_reset_grid_visuals()
	_update_cashout_visual(false)
	_refresh_hud()

func on_round_step(step_data: Dictionary) -> void:
	if not bool(step_data.get("valid", true)):
		return
	var act := str(step_data.get("action", ""))
	if act == "pick":
		var idx: int = int(step_data.get("tile", -1))
		var safe: bool = bool(step_data.get("safe", false))
		_gems_found = int(step_data.get("gems_found", _gems_found))
		_current_mult = float(step_data.get("current_mult", _current_mult))
		_next_mult = float(step_data.get("next_mult", _next_mult))
		if idx >= 0 and idx < _tiles.size():
			_set_tile_revealed(idx, "gem" if safe else "mine")
		if not safe:
			_busted = true
			if step_data.has("cells"):
				_reveal_all_cells(step_data["cells"])
			_update_cashout_visual(false)
		else:
			_update_cashout_visual(bool(step_data.get("can_cashout", _gems_found > 0)))
		_refresh_hud()

func on_round_end(end_data: Dictionary) -> void:
	_is_active = false
	_busted = bool(end_data.get("busted", _busted))
	_gems_found = int(end_data.get("gems_found", _gems_found))
	_current_mult = float(end_data.get("mult", _current_mult))
	if end_data.has("cells"):
		_reveal_all_cells(end_data["cells"])
	_update_cashout_visual(false)
	_refresh_hud()

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not is_active and not _is_active and dist_to_player > 18.0:
		return
	_anim_t += delta
	if _mat_beacon != null:
		var pulse_speed: float = 10.0 if _busted else (5.0 if _is_active else 1.8)
		var base_e: float = 1.6 if _busted else (1.0 if _is_active else 0.45)
		_mat_beacon.emission_energy_multiplier = base_e + 0.55 * sin(_anim_t * pulse_speed)

func refresh_language() -> void:
	for opt in _choice_labels.keys():
		var lbl := _choice_labels[opt] as Label3D
		if lbl != null:
			lbl.text = "%d %s" % [int(opt), tr("ms.mines_short")]
	if _cashout_lbl != null:
		_cashout_lbl.text = tr("ms.cash_out")
	_refresh_hud()

func _reset_grid_visuals() -> void:
	for i in range(_tiles.size()):
		_tile_revealed[i] = false
		if _tiles[i] != null:
			_tiles[i].material_override = _mat_hidden
			_tiles[i].scale = Vector3.ONE
		if _tile_labels[i] != null:
			_tile_labels[i].text = ""

func _set_tile_revealed(idx: int, cell: String) -> void:
	if idx < 0 or idx >= _tiles.size():
		return
	_tile_revealed[idx] = true
	if _tiles[idx] != null:
		_tiles[idx].material_override = _mat_gem if cell == "gem" else _mat_mine
		_tiles[idx].scale = Vector3(0.92, 0.70, 0.92)
	if _tile_labels[idx] != null:
		_tile_labels[idx].text = tr("ms.icon.gem") if cell == "gem" else tr("ms.icon.mine")
		_tile_labels[idx].modulate = Color("#ECFDF5") if cell == "gem" else Color("#FEE2E2")

func _reveal_all_cells(cells: Array) -> void:
	for i in range(mini(_tiles.size(), cells.size())):
		if not _tile_revealed[i]:
			var c := str(cells[i])
			if c == "mine" or _busted:
				_set_tile_revealed(i, c)

func _update_cashout_visual(enabled: bool) -> void:
	if _cashout_node != null:
		_cashout_node.material_override = _mat_cash_on if enabled else _mat_cash_off

func _refresh_hud() -> void:
	if _hud_lbl == null:
		return
	var line1 := "%s: %d  |  %s: %d" % [tr("ms.hud.mines"), _mine_count, tr("ms.hud.gems"), _gems_found]
	var line2 := "%s: %.2f×  |  %s: %.2f×" % [tr("ms.hud.mult"), _current_mult, tr("ms.hud.next"), _next_mult]
	var status := tr("ms.status.ready")
	if _is_active:
		status = tr("ms.status.playing")
	elif _busted:
		status = tr("ms.status.boom")
	elif _current_mult > 0.0:
		status = tr("ms.status.cashed")
	_hud_lbl.text = "%s\n%s\n%s" % [line1, line2, status]

func _on_tile_clicked(idx: int) -> void:
	if not _is_active or idx < 0 or idx >= _tile_revealed.size() or _tile_revealed[idx]:
		return
	_request_action({"action": "pick", "tile": idx})

func _request_choice(val: Variant) -> void:
	if _is_active or _machine == null:
		return
	if _machine.has_method("request_choice"):
		_machine.call("request_choice", val)
	elif _machine.has_method("_pick_choice"):
		_machine.call("_pick_choice", val)

func _request_action(act_dict: Dictionary) -> void:
	if not _is_active or _machine == null:
		return
	if _machine.has_method("request_action"):
		_machine.call("request_action", act_dict)
