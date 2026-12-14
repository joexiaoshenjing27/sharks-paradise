extends Node

var current_locale: String = "en"

func _ready() -> void:
	var sys := OS.get_locale()
	if sys.begins_with("zh"):
		current_locale = "zh_CN"
	else:
		current_locale = "en"
	TranslationServer.set_locale(current_locale)
