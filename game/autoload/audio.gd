extends Node

const SETTINGS_PATH := "user://settings.cfg"
const SFX_NAMES := ["key_click", "btn_press", "coin", "win", "lose", "tick", "door", "phone_ring"]

var master_volume: float = 0.75
var _streams: Dictionary = {}
var _players: Array[AudioStreamPlayer] = []
var _next_idx: int = 0

func _ready() -> void:
	for i in range(8):
		var p := AudioStreamPlayer.new()
		add_child(p)
		_players.append(p)
	for sname in SFX_NAMES:
		var path := "res://assets/audio/%s.wav" % sname
		if ResourceLoader.exists(path):
			_streams[sname] = load(path)
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS_PATH) == OK:
		master_volume = clampf(float(cfg.get_value("audio", "master_volume", 0.75)), 0.0, 1.0)
	_apply_volume()

func set_master_volume(vol: float) -> void:
	master_volume = clampf(vol, 0.0, 1.0)
	_apply_volume()
	var cfg := ConfigFile.new()
	cfg.load(SETTINGS_PATH)
	cfg.set_value("audio", "master_volume", master_volume)
	cfg.save(SETTINGS_PATH)

func _apply_volume() -> void:
	var bus := AudioServer.get_bus_index("Master")
	if bus >= 0:
		AudioServer.set_bus_mute(bus, master_volume <= 0.001)
		AudioServer.set_bus_volume_db(bus, linear_to_db(maxf(0.001, master_volume)))

func play_sfx(sname: String, pitch_var: float = 0.05) -> void:
	if not _streams.has(sname) or _players.is_empty():
		return
	var p := _players[_next_idx]
	_next_idx = (_next_idx + 1) % _players.size()
	p.stream = _streams[sname]
	p.pitch_scale = 1.0 + randf_range(-pitch_var, pitch_var)
	p.play()
