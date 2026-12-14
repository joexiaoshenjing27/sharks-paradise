class_name ThemeBuilder
extends RefCounted

static var _cached_theme: Theme = null

const COL_BG := Color(0.059, 0.047, 0.094, 0.78)
const COL_BG_DARK := Color(0.045, 0.035, 0.075, 0.90)
const COL_BORDER := Color(0.85, 0.85, 0.92, 0.35)
const COL_OUTLINE := Color("#0F0C18")
const COL_GREEN := Color("#3EE06B")
const COL_RED := Color("#FF4D4D")
const COL_YELLOW := Color("#FFD23F")

static func get_theme() -> Theme:
	if _cached_theme != null:
		return _cached_theme
	var t := Theme.new()
	var fnt := UiFonts.main_font()
	if fnt != null:
		t.default_font = fnt
	t.default_font_size = 20

	# Label defaults: white + dark outline
	t.set_color("font_color", "Label", Color.WHITE)
	t.set_color("font_outline_color", "Label", COL_OUTLINE)
	t.set_constant("outline_size", "Label", 6)

	# PanelContainer: rounded 14 dark translucent
	var panel_sb := make_box(COL_BG, COL_BORDER, 2, 14, 16)
	t.set_stylebox("panel", "PanelContainer", panel_sb)

	# Button styles
	var btn_normal := make_box(Color(0.16, 0.13, 0.24, 0.92), Color(1, 1, 1, 0.30), 2, 12, 10)
	var btn_hover := make_box(Color(0.24, 0.20, 0.36, 0.96), COL_YELLOW, 2, 12, 10)
	var btn_pressed := make_box(Color(0.12, 0.10, 0.18, 0.98), COL_YELLOW, 2, 12, 10)
	var btn_disabled := make_box(Color(0.10, 0.09, 0.14, 0.55), Color(1, 1, 1, 0.12), 1, 12, 10)
	t.set_stylebox("normal", "Button", btn_normal)
	t.set_stylebox("hover", "Button", btn_hover)
	t.set_stylebox("pressed", "Button", btn_pressed)
	t.set_stylebox("focus", "Button", btn_hover)
	t.set_stylebox("disabled", "Button", btn_disabled)
	t.set_color("font_color", "Button", Color.WHITE)
	t.set_color("font_outline_color", "Button", COL_OUTLINE)
	t.set_constant("outline_size", "Button", 5)

	# LineEdit styles
	var le_sb := make_box(Color(0.08, 0.06, 0.13, 0.92), Color(1, 1, 1, 0.35), 2, 10, 8)
	t.set_stylebox("normal", "LineEdit", le_sb)
	t.set_stylebox("focus", "LineEdit", make_box(Color(0.10, 0.08, 0.16, 0.96), COL_YELLOW, 2, 10, 8))
	t.set_color("font_color", "LineEdit", Color.WHITE)

	# TabContainer
	t.set_stylebox("panel", "TabContainer", make_box(Color(0.08, 0.06, 0.13, 0.72), COL_BORDER, 1, 10, 12))

	_cached_theme = t
	return _cached_theme

static func make_box(bg: Color, border: Color, border_w: int = 2, radius: int = 14, pad: int = 12) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(border_w)
	sb.set_corner_radius_all(radius)
	sb.set_content_margin_all(pad)
	return sb
