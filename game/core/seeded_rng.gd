class_name SeededRNG
extends RefCounted

const MASK32: int = 0xFFFFFFFF

var seed_string: String = ""
var state: int = 0

static func imul(a: int, b: int) -> int:
	a &= MASK32
	b &= MASK32
	return (((a & 0xFFFF) * b) + ((((a >> 16) * b) & 0xFFFF) << 16)) & MASK32

static func cyrb128(text: String) -> int:
	var h1: int = 1779033703
	var h2: int = 3144134277
	var h3: int = 1013904242
	var h4: int = 2773480762
	for i in range(text.length()):
		var k: int = text.unicode_at(i)
		h1 = (h2 ^ imul(h1 ^ k, 597399067)) & MASK32
		h2 = (h3 ^ imul(h2 ^ k, 2869860233)) & MASK32
		h3 = (h4 ^ imul(h3 ^ k, 951274213)) & MASK32
		h4 = (h1 ^ imul(h4 ^ k, 2716044179)) & MASK32
	h1 = imul(h3 ^ ((h1 & MASK32) >> 18), 597399067)
	h2 = imul(h4 ^ ((h2 & MASK32) >> 22), 2869860233)
	h3 = imul(h1 ^ ((h3 & MASK32) >> 17), 951274213)
	h4 = imul(h2 ^ ((h4 & MASK32) >> 19), 2716044179)
	return (h1 ^ h2 ^ h3 ^ h4) & MASK32

func _init(seed_input: Variant = "default") -> void:
	seed_string = str(seed_input)
	if typeof(seed_input) == TYPE_INT:
		state = int(seed_input) & MASK32
	else:
		state = cyrb128(seed_string)

func next() -> float:
	state = (state + 0x6D2B79F5) & MASK32
	var t: int = state
	t = imul(t ^ ((t & MASK32) >> 15), (t | 1) & MASK32)
	t = (t ^ ((t + imul(t ^ ((t & MASK32) >> 7), (t | 61) & MASK32)) & MASK32)) & MASK32
	return float((t ^ ((t & MASK32) >> 14)) & MASK32) / 4294967296.0

func int_range(min_val: int, max_val: int) -> int:
	return min_val + int(floor(next() * float(max_val - min_val + 1)))

func float_range(min_val: float, max_val: float) -> float:
	return min_val + next() * (max_val - min_val)

func pick(arr: Array) -> Variant:
	if arr.is_empty():
		return null
	return arr[int(floor(next() * float(arr.size())))]

func shuffle(arr: Array) -> Array:
	var out: Array = arr.duplicate()
	for i in range(out.size() - 1, 0, -1):
		var j: int = int(floor(next() * float(i + 1)))
		var tmp: Variant = out[i]
		out[i] = out[j]
		out[j] = tmp
	return out

func fork(label: String) -> SeededRNG:
	return SeededRNG.new("%s::%s" % [seed_string, label])

static func generate_day_seed(day_number: int) -> String:
	var chars := "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
	var rng := RandomNumberGenerator.new()
	rng.randomize()
	var part := ""
	for _i in range(5):
		part += chars[rng.randi_range(0, chars.length() - 1)]
	return "D%d-%s" % [day_number, part]
