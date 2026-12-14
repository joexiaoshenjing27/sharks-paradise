class_name PunishmentOverlay
extends CanvasLayer

signal retry_requested
signal main_menu_requested

var _pulse_time: float = 0.0
var _shake_time: float = 0.0
var _vignette: ColorRect = null
var _panel: PanelContainer = null
var _title_lbl: Label = null
var _quote_lbl: Label = null
var _penalty_lbl: Label = null
var _stats_box: VBoxContainer = null
var _retry_btn: Button = null
var _menu_btn: Button = null
var _last_summary: Dictionary = {}

func _ready() -> void:
	layer = 65
	visible = false
	_build_ui()

func _build_ui() -> void:
	if _vignette != null:
		return
	_vignette = ColorRect.new()
	_vignette.name = "PunishmentVignette"
	_vignette.anchor_right = 1.0
	_vignette.anchor_bottom = 1.0
	_vignette.color = Color(0.45, 0.02, 0.04, 0.78)
	add_child(_vignette)

	var center := CenterContainer.new()
	center.anchor_right = 1.0
	center.anchor_bottom = 1.0
	add_child(center)

	_panel = PanelContainer.new()
	_panel.name = "PunishmentPanel"
	_panel.custom_minimum_size = Vector2(640, 0)
	_panel.theme = ThemeBuilder.get_theme()
	_panel.add_theme_stylebox_override(
		"panel",
		ThemeBuilder.make_box(Color(0.11, 0.03, 0.05, 0.94), Color("#FF4D4D"), 3, 16, 22)
	)
	center.add_child(_panel)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 14)
	_panel.add_child(vb)

	_title_lbl = Label.new()
	_title_lbl.name = "TitleLabel"
	_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title_lbl.add_theme_font_size_override("font_size", 38)
	_title_lbl.modulate = Color("#FF4D4D")
	_title_lbl.text = tr("punishment.title")
	vb.add_child(_title_lbl)

	_quote_lbl = Label.new()
	_quote_lbl.name = "QuoteLabel"
	_quote_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_quote_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_quote_lbl.modulate = Color("#FDE047")
	_quote_lbl.text = tr("punishment.collector_line")
	vb.add_child(_quote_lbl)

	_penalty_lbl = Label.new()
	_penalty_lbl.name = "PenaltyLabel"
	_penalty_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_penalty_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	vb.add_child(_penalty_lbl)

	_stats_box = VBoxContainer.new()
	_stats_box.name = "StatsBox"
	_stats_box.add_theme_constant_override("separation", 6)
	vb.add_child(_stats_box)

	var btn_row := HBoxContainer.new()
	btn_row.alignment = BoxContainer.ALIGNMENT_CENTER
	btn_row.add_theme_constant_override("separation", 16)
	vb.add_child(btn_row)

	_retry_btn = Button.new()
	_retry_btn.name = "RetryButton"
	_retry_btn.custom_minimum_size = Vector2(210, 50)
	_retry_btn.text = tr("punishment.btn_retry")
	_retry_btn.pressed.connect(_on_retry_pressed)
	btn_row.add_child(_retry_btn)

	_menu_btn = Button.new()
	_menu_btn.name = "MenuButton"
	_menu_btn.custom_minimum_size = Vector2(210, 50)
	_menu_btn.text = tr("menu.back_to_menu")
	_menu_btn.pressed.connect(_on_menu_pressed)
	btn_row.add_child(_menu_btn)

func show_punishment(summary: Dictionary) -> void:
	if _vignette == null:
		_build_ui()
	_last_summary = summary.duplicate(true)
	_pulse_time = 0.0
	_shake_time = 1.2

	var day_num: int = int(summary.get("day", 1))
	var quota_val: int = int(summary.get("quota", 0))
	var end_bank: int = int(summary.get("end_bank", 0))
	var shortfall: int = maxi(0, quota_val - end_bank)

	_title_lbl.text = tr("punishment.title")
	_quote_lbl.text = tr("punishment.bankrupt_line") if end_bank <= 0 else tr("punishment.collector_line")
	_penalty_lbl.text = "%s %d  |  %s: %s  |  %s: %s  |  %s: -%s" % [
		tr("hud.day"), day_num,
		tr("punishment.quota"), MoneyFmt.format_full(quota_val),
		tr("punishment.bank"), MoneyFmt.format_full(end_bank),
		tr("punishment.shortfall"), MoneyFmt.format_full(shortfall),
	]

	for ch in _stats_box.get_children():
		ch.queue_free()

	var pstats: Dictionary = summary.get("player_stats", {})
	for pid in pstats.keys():
		var st: Dictionary = pstats[pid]
		var row := Label.new()
		row.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		row.text = "%s — %s: %d | %s: %s" % [
			str(st.get("name", "Player")),
			tr("scoreboard.bets"), int(st.get("run_bets", st.get("day_bets", 0))),
			tr("summary.run_net"), MoneyFmt.format_signed(int(st.get("run_net", st.get("day_net", 0)))),
		]
		_stats_box.add_child(row)

	visible = true
	if is_inside_tree():
		var gs := get_node_or_null("/root/GameState")
		if gs != null:
			gs.set("ui_modal_open", true)
		var au := get_node_or_null("/root/Audio")
		if au != null and au.has_method("play_sfx"):
			au.call("play_sfx", "lose")
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func hide_punishment() -> void:
	visible = false
	if is_inside_tree():
		var gs := get_node_or_null("/root/GameState")
		if gs != null:
			gs.set("ui_modal_open", false)

func get_last_summary() -> Dictionary:
	return _last_summary

func _process(delta: float) -> void:
	if not visible:
		return
	_pulse_time += delta
	if _vignette != null:
		var a: float = 0.72 + sin(_pulse_time * 3.8) * 0.12
		_vignette.color = Color(0.45, 0.02, 0.04, a)
	if _shake_time > 0.0 and _panel != null:
		_shake_time = maxf(0.0, _shake_time - delta)
		var mag: float = _shake_time * 8.0
		_panel.pivot_offset = _panel.size * 0.5
		_panel.rotation = sin(_pulse_time * 42.0) * 0.015 * (_shake_time / 1.2)
		_panel.position += Vector2(sin(_pulse_time * 55.0) * mag * 0.05, 0.0)
	elif _panel != null:
		_panel.rotation = 0.0

func _on_retry_pressed() -> void:
	hide_punishment()
	retry_requested.emit()

func _on_menu_pressed() -> void:
	hide_punishment()
	main_menu_requested.emit()
