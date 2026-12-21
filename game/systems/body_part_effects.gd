class_name BodyPartEffects
extends Node

signal body_parts_changed(parts: Dictionary)
signal eye_blackout_changed(active: bool)
signal mouth_muted_changed(muted: bool)
signal rolling_mode_changed(rolling: bool)

const STAND_EYE_HEIGHT: float = 1.36
const CROUCH_EYE_HEIGHT: float = 0.86
const ROLL_EYE_HEIGHT: float = 0.425
const WALK_SPEED: float = 5.6
const SPRINT_SPEED: float = 8.8
const CROUCH_SPEED: float = 3.1
const ROLL_SPEED: float = 4.5
const PART_ORDER: Array[String] = ["eye", "mouth", "body"]

var parts: Dictionary = {
	"eye": true,
	"mouth": true,
	"body": true,
}

var _overlay_layer: CanvasLayer = null
var _eye_blackout_rect: ColorRect = null
var _eye_vignette_edge: ColorRect = null
var _muted_badge: PanelContainer = null

func _ready() -> void:
	_build_local_overlays()
	_refresh_overlays()

func reset_all_parts() -> void:
	parts = {"eye": true, "mouth": true, "body": true}
	_emit_all_changes()

func set_part(part_id: String, owned: bool) -> bool:
	if not parts.has(part_id):
		return false
	if bool(parts[part_id]) == owned:
		return false
	parts[part_id] = owned
	_emit_all_changes()
	return true

func has_part(part_id: String) -> bool:
	return bool(parts.get(part_id, false))

func get_owned_parts() -> Array[String]:
	var out: Array[String] = []
	for p in PART_ORDER:
		if bool(parts.get(p, false)):
			out.append(p)
	return out

func get_missing_parts() -> Array[String]:
	var out: Array[String] = []
	for p in PART_ORDER:
		if not bool(parts.get(p, false)):
			out.append(p)
	return out

## Sacrifices the next owned body part (eye -> mouth -> body). Used by Quota Gun.
func sacrifice_next_part() -> String:
	for p in PART_ORDER:
		if bool(parts.get(p, false)):
			set_part(p, false)
			return p
	return ""

## Body Shredder SELL logic: sells an owned body part for emergency Tickets.
func sell_part(part_id: String, current_tickets: int) -> Dictionary:
	var def := ItemRegistry.get_body_part(part_id)
	if def.is_empty():
		return {"ok": false, "error_key": "shredder.err_invalid", "ticket_delta": 0, "new_tickets": current_tickets}
	if not has_part(part_id):
		return {"ok": false, "error_key": "shredder.err_already_sold", "ticket_delta": 0, "new_tickets": current_tickets}
	var gain: int = int(def["sell_tickets"])
	set_part(part_id, false)
	return {
		"ok": true,
		"part_id": part_id,
		"action": "sell",
		"ticket_delta": gain,
		"new_tickets": current_tickets + gain,
	}

## Body Shredder BUYBACK logic: spends Tickets to restore a missing body part.
func buyback_part(part_id: String, current_tickets: int) -> Dictionary:
	var def := ItemRegistry.get_body_part(part_id)
	if def.is_empty():
		return {"ok": false, "error_key": "shredder.err_invalid", "ticket_delta": 0, "new_tickets": current_tickets}
	if has_part(part_id):
		return {"ok": false, "error_key": "shredder.err_already_owned", "ticket_delta": 0, "new_tickets": current_tickets}
	var cost: int = int(def["buyback_tickets"])
	if current_tickets < cost:
		return {"ok": false, "error_key": "shredder.err_no_tickets", "ticket_delta": 0, "new_tickets": current_tickets}
	set_part(part_id, true)
	return {
		"ok": true,
		"part_id": part_id,
		"action": "buyback",
		"ticket_delta": -cost,
		"new_tickets": current_tickets - cost,
	}

# ── Local Handicap Queries ───────────────────────────────────────────────────
func is_eye_blackout_active() -> bool:
	return not has_part("eye")

func is_muted() -> bool:
	return not has_part("mouth")

func can_use_microphone() -> bool:
	return has_part("mouth")

func is_rolling_mode() -> bool:
	return not has_part("body")

func get_eye_height(crouching: bool = false) -> float:
	if is_rolling_mode():
		return ROLL_EYE_HEIGHT
	return CROUCH_EYE_HEIGHT if crouching else STAND_EYE_HEIGHT

