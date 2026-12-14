class_name KenoController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 2

var _blower_balls: Node3D
var _drawn_balls: Array[Node3D] = []
var _drawn_labels: Array[Label3D] = []
var _tile_labels: Dictionary = {}
var _screen_lbl: Label3D

var _selected: Array[int] = []
var _drawn: Array[int] = []
var _matched: Array[int] = []
var _animating: bool = false
var _anim_t: float = 0.0
var _revealed_count: int = 0

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_blower_balls = _model.find_child("BlowerBalls", true, false) as Node3D

	for i in range(5):
		var db := _model.find_child("DrawnBall_%d" % i, true, false) as Node3D
		_drawn_balls.append(db)
		if db != null:
			db.visible = false
			var bl := Label3D.new()
			bl.font = UiFonts.main_font()
			bl.font_size = 34
			bl.pixel_size = 0.0018
			bl.text = ""
			bl.modulate = Color("#0F172A")
			bl.outline_size = 0
			bl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			bl.visibility_range_end = 10.0
			bl.position = Vector3(0.0, 0.0, 0.056)
			db.add_child(bl)
			_drawn_labels.append(bl)
		else:
			_drawn_labels.append(null)

	# Wire 20 tile empties (Choice_1..20)
	for num in range(1, 21):
		var node := _model.find_child("Choice_%d" % num, true, false) as Node3D
		if node != null:
			var n := num
			var proxy := InteractProxy.attach(node, Vector3(0.22, 0.05, 0.12), "", func(_p): _toggle_number(n), str(num))
			proxy.set("proxy_kind", "choice")
			proxy.set_meta("proxy_kind", "choice")
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 34
			lbl.pixel_size = 0.0016
			lbl.text = str(num)
			lbl.modulate = Color("#CBD5E1")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 6.5
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			lbl.position = Vector3(0.0, 0.008, 0.0)
			node.add_child(lbl)
			_tile_labels[num] = lbl

	var sa := _model.find_child("ScreenAnchor", true, false) as Node3D
	if sa != null:
		_screen_lbl = Label3D.new()
		_screen_lbl.font = UiFonts.main_font()
		_screen_lbl.font_size = 28
		_screen_lbl.pixel_size = 0.0020
		_screen_lbl.modulate = Color("#5EEAD4")
		_screen_lbl.outline_size = 0
		_screen_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_screen_lbl.visibility_range_end = 12.0
		sa.add_child(_screen_lbl)
	_update_screen()

func _toggle_number(num: int) -> void:
	var next: Array[int] = _selected.duplicate()
	var idx := next.find(num)
	if idx >= 0:
		next.remove_at(idx)
	else:
		if next.size() >= KenoLogic.MAX_PICKS:
			next.pop_front()
		next.append(num)
	next.sort()
	Audio.play_sfx("key_click")
	var payload: Variant = next if not next.is_empty() else null
	if _machine != null and _machine.has_method("request_choice"):
		_machine.call("request_choice", payload)
	else:
		Net.request_set_choice(_machine_id, payload)

func _update_tile_colors() -> void:
	for num in _tile_labels.keys():
		var lbl: Label3D = _tile_labels[num]
		if lbl == null:
			continue
		var is_sel := _selected.has(num)
		var is_hit := _matched.has(num)
		var is_drawn := _drawn.has(num)
		if is_hit:
			lbl.modulate = Color("#4ADE80")
		elif is_sel:
			lbl.modulate = Color("#38BDF8")
		elif is_drawn:
			lbl.modulate = Color("#F59E0B")
		else:
			lbl.modulate = Color("#CBD5E1")

func _update_screen() -> void:
	if _screen_lbl == null:
		return
	var cnt := _selected.size()
	if cnt == 0:
		_screen_lbl.text = tr("keno.pick_hint")
		return
	var tbl: Array = KenoLogic.PAYOUTS.get(cnt, KenoLogic.PAYOUTS[5])
	var parts: Array[String] = []
	for h in range(1, tbl.size()):
		parts.append("%d:%sx" % [h, str(tbl[h])])
	_screen_lbl.text = "%s: %d/5\n%s" % [tr("keno.picks"), cnt, " ".join(parts)]

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return true

func has_valid_choice(choice: Variant) -> bool:
	var picks := KenoLogic.normalize_picks(choice)
	return picks.size() >= 1 and picks.size() <= KenoLogic.MAX_PICKS

func get_bet_button_key() -> String:
	return "btn.draw"

func apply_choice_visual(choice: Variant) -> void:
	_selected = KenoLogic.normalize_picks(choice)
	_drawn.clear()
	_matched.clear()
	_update_tile_colors()
	_update_screen()

func on_round_start(round_data: Dictionary) -> void:
	_animating = true
	_anim_t = 0.0
	_revealed_count = 0
	_drawn.clear()
	_matched.clear()
	var d_arr: Array = round_data.get("drawn", [])
	for v in d_arr:
		_drawn.append(int(v))
	var m_arr: Array = round_data.get("matched", [])
	for v in m_arr:
		_matched.append(int(v))
	for db in _drawn_balls:
		if db != null:
			db.visible = false
	_update_tile_colors()

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	_drawn.clear()
	for v in end_data.get("drawn", []):
		_drawn.append(int(v))
	_matched.clear()
	for v in end_data.get("matched", []):
		_matched.append(int(v))
	for i in range(mini(5, _drawn.size())):
		if _drawn_balls[i] != null:
			_drawn_balls[i].visible = true
		if _drawn_labels[i] != null:
			_drawn_labels[i].text = str(_drawn[i])
	_update_tile_colors()

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not is_active and not _animating and dist_to_player > 16.0:
		return

	if _blower_balls != null:
		var spd := 5.5 if _animating else 1.2
		_blower_balls.rotation.y += delta * spd
		_blower_balls.rotation.x += delta * spd * 0.6

	if not _animating:
		return

	_anim_t += delta
	var target_rev := mini(_drawn.size(), int(floor(_anim_t / 0.45)) + 1)
	while _revealed_count < target_rev:
		var idx := _revealed_count
		if idx < _drawn_balls.size() and _drawn_balls[idx] != null:
			_drawn_balls[idx].visible = true
		if idx < _drawn_labels.size() and _drawn_labels[idx] != null:
			_drawn_labels[idx].text = str(_drawn[idx])
		if dist_to_player < 12.0:
			Audio.play_sfx("tick", 0.08)
		_revealed_count += 1

func refresh_language() -> void:
	_update_screen()
