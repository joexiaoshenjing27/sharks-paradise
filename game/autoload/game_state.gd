extends Node

var phase: String = "main_menu"
var day: int = 1
var bank: int = 1000
var tickets: int = 6
var room_code: String = ""

func is_authority() -> bool:
	return true

func get_checksum() -> String:
	return "00000000"