func get_move_speed(sprinting: bool = false, crouching: bool = false) -> float:
	if is_rolling_mode():
		return ROLL_SPEED
	if crouching:
		return CROUCH_SPEED
	return SPRINT_SPEED if sprinting else WALK_SPEED

func can_jump() -> bool:
	return not is_rolling_mode()

## Applies current missing-body-part visual state to a PuppetAvatar node if supported.
func apply_to_puppet(puppet: Node) -> void:
	if puppet != null and puppet.has_method("set_body_parts"):
		puppet.call("set_body_parts", has_part("eye"), has_part("mouth"), has_part("body"))

## Applies rolling eye height directly to a PlayerController's Head node when needed.
func apply_to_player(player: Node, delta: float = 1.0, crouching: bool = false) -> void:
	if player == null:
		return
	var head := player.get_node_or_null("Head") as Node3D
	if head != null:
		var target_y := get_eye_height(crouching)
		head.position.y = lerpf(head.position.y, target_y, minf(1.0, delta * 12.0))

func to_dict() -> Dictionary:
	return parts.duplicate(true)

func apply_dict(d: Dictionary) -> void:
	for p in PART_ORDER:
		if d.has(p):
			parts[p] = bool(d[p])
	_emit_all_changes()

func _emit_all_changes() -> void:
	_refresh_overlays()
	body_parts_changed.emit(parts.duplicate(true))
	eye_blackout_changed.emit(is_eye_blackout_active())
	mouth_muted_changed.emit(is_muted())
	rolling_mode_changed.emit(is_rolling_mode())

func _build_local_overlays() -> void:
	if _overlay_layer != null:
		return
	_overlay_layer = CanvasLayer.new()
	_overlay_layer.name = "BodyPartEffectsOverlay"
	# Keep below GameHUD (layer 10) so Pause / Summary / Phone / Wardrobe modals are never obscured
	_overlay_layer.layer = 9
	add_child(_overlay_layer)

	# Half-screen dark blackout covering the right half of the viewport when Eye is missing
	_eye_blackout_rect = ColorRect.new()
	_eye_blackout_rect.name = "EyeBlackoutHalf"
	_eye_blackout_rect.anchor_left = 0.50
	_eye_blackout_rect.anchor_top = 0.0
	_eye_blackout_rect.anchor_right = 1.0
	_eye_blackout_rect.anchor_bottom = 1.0
	_eye_blackout_rect.color = Color(0.02, 0.015, 0.03, 0.97)
	_eye_blackout_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_eye_blackout_rect.visible = false
	_overlay_layer.add_child(_eye_blackout_rect)

	# Soft dark vignette seam down the center edge of the eye blackout
	_eye_vignette_edge = ColorRect.new()
	_eye_vignette_edge.name = "EyeBlackoutSeam"
	_eye_vignette_edge.anchor_left = 0.44
	_eye_vignette_edge.anchor_top = 0.0
	_eye_vignette_edge.anchor_right = 0.50
	_eye_vignette_edge.anchor_bottom = 1.0
	_eye_vignette_edge.color = Color(0.02, 0.015, 0.03, 0.45)
	_eye_vignette_edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_eye_vignette_edge.visible = false
	_overlay_layer.add_child(_eye_vignette_edge)

	# Muted indicator pill when Mouth is missing
	_muted_badge = PanelContainer.new()
	_muted_badge.name = "MouthMutedBadge"
	_muted_badge.anchor_left = 0.5
	_muted_badge.anchor_right = 0.5
	_muted_badge.anchor_top = 1.0
	_muted_badge.anchor_bottom = 1.0
	_muted_badge.offset_left = -120.0
	_muted_badge.offset_right = 120.0
	_muted_badge.offset_top = -54.0
	_muted_badge.offset_bottom = -16.0
	_muted_badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_muted_badge.visible = false
	var lbl := Label.new()
	lbl.name = "MutedLabel"
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl.text = tr("shredder.muted_badge")
	_muted_badge.add_child(lbl)
	_overlay_layer.add_child(_muted_badge)

func _refresh_overlays() -> void:
	if _eye_blackout_rect != null:
		_eye_blackout_rect.visible = is_eye_blackout_active()
	if _eye_vignette_edge != null:
		_eye_vignette_edge.visible = is_eye_blackout_active()
	if _muted_badge != null:
		_muted_badge.visible = is_muted()
		var lbl := _muted_badge.get_node_or_null("MutedLabel") as Label
		if lbl != null:
			lbl.text = tr("shredder.muted_badge")
