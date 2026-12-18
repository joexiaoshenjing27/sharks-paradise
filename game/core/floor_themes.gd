class_name FloorThemes
extends RefCounted

const FLOOR1_GAMES: Array[String] = [
	"roulette",
	"wheel_of_fortune",
	"duck_race",
	"blackjack",
	"slots",
	"street_craps",
]

const FLOOR2_GAMES: Array[String] = [
	"penguin_cross",
	"crash",
	"hilo",
	"keno",
	"plinko",
	"money_wheel",
]

const FLOOR3_GAMES: Array[String] = [
	"dragon_tower",
	"poker_1p",
	"mine_sweeper",
	"baccarat",
]

const ALL_16_GAMES: Array[String] = [
	"roulette", "wheel_of_fortune", "duck_race", "blackjack", "slots", "street_craps",
	"penguin_cross", "crash", "hilo", "keno", "plinko", "money_wheel",
	"dragon_tower", "poker_1p", "mine_sweeper", "baccarat",
]

const DAYS_PER_FLOOR: int = 3
const TOTAL_FLOORS: int = 4
const FINAL_DAY: int = 13

const THEMES := {
	1: {
		"floor": 1,
		"id": "neon_boardwalk",
		"name_key": "floor.1.name",
		"days": [1, 2, 3],
		"min_bet": 50,
		"max_bet": 1000,
		"tables_per_day": 6,
		"bg_color": Color("#1D1533"),
		"carpet_base": Color("#341F57"),
		"carpet_pattern": Color("#582D8C"),
		"carpet_trim": Color("#F0BE42"),
		"wall_color": Color("#382857"),
		"ceiling_color": Color("#2B1F42"),
		"pillar_color": Color("#46326B"),
		"trim_color": Color("#E8BC5C"),
		"accent_color": Color("#E8BC5C"),
		"ambient_color": Color("#8C78B8"),
		"ambient_energy": 1.22,
		"sun_color": Color("#FFF0DC"),
		"sun_energy": 1.20,
		"chandelier_primary": Color("#FFF0D6"),
		"chandelier_secondary": Color("#E2C2FF"),
		"chandelier_energy": 3.0,
		"fog_color": Color("#2B1E47"),
		"fog_density": 0.0025,
	},
	2: {
		"floor": 2,
		"id": "frostbite_lounge",
		"name_key": "floor.2.name",
		"days": [4, 5, 6],
		"min_bet": 250,
		"max_bet": 10000,
		"tables_per_day": 6,
		"bg_color": Color("#102438"),
		"carpet_base": Color("#173654"),
		"carpet_pattern": Color("#245382"),
		"carpet_trim": Color("#93DEFF"),
		"wall_color": Color("#1E354F"),
		"ceiling_color": Color("#172B42"),
		"pillar_color": Color("#294A6E"),
		"trim_color": Color("#93DEFF"),
		"accent_color": Color("#93DEFF"),
		"ambient_color": Color("#6FA3CC"),
		"ambient_energy": 1.25,
		"sun_color": Color("#E8F7FF"),
		"sun_energy": 1.18,
		"chandelier_primary": Color("#E6F5FF"),
		"chandelier_secondary": Color("#9EE0FF"),
		"chandelier_energy": 3.1,
		"fog_color": Color("#183452"),
		"fog_density": 0.0025,
	},
	3: {
		"floor": 3,
		"id": "imperial_vault",
		"name_key": "floor.3.name",
		"days": [7, 8, 9],
		"min_bet": 2500,
		"max_bet": 150000,
		"tables_per_day": 6,
		"bg_color": Color("#241014"),
		"carpet_base": Color("#421922"),
		"carpet_pattern": Color("#6B2632"),
		"carpet_trim": Color("#F2BE42"),
		"wall_color": Color("#3D1D22"),
		"ceiling_color": Color("#2E151A"),
		"pillar_color": Color("#572730"),
		"trim_color": Color("#F2BE42"),
		"accent_color": Color("#F2BE42"),
		"ambient_color": Color("#A86D62"),
		"ambient_energy": 1.20,
		"sun_color": Color("#FFE4BF"),
		"sun_energy": 1.22,
		"chandelier_primary": Color("#FFE4BF"),
		"chandelier_secondary": Color("#FFB84D"),
		"chandelier_energy": 3.15,
		"fog_color": Color("#33161B"),
		"fog_density": 0.0025,
	},
	4: {
		"floor": 4,
		"id": "apex_penthouse",
		"name_key": "floor.4.name",
		"days": [10, 11, 12],
		"min_bet": 25000,
		"max_bet": 5000000,
		"tables_per_day": 6,
		"bg_color": Color("#161820"),
		"carpet_base": Color("#252836"),
		"carpet_pattern": Color("#3A3E52"),
		"carpet_trim": Color("#F5C96B"),
		"wall_color": Color("#2D303D"),
		"ceiling_color": Color("#222530"),
		"pillar_color": Color("#3E4254"),
		"trim_color": Color("#F5C96B"),
		"accent_color": Color("#F5C96B"),
		"ambient_color": Color("#9E937C"),
		"ambient_energy": 1.20,
		"sun_color": Color("#FFEDD0"),
		"sun_energy": 1.25,
		"chandelier_primary": Color("#FFEDD0"),
		"chandelier_secondary": Color("#F5CB6E"),
		"chandelier_energy": 3.2,
		"fog_color": Color("#202330"),
		"fog_density": 0.0022,
	},
}

