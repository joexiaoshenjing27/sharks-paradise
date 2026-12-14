extends Node

var _debug_callback = null

func _ready() -> void:
	if OS.has_feature("web"):
		_setup_web_bridge()

func _setup_web_bridge() -> void:
	_debug_callback = JavaScriptBridge.create_callback(_on_js_debug)
	var win := JavaScriptBridge.get_interface("window")
	if win != null:
		win.spDebug = _debug_callback
	_push_stats()

func _process(_delta: float) -> void:
	if OS.has_feature("web"):
		_push_stats()

func _push_stats() -> void:
	var fps := Engine.get_frames_per_second()
	var dc := int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	var prims := int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	var js := "window.spStats = { fps: %d, drawCalls: %d, primitives: %d, phase: %s, bank: %d, checksum: %s, roomCode: %s };" % [
		fps,
		dc,
		prims,
		JSON.stringify(GameState.phase),
		GameState.bank,
		JSON.stringify(GameState.get_checksum()),
		JSON.stringify(GameState.room_code),
	]
	JavaScriptBridge.eval(js)

func _on_js_debug(args: Array) -> String:
	if args.is_empty():
		return JSON.stringify({"ok": false, "error": "missing command"})
	var cmd := str(args[0])
	var payload := str(args[1]) if args.size() > 1 else "{}"
	match cmd:
		"goto":
			var target := payload
			if payload.begins_with("{") or payload.begins_with("\""):
				var parsed = JSON.parse_string(payload)
				if typeof(parsed) == TYPE_STRING:
					target = parsed
				elif typeof(parsed) == TYPE_DICTIONARY:
					target = str(parsed.get("phase", payload))
			return _cmd_goto(target)
		"cam":
			var cur := get_tree().current_scene
			if cur != null and cur.has_method("set_camera_view"):
				cur.call("set_camera_view", payload)
				return JSON.stringify({"ok": true, "cam": payload})
			return JSON.stringify({"ok": false, "error": "current scene has no set_camera_view"})
		"state":
			return JSON.stringify({
				"phase": GameState.phase,
				"day": GameState.day,
				"bank": GameState.bank,
				"tickets": GameState.tickets,
				"checksum": GameState.get_checksum(),
			})
	return JSON.stringify({"ok": false, "error": "unknown command: " + cmd})

func _cmd_goto(target: String) -> String:
	var scene_map := {
		"main_menu": "res://scenes/main_menu.tscn",
		"style_preview": "res://scenes/style_preview.tscn",
		"lobby": "res://scenes/lobby.tscn",
		"elevator": "res://scenes/elevator.tscn",
		"casino": "res://scenes/casino_floor.tscn",
	}
	if not scene_map.has(target):
		return JSON.stringify({"ok": false, "error": "unknown scene: " + target})
	var path: String = scene_map[target]
	if not ResourceLoader.exists(path):
		return JSON.stringify({"ok": false, "error": "scene not found: " + path})
	GameState.phase = target
	get_tree().change_scene_to_file(path)
	return JSON.stringify({"ok": true, "phase": target})
