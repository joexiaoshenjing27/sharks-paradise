extends Node

signal locale_changed(new_locale: String)

const SETTINGS_PATH := "user://settings.cfg"

var current_locale: String = "en"
var _loaded_translations: bool = false

func _ready() -> void:
	_load_translations()
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS_PATH) == OK and cfg.has_section_key("i18n", "locale"):
		current_locale = str(cfg.get_value("i18n", "locale", "en"))
	else:
		var sys := OS.get_locale()
		current_locale = "zh_CN" if sys.begins_with("zh") else "en"
	TranslationServer.set_locale(current_locale)

func set_locale(loc: String) -> void:
	if loc != "en" and loc != "zh_CN":
		loc = "en"
	current_locale = loc
	TranslationServer.set_locale(current_locale)
	var cfg := ConfigFile.new()
	cfg.load(SETTINGS_PATH)
	cfg.set_value("i18n", "locale", current_locale)
	cfg.save(SETTINGS_PATH)
	locale_changed.emit(current_locale)

func toggle_locale() -> void:
	set_locale("zh_CN" if current_locale == "en" else "en")

func _load_translations() -> void:
	if _loaded_translations:
		return
	_loaded_translations = true
	for path in ["res://lang/strings.en.translation", "res://lang/strings.zh_CN.translation"]:
		if ResourceLoader.exists(path):
			var tr_res := load(path)
			if tr_res is Translation:
				TranslationServer.add_translation(tr_res)