const CARPET_SHADER_CODE := """
shader_type spatial;
render_mode specular_schlick_ggx;
uniform vec3 base_col : source_color = vec3(0.14, 0.08, 0.24);
uniform vec3 pattern_col : source_color = vec3(0.26, 0.12, 0.42);
uniform vec3 trim_col : source_color = vec3(0.85, 0.65, 0.18);
uniform float tile_scale = 24.0;
void fragment() {
	vec2 uv = UV * tile_scale;
	vec2 cell = fract(uv) - 0.5;
	float d = abs(cell.x) + abs(cell.y);
	vec3 col = mix(base_col, pattern_col, smoothstep(0.36, 0.32, d));
	float ring = smoothstep(0.03, 0.0, abs(d - 0.35));
	col = mix(col, trim_col, ring * 0.55);
	ALBEDO = col;
	ROUGHNESS = 0.90;
	SPECULAR = 0.20;
}
"""

static func clamp_floor(floor_num: int) -> int:
	return clampi(floor_num, 1, TOTAL_FLOORS)

static func day_to_floor(day: int) -> int:
	var d := maxi(1, day)
	var fl := int((d - 1) / DAYS_PER_FLOOR) + 1
	return clampi(fl, 1, TOTAL_FLOORS)

static func is_penthouse_ending_day(day: int, endless_mode: bool = false) -> bool:
	return (not endless_mode) and day >= FINAL_DAY

static func get_theme(floor_num: int) -> Dictionary:
	var fl := clamp_floor(floor_num)
	return (THEMES[fl] as Dictionary).duplicate(true)

static func get_floor_bet_limits(floor_num: int) -> Dictionary:
	var t := get_theme(floor_num)
	return {
		"min_bet": int(t["min_bet"]),
		"max_bet": int(t["max_bet"]),
	}

static func get_base_pool(floor_num: int) -> Array[String]:
	var fl := clamp_floor(floor_num)
	match fl:
		1:
			return FLOOR1_GAMES.duplicate()
		2:
			return FLOOR2_GAMES.duplicate()
		3:
			return FLOOR3_GAMES.duplicate()
		_:
			return ALL_16_GAMES.duplicate()

## Deterministically selects the machine game types for a given floor & day_seed.
## - Floor 1: shuffled 6 Floor 1 games.
## - Floor 2: shuffled 6 Floor 2 games.
## - Floor 3: all 4 Floor 3 games + seeded extras from Floors 1 & 2 up to needed_games (default 6).
## - Floor 4: seeded selection from all 16 games (stratified across Floors 1-3 first for variety).
static func select_floor_games(floor_num: int, day_seed: String, needed_games: int = 6) -> Array[String]:
	var fl := clamp_floor(floor_num)
	var target: int = clampi(needed_games, 1, ALL_16_GAMES.size())
	var rng := SeededRNG.new(day_seed).fork("floor_pool_%d" % fl)
	var out: Array[String] = []

	if fl == 1:
		var shuffled := rng.shuffle(FLOOR1_GAMES.duplicate())
		for i in range(mini(target, shuffled.size())):
			out.append(str(shuffled[i]))
		return out

	if fl == 2:
		var shuffled := rng.shuffle(FLOOR2_GAMES.duplicate())
		for i in range(mini(target, shuffled.size())):
			out.append(str(shuffled[i]))
		return out

	if fl == 3:
		var core := rng.shuffle(FLOOR3_GAMES.duplicate())
		for g in core:
			if out.size() < target:
				out.append(str(g))
		if out.size() < target:
			var extras_pool: Array = []
			extras_pool.append_array(FLOOR1_GAMES)
			extras_pool.append_array(FLOOR2_GAMES)
			var shuffled_extras := rng.shuffle(extras_pool)
			for g in shuffled_extras:
				if out.size() >= target:
					break
				var gs := str(g)
				if not out.has(gs):
					out.append(gs)
		return out

	# Floor 4 Apex Penthouse: draw across all 16 games with at least 2 from each floor tier when target >= 6
	if target >= 6:
		var f1 := rng.shuffle(FLOOR1_GAMES.duplicate())
		var f2 := rng.shuffle(FLOOR2_GAMES.duplicate())
		var f3 := rng.shuffle(FLOOR3_GAMES.duplicate())
		for i in range(2):
			out.append(str(f3[i]))
			out.append(str(f2[i]))
			out.append(str(f1[i]))
		if out.size() < target:
			var rest := rng.shuffle(ALL_16_GAMES.duplicate())
			for g in rest:
				if out.size() >= target:
					break
				var gs := str(g)
				if not out.has(gs):
					out.append(gs)
		return out

	var all_shuf := rng.shuffle(ALL_16_GAMES.duplicate())
	for i in range(mini(target, all_shuf.size())):
		out.append(str(all_shuf[i]))
	return out

static func build_carpet_material(floor_num: int) -> ShaderMaterial:
	var sh := Shader.new()
	sh.code = CARPET_SHADER_CODE
	var mat := ShaderMaterial.new()
	mat.shader = sh
	apply_carpet_shader_params(mat, floor_num)
	return mat

static func apply_carpet_shader_params(mat: ShaderMaterial, floor_num: int) -> void:
	if mat == null:
		return
	var t := get_theme(floor_num)
	mat.set_shader_parameter("base_col", t["carpet_base"])
	mat.set_shader_parameter("pattern_col", t["carpet_pattern"])
	mat.set_shader_parameter("trim_col", t["carpet_trim"])

static func apply_environment_theme(env: Environment, floor_num: int) -> void:
	if env == null:
		return
	var t := get_theme(floor_num)
	env.background_mode = Environment.BG_COLOR
	env.background_color = t["bg_color"]
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = t["ambient_color"]
	env.ambient_light_energy = float(t["ambient_energy"])
	env.fog_enabled = true
	env.fog_light_color = t["fog_color"]
	env.fog_density = float(t["fog_density"])
