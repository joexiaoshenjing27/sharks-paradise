class_name MoneyFmt
extends RefCounted

static func format_compact(amount: int) -> String:
	var sign_str := "-" if amount < 0 else ""
	var abs_val: float = abs(float(amount))
	if abs_val >= 1_000_000_000.0:
		return "%s$%sB" % [sign_str, _trim_decimals(abs_val / 1_000_000_000.0)]
	if abs_val >= 1_000_000.0:
		return "%s$%sM" % [sign_str, _trim_decimals(abs_val / 1_000_000.0)]
	if abs_val >= 10_000.0:
		return "%s$%sK" % [sign_str, _trim_decimals(abs_val / 1_000.0)]
	return "%s$%s" % [sign_str, _with_commas(int(round(abs_val)))]

static func format_full(amount: int) -> String:
	var sign_str := "-" if amount < 0 else ""
	return "%s$%s" % [sign_str, _with_commas(abs(amount))]

static func format_signed(amount: int) -> String:
	if amount > 0:
		return "+%s" % format_compact(amount)
	if amount < 0:
		return "-%s" % format_compact(abs(amount))
	return "$0"

static func _trim_decimals(val: float) -> String:
	var s := "%.2f" % val
	while s.ends_with("0"):
		s = s.left(s.length() - 1)
	if s.ends_with("."):
		s = s.left(s.length() - 1)
	return s

static func _with_commas(n: int) -> String:
	var s := str(n)
	var out := ""
	var count := 0
	for i in range(s.length() - 1, -1, -1):
		if count > 0 and count % 3 == 0:
			out = "," + out
		out = s[i] + out
		count += 1
	return out
