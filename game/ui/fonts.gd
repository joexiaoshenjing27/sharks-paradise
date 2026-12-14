class_name UiFonts
extends RefCounted

static var _cached_font: FontFile = null

static func main_font() -> FontFile:
	if _cached_font != null:
		return _cached_font
	var base := load("res://assets/fonts/LilitaOne-Regular.ttf") as FontFile
	var cjk := load("res://assets/fonts/NotoSansSC-Black-Subset.ttf") as FontFile
	if base != null:
		var dup := base.duplicate() as FontFile
		if cjk != null:
			dup.fallbacks = [cjk]
		_cached_font = dup
		return _cached_font
	if cjk != null:
		_cached_font = cjk
		return _cached_font
	return null
