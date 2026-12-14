class_name PlinkoController
extends Node

const PEG_DX: float = 0.145
const PEG_DY: float = 0.125

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 2

var _ball: Node3D
var _ball_home: Vector3 = Vector3(0.0, 2.13, 0.03)
var _peg_anchor: Node3D
var _bin_labels: Array[Label3D] = []
var _choice_nodes: Dictionary = {}
var _choice_labels: Dictionary = {}

var _risk_id: String = "MED"
var _animating: bool = false
var _anim_t: float = 0.0
var _path: Array = []
var _bin_idx: int = 4
var _last_row: int = -1

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_ball = _model.find_child("PlinkoBall", true, false) as Node3D
	if _ball != null:
		_ball_home = _ball.position
	_peg_anchor = _model.find_child("PegGridAnchor", true, false) as Node3D

	# 9 multiplier bin labels
	for b in range(9):
		var bin_node := _model.find_child("Bin_%d" % b, true, false) as Node3D
		if bin_node != null:
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 26
			lbl.pixel_size = 0.0016
			lbl.modulate = Color("#FFFDF7")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 12.0
			bin_node.add_child(lbl)
			_bin_labels.append(lbl)
		else:
			_bin_labels.append(null)

	# Risk mode buttons: LOW / MED / HIGH
	for spec in [
		["Choice_LOW", "LOW", "plinko.low"],
		["Choice_MED", "MED", "plinko.med"],
		["Choice_HIGH", "HIGH", "plinko.high"],
	]:
		var btn := _model.find_child(str(spec[0]), true, false) as Node3D
		if btn != null:
			var rid: String = str(spec[1])
			var lkey: String = str(spec[2])
			_choice_nodes[rid] = btn
			var proxy := InteractProxy.attach(btn, Vector3(0.40, 0.10, 0.18), lkey, func(_p): _pick_risk(rid))
			proxy.set("proxy_kind", "choice")
			proxy.set_meta("proxy_kind", "choice")
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 24
			lbl.pixel_size = 0.0014
			lbl.text = tr(lkey)
			lbl.modulate = Color("#FFFDF7")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 6.5
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			lbl.position = Vector3(0.0, 0.032, 0.0)
			btn.add_child(lbl)
			_choice_labels[rid] = {"lbl": lbl, "key": lkey}

	apply_choice_visual(get_default_choice())

func _pick_risk(rid: String) -> void:
	Audio.play_sfx("key_click")
	if _machine != null and _machine.has_method("request_choice"):
		_machine.call("request_choice", rid)
	else:
		Net.request_set_choice(_machine_id, rid)

func _update_bin_labels() -> void:
	var mode := PlinkoLogic.get_mode(_risk_id)
	var mults: Array = mode["mults"]
	for b in range(mini(_bin_labels.size(), mults.size())):
		if _bin_labels[b] != null:
			_bin_labels[b].text = "%sx" % str(mults[b])
			_bin_labels[b].modulate = Color("#FFFDF7")

func get_default_choice() -> Variant:
	return "MED"

func needs_choice() -> bool:
	return false

func has_valid_choice(choice: Variant) -> bool:
	var up := str(choice).to_upper() if choice != null else "MED"
	return up in ["LOW", "MED", "HIGH"]

func get_bet_button_key() -> String:
	return "btn.drop"

func apply_choice_visual(choice: Variant) -> void:
	_risk_id = str(choice).to_upper() if choice != null else "MED"
	if not (_risk_id in ["LOW", "MED", "HIGH"]):
		_risk_id = "MED"
	for rid in _choice_nodes.keys():
		var n: Node3D = _choice_nodes[rid]
		if n != null:
			n.scale = Vector3(1.06, 1.35, 1.06) if rid == _risk_id else Vector3.ONE
	_update_bin_labels()

func on_round_start(round_data: Dictionary) -> void:
	_animating = true
	_anim_t = 0.0
	_last_row = -1
	_path = round_data.get("path", [1, -1, 1, -1, 1, -1, 1, -1])
	_bin_idx = int(round_data.get("bin_index", PlinkoLogic.bin_index_from_path(_path)))
	if _ball != null:
		_ball.position = _ball_home
	_update_bin_labels()

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	_bin_idx = int(end_data.get("bin_index", _bin_idx))
	if _ball != null:
		var top_pos := _peg_anchor.position if _peg_anchor != null else Vector3(0.0, 2.02, 0.02)
		_ball.position = Vector3((float(_bin_idx) - 4.0) * PEG_DX, top_pos.y - 8.4 * PEG_DY, _ball_home.z)
	if _bin_idx >= 0 and _bin_idx < _bin_labels.size() and _bin_labels[_bin_idx] != null:
		_bin_labels[_bin_idx].modulate = Color("#FACC15")

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not _animating:
		if not is_active and dist_to_player > 16.0:
			return
		return
	_anim_t += delta
	var row_dur := 0.22
	var total_rows := mini(PlinkoLogic.ROWS, _path.size())
	var f_row := _anim_t / row_dur
	var row := int(floor(f_row))
	var frac := f_row - float(row)

	if row > _last_row and row < total_rows:
		_last_row = row
		if dist_to_player < 12.0:
			Audio.play_sfx("tick", 0.10)

	var top_pos := _peg_anchor.position if _peg_anchor != null else Vector3(0.0, 2.02, 0.02)
	var x_before := 0.0
	for i in range(mini(row, total_rows)):
		x_before += float(_path[i]) * 0.5 * PEG_DX

	if _ball != null:
		if row < total_rows:
			var x_after := x_before + float(_path[row]) * 0.5 * PEG_DX
			var bx := lerpf(x_before, x_after, frac)
			var y_start := top_pos.y - float(row) * PEG_DY
			var y_end := top_pos.y - float(row + 1) * PEG_DY
			var bounce := sin(frac * PI) * 0.045
			_ball.position = Vector3(bx, lerpf(y_start, y_end, frac) + bounce, _ball_home.z)
		else:
			_ball.position = Vector3((float(_bin_idx) - 4.0) * PEG_DX, top_pos.y - 8.4 * PEG_DY, _ball_home.z)

func refresh_language() -> void:
	for rid in _choice_labels.keys():
		var entry: Dictionary = _choice_labels[rid]
		var lbl: Label3D = entry["lbl"]
		if is_instance_valid(lbl):
			lbl.text = tr(str(entry["key"]))
