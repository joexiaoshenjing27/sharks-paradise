class_name FeedbackModal
extends CenterContainer

signal closed

var _title_lbl: Label
var _cat_lbl: Label
var _cat_opt: OptionButton
var _msg_edit: TextEdit
var _ctx_lbl: Label
var _status_lbl: Label
var _submit_btn: Button
var _close_btn: Button
var _submitting: bool = false

const CATEGORIES := [
	["bug", "feedback.cat_bug"],
	["multiplayer", "feedback.cat_multiplayer"],
	["suggestion", "feedback.cat_suggestion"],
	["other", "feedback.cat_other"],
]

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	theme = ThemeBuilder.get_theme()
	visible = false

	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(540, 420)
	add_child(panel)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	panel.add_child(vb)

	_title_lbl = Label.new()
	_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title_lbl.add_theme_font_size_override("font_size", 26)
	_title_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	vb.add_child(_title_lbl)

	var crow := HBoxContainer.new()
	crow.add_theme_constant_override("separation", 10)
	vb.add_child(crow)
	_cat_lbl = Label.new()
	_cat_lbl.custom_minimum_size = Vector2(96, 0)
	crow.add_child(_cat_lbl)
	_cat_opt = OptionButton.new()
	_cat_opt.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_cat_opt.custom_minimum_size = Vector2(0, 38)
	crow.add_child(_cat_opt)

	_msg_edit = TextEdit.new()
	_msg_edit.custom_minimum_size = Vector2(490, 145)
	_msg_edit.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	vb.add_child(_msg_edit)

	_ctx_lbl = Label.new()
	_ctx_lbl.add_theme_font_size_override("font_size", 13)
	_ctx_lbl.modulate = Color(0.82, 0.86, 0.94, 0.85)
	vb.add_child(_ctx_lbl)

	_status_lbl = Label.new()
	_status_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status_lbl.custom_minimum_size = Vector2(490, 42)
	_status_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(_status_lbl)

	var brow := HBoxContainer.new()
	brow.add_theme_constant_override("separation", 12)
	vb.add_child(brow)

	_submit_btn = Button.new()
	_submit_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_submit_btn.custom_minimum_size = Vector2(0, 44)
	_submit_btn.add_theme_stylebox_override("normal", ThemeBuilder.make_box(Color("#1B4332"), ThemeBuilder.COL_GREEN, 2, 10, 8))
	_submit_btn.pressed.connect(_on_submit)
	brow.add_child(_submit_btn)

	_close_btn = Button.new()
	_close_btn.custom_minimum_size = Vector2(130, 44)
	_close_btn.pressed.connect(close_panel)
	brow.add_child(_close_btn)

	I18n.locale_changed.connect(_retranslate)
	_retranslate(I18n.current_locale)

func _retranslate(_loc: String) -> void:
	if _title_lbl == null:
		return
	_title_lbl.text = tr("feedback.title")
	_cat_lbl.text = tr("feedback.category")
	var prev_idx: int = maxi(0, _cat_opt.selected)
	_cat_opt.clear()
	for entry in CATEGORIES:
		_cat_opt.add_item(tr(entry[1]))
	_cat_opt.select(mini(prev_idx, CATEGORIES.size() - 1))
	_msg_edit.placeholder_text = tr("feedback.placeholder")
	_submit_btn.text = tr("feedback.submitting") if _submitting else tr("feedback.submit")
	_close_btn.text = tr("settings.close")
	_refresh_context_label()

func _refresh_context_label() -> void:
	if _ctx_lbl == null:
		return
	_ctx_lbl.text = "%s %s · D%d F%d · %s (%s)" % [
		tr("feedback.context_prefix"),
		Config.VERSION,
		GameState.day,
		GameState.floor_num,
		GameState.phase,
		GameState.network_role,
	]

func open_panel() -> void:
	_status_lbl.text = ""
	_refresh_context_label()
	_retranslate(I18n.current_locale)
	visible = true
	_msg_edit.grab_focus()

func close_panel() -> void:
	visible = false
	closed.emit()

func _on_submit() -> void:
	if _submitting:
		return
	var msg: String = _msg_edit.text.strip_edges()
	if msg.length() < 4:
		_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
		_status_lbl.text = tr("feedback.too_short")
		return
	var ep: String = str(Config.NET.get("feedback_endpoint", ""))
	if ep.is_empty():
		_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_RED)
		_status_lbl.text = tr("feedback.net_err")
		return

	_submitting = true
	_submit_btn.disabled = true
	_submit_btn.text = tr("feedback.submitting")
	_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	_status_lbl.text = tr("feedback.reviewing")

	var idx: int = clampi(_cat_opt.selected, 0, CATEGORIES.size() - 1)
	var cat_id: String = str(CATEGORIES[idx][0])
	var payload := {
		"category": cat_id,
		"message": msg,
		"player_name": GameState.local_player_name,
		"locale": I18n.current_locale,
		"context": {
			"version": Config.VERSION,
			"phase": GameState.phase,
			"day": GameState.day,
			"floor": GameState.floor_num,
			"bank": GameState.bank,
			"quota": GameState.quota,
			"role": GameState.network_role,
			"player_count": maxi(1, GameState.players.size()),
		},
	}

	var req := HTTPRequest.new()
	req.timeout = 18.0
	add_child(req)
	req.request_completed.connect(func(_res: int, code: int, _hdrs: PackedStringArray, body: PackedByteArray):
		req.queue_free()
		_submitting = false
		_submit_btn.disabled = false
		_submit_btn.text = tr("feedback.submit")
		var parsed: Variant = JSON.parse_string(body.get_string_from_utf8()) if body.size() > 0 else null
		if typeof(parsed) == TYPE_DICTIONARY:
			var d: Dictionary = parsed as Dictionary
			var reply: String = str(d.get("reply", ""))
			if bool(d.get("accepted", false)):
				_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_GREEN)
				_status_lbl.text = reply if not reply.is_empty() else tr("feedback.accepted")
				_msg_edit.text = ""
				Audio.play_sfx("win")
			else:
				_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
				_status_lbl.text = reply if not reply.is_empty() else tr("feedback.rejected")
				Audio.play_sfx("key_click")
		elif code >= 200 and code < 300:
			_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_GREEN)
			_status_lbl.text = tr("feedback.accepted")
			_msg_edit.text = ""
		else:
			_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_RED)
			_status_lbl.text = tr("feedback.net_err")
	)
	var headers := PackedStringArray(["Content-Type: application/json"])
	var err := req.request(ep, headers, HTTPClient.METHOD_POST, JSON.stringify(payload))
	if err != OK:
		req.queue_free()
		_submitting = false
		_submit_btn.disabled = false
		_submit_btn.text = tr("feedback.submit")
		_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_RED)
		_status_lbl.text = tr("feedback.net_err")
