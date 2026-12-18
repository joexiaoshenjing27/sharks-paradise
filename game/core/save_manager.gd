class_name SaveManager
extends RefCounted

## Persistent Save/Load & Player Profile Manager.
## Uses dual persistence:
##   - Web: synchronous window.localStorage (instant, survives immediate tab close) + user:// mirror
##   - Desktop/Headless: user://saves/slot_<id>.json & user://settings.cfg

const SAVE_VERSION := 1
const SLOTS: Array[String] = ["auto", "1", "2", "3"]
const SAVE_DIR := "user://saves"
const SETTINGS_PATH := "user://settings.cfg"
const LS_PREFIX := "sharks_paradise_"

# ── Player Name Profile (Random Serial Default + Persistent Custom Name) ─────

static func load_custom_player_name() -> String:
	if OS.has_feature("web"):
		var raw := _web_ls_get(LS_PREFIX + "custom_name")
		if not raw.is_empty():
			return raw.strip_edges()
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS_PATH) == OK:
		var saved := str(cfg.get_value("profile", "custom_name", "")).strip_edges()
		if not saved.is_empty():
			return saved
	return ""

static func save_custom_player_name(name_str: String) -> void:
	var clean := name_str.strip_edges()
	if clean.length() > 24:
		clean = clean.left(24)
	if OS.has_feature("web"):
		if clean.is_empty():
			_web_ls_remove(LS_PREFIX + "custom_name")
		else:
			_web_ls_set(LS_PREFIX + "custom_name", clean)
	var cfg := ConfigFile.new()
	cfg.load(SETTINGS_PATH)
	cfg.set_value("profile", "custom_name", clean)
	cfg.save(SETTINGS_PATH)

static func generate_random_player_name(prefix: String = "Player") -> String:
	var rng := RandomNumberGenerator.new()
	rng.randomize()
	var serial := rng.randi_range(1000, 9999)
	var p := prefix.strip_edges()
	if p.is_empty():
		p = "Player"
	return "%s%d" % [p, serial]

# ── Save Slots (auto, 1, 2, 3) ───────────────────────────────────────────────

static func save_slot(slot_id: String, payload: Dictionary) -> bool:
	if not SLOTS.has(slot_id):
		return false
	var data := payload.duplicate(true)
	data["version"] = SAVE_VERSION
	data["slot_id"] = slot_id
	data["saved_at"] = Time.get_datetime_string_from_system(false, true)
	data["saved_at_unix"] = int(Time.get_unix_time_from_system())
	var json_str := JSON.stringify(data)
	var ok := false
	if OS.has_feature("web"):
		ok = _web_ls_set(LS_PREFIX + "save_" + slot_id, json_str)
	# Always mirror to user:// as well (primary storage on desktop/headless)
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)
	var f := FileAccess.open(_slot_path(slot_id), FileAccess.WRITE)
	if f != null:
		f.store_string(json_str)
		f.close()
		ok = true
	return ok

static func load_slot(slot_id: String) -> Dictionary:
	if not SLOTS.has(slot_id):
		return {}
	var json_str := ""
	if OS.has_feature("web"):
		json_str = _web_ls_get(LS_PREFIX + "save_" + slot_id)
	if json_str.is_empty() and FileAccess.file_exists(_slot_path(slot_id)):
		var f := FileAccess.open(_slot_path(slot_id), FileAccess.READ)
		if f != null:
			json_str = f.get_as_text()
			f.close()
	if json_str.is_empty():
		return {}
	var parsed = JSON.parse_string(json_str)
	if typeof(parsed) != TYPE_DICTIONARY:
		return {}
	return parsed as Dictionary

static func delete_slot(slot_id: String) -> void:
	if not SLOTS.has(slot_id):
		return
	if OS.has_feature("web"):
		_web_ls_remove(LS_PREFIX + "save_" + slot_id)
	var p := _slot_path(slot_id)
	if FileAccess.file_exists(p):
		DirAccess.remove_absolute(p)

static func list_slots() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for sid in SLOTS:
		var d := load_slot(sid)
		if d.is_empty():
			out.append({
				"slot_id": sid,
				"exists": false,
				"saved_at": "",
				"saved_at_unix": 0,
				"summary": {},
			})
		else:
			out.append({
				"slot_id": sid,
				"exists": true,
				"saved_at": str(d.get("saved_at", "")),
				"saved_at_unix": int(d.get("saved_at_unix", 0)),
				"summary": d.get("summary", {}),
			})
	return out

static func has_any_save() -> bool:
	for entry in list_slots():
		if bool(entry.get("exists", false)):
			return true
	return false

static func get_latest_slot_id() -> String:
	var best_id := ""
	var best_ts := -1
	for entry in list_slots():
		if bool(entry.get("exists", false)):
			var ts := int(entry.get("saved_at_unix", 0))
			if ts > best_ts:
				best_ts = ts
				best_id = str(entry["slot_id"])
	return best_id

static func _slot_path(slot_id: String) -> String:
	return "%s/slot_%s.json" % [SAVE_DIR, slot_id]

# ── Web localStorage Bridge (Base64-safe, never breaks on quotes/UTF-8) ──────

static func _web_ls_set(key: String, val: String) -> bool:
	if not OS.has_feature("web"):
		return false
	var b64 := Marshalls.utf8_to_base64(val)
	var js := "(function(){try{window.localStorage.setItem('%s','%s');return true;}catch(e){return false;}})()" % [key, b64]
	var res = JavaScriptBridge.eval(js)
	return bool(res)

static func _web_ls_get(key: String) -> String:
	if not OS.has_feature("web"):
		return ""
	var js := "(function(){try{return window.localStorage.getItem('%s')||'';}catch(e){return '';}})()" % key
	var b64 := str(JavaScriptBridge.eval(js))
	if b64.is_empty():
		return ""
	return Marshalls.base64_to_utf8(b64)

static func _web_ls_remove(key: String) -> void:
	if not OS.has_feature("web"):
		return
	var js := "(function(){try{window.localStorage.removeItem('%s');}catch(e){}})()" % key
	JavaScriptBridge.eval(js)
