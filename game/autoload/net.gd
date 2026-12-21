extends Node

signal status_changed(msg: String)
signal players_changed
signal ready_state_changed(ready_count: int, total: int, countdown: float)
signal remote_pose_received(peer_id: int, pos: Vector3, rot_y: float, phase: String)
signal round_started(machine_id: String, outcome: Dictionary)
signal round_stepped(machine_id: String, step_data: Dictionary)
signal round_ended(machine_id: String, player_name: String, net_delta: int, outcome: Dictionary)
signal bet_rejected(machine_id: String, reason_key: String)
signal item_effect_applied(item_id: String, result: Dictionary)
signal host_left
signal player_knocked_down(target_pid: int, hit_dir: Vector3, by_pid: int)
signal limo_seats_changed(zone: String, seated_peers: Dictionary, total: int)
signal limo_departing(zone: String, next_phase: String)
signal pit_progress_changed(fallen_count: int, total: int, all_fallen: bool)

var ping_ms: int = 0
var last_snapshot_age_sec: float = 0.0
var desync_count: int = 0

var _ws: WebSocketPeer = null
var _ws_open: bool = false
var _mqtt_ready: bool = false
var _mqtt_broker_idx: int = 0
var _mqtt_ping_timer: float = 0.0
var _mqtt_connect_timer: float = 0.0
var _mqtt_reconnect_timer: float = 0.0
var _guest_offer_sdp: String = ""
var _guest_got_answer: bool = false
var _guest_offer_retry_timer: float = 0.0
var _guest_waiting_turn: bool = false
var _guest_waiting_turn_timer: float = 0.0
var _cached_turn_servers: Array = []
var _cached_turn_expires_ms: int = 0
var _fetching_turn: bool = false
var _sig_topic: String = ""
var _my_sig_id: String = ""
var _target_host_sig_id: String = "host"
var _out_cand_batches: Dictionary = {} # dst -> Array
var _cand_flush_timer: float = 0.0
var _rtc_peer: WebRTCMultiplayerPeer = null
var _rtc_conns: Dictionary = {} # godot_peer_id -> WebRTCPeerConnection
var _host_answers: Dictionary = {} # godot_peer_id -> String (cached answer SDP)
var _sig_to_godot: Dictionary = {} # sig_id -> godot_peer_id
var _godot_to_sig: Dictionary = {} # godot_peer_id -> sig_id
var _pending_candidates: Dictionary = {} # sig_id -> Array

var _join_timer: float = 0.0
var _joining: bool = false
var _reconnecting: bool = false
var _reconnect_timer: float = 0.0
var _resync_timer: float = 0.0
var _checksum_timer: float = 0.0
var _timer_sync_accum: float = 0.0
var _ping_timer: float = 0.0
var _ping_sent_ms: int = 0
var _last_seen_guest: Dictionary = {} # godot_id -> float (sec)
var _disconnected_grace: Dictionary = {} # player_name -> {stats, time}

# Group travel ready state (host-owned)
var _ready_zone: String = ""
var _ready_peers: Dictionary = {} # godot_id -> true
var _ready_countdown: float = -1.0
var _limo_zone: String = ""
var _limo_seated: Dictionary = {} # godot_id -> seat_idx
var _limo_departing_lock: bool = false
var _pit_fallen: Dictionary = {} # godot_id -> true
var _pit_resetting: bool = false

# Active authoritative machine rounds (host-owned)
var _round_counter: int = 0
var _active_rounds: Dictionary = {} # machine_id -> Dictionary
var _pending_settle_count: int = 0
var _bankrupt_ending: bool = false
var _bankrupt_check_accum: float = 0.0

func _ready() -> void:
	multiplayer.peer_connected.connect(_on_mp_peer_connected)
	multiplayer.peer_disconnected.connect(_on_mp_peer_disconnected)
	multiplayer.connected_to_server.connect(_on_mp_connected_to_server)
	multiplayer.connection_failed.connect(_on_mp_connection_failed)
	multiplayer.server_disconnected.connect(_on_mp_server_disconnected)
	if GameState.has_signal("timer_expired"):
		GameState.timer_expired.connect(_on_casino_timer_expired)
	if OS.has_feature("web"):
		_refresh_turn_credentials()

func _on_casino_timer_expired() -> void:
	if not GameState.is_authority() or GameState.phase != "casino":
		return
	_bankrupt_ending = false
	# Refund any uncompleted multi-step active rounds cleanly on forced timeout
	for mid in _active_rounds.keys():
		var r: Dictionary = _active_rounds[mid]
		var refund: int = int(r.get("actual_deduct", 0))
		if refund > 0:
			GameState.add_balance(refund, "timeout_refund", str(r.get("player_name", "")))
	_active_rounds.clear()
	GameState.enter_casino_entrance("return_timeout")
	_switch_phase_for_all("casino_entrance")

func _has_any_recovery_item() -> bool:
	if GameState.item_manager == null:
		return false
	if GameState.item_manager.has_method("has_any_recovery_item"):
		return bool(GameState.item_manager.call("has_any_recovery_item"))
	if GameState.golden_chip_armed or GameState.item_manager.count_item("golden_chip") > 0:
		return true
	if GameState.item_manager.count_item("time_machine") > 0 and not GameState.item_manager.snapshots.is_empty():
		return true
	if GameState.item_manager.count_item("angels_reel") > 0 and GameState.item_manager.last_loss > 0:
		return true
	if GameState.item_manager.count_item("quota_gun") > 0 and (GameState.body_effects == null or not GameState.body_effects.get_owned_parts().is_empty()):
		return true
	return false

func _show_hud_toast_all(msg_key: String) -> void:
	if GameState.network_role == "host":
		cl_toast.rpc(msg_key)
	_show_local_toast(msg_key)

func _show_local_toast(msg_key: String) -> void:
	if not is_inside_tree():
		return
	var cur := get_tree().current_scene
	if cur != null:
		var h: Variant = cur.get("hud")
		if h != null and h.has_method("show_toast"):
			h.call("show_toast", tr(msg_key), 3.0)

func _check_bankruptcy_end() -> void:
	if not GameState.is_authority() or GameState.phase != "casino" or _bankrupt_ending:
		return
	if GameState.bank > 0:
		return
	if not _active_rounds.is_empty() or _pending_settle_count > 0:
		return
	if _has_any_recovery_item():
		return
	_bankrupt_ending = true
	_show_hud_toast_all("hud.bankrupt_end")
	get_tree().create_timer(2.0).timeout.connect(func():
		if not _bankrupt_ending:
			return
		_bankrupt_ending = false
		if GameState.is_authority() and GameState.phase == "casino" and GameState.bank <= 0 and _active_rounds.is_empty() and _pending_settle_count <= 0 and not _has_any_recovery_item():
			_on_casino_timer_expired()
	)

func _assign_unique_color(requested_hex: String, exclude_pid: int = -1) -> String:
	var used: Dictionary = {}
	for pid in GameState.players.keys():
		if int(pid) == exclude_pid:
			continue
		var c := str(GameState.players[pid].get("color", "")).to_upper()
		if not c.is_empty():
			used[c] = true
	var req := requested_hex.strip_edges().to_upper()
	if not req.is_empty() and not used.has(req):
		return req
	for entry in Config.COSMETIC_COLORS:
		var cand := str(entry["hex"]).to_upper()
		if not used.has(cand):
			return cand
	return req if not req.is_empty() else "#6BC5F2"

func _refresh_turn_credentials() -> void:
	var ep := str(Config.NET.get("turn_endpoint", ""))
	if ep.is_empty() or _fetching_turn:
		return
	var now_ms := Time.get_ticks_msec()
	if not _cached_turn_servers.is_empty() and now_ms < _cached_turn_expires_ms:
		return
	_fetching_turn = true
	var req := HTTPRequest.new()
	req.timeout = 4.0
	add_child(req)
	req.request_completed.connect(func(_res: int, code: int, _hdrs: PackedStringArray, body: PackedByteArray):
		_fetching_turn = false
		req.queue_free()
		if code == 200 and body.size() > 0:
			var parsed = JSON.parse_string(body.get_string_from_utf8())
			if typeof(parsed) == TYPE_DICTIONARY and parsed.has("iceServers") and typeof(parsed["iceServers"]) == TYPE_ARRAY:
				var arr: Array = parsed["iceServers"]
				if not arr.is_empty():
					_cached_turn_servers = arr.duplicate(true)
					var ttl_sec := int(parsed.get("ttl", 3600))
					_cached_turn_expires_ms = Time.get_ticks_msec() + int(ttl_sec * 750)
	)
	var err := req.request(ep, PackedStringArray(), HTTPClient.METHOD_GET)
	if err != OK:
		_fetching_turn = false
		req.queue_free()

func _get_active_ice_servers() -> Array:
	var out := Config.get_ice_servers()
	for entry in _cached_turn_servers:
		if typeof(entry) == TYPE_DICTIONARY and entry.has("urls"):
			out.append(entry.duplicate(true))
	return out

func _generate_room_code() -> String:
	var alpha: String = str(Config.NET["room_alphabet"])
	var code := ""
	for _i in range(int(Config.NET["room_code_len"])):
		code += alpha[randi() % alpha.length()]
	return code

func _random_token(n: int = 10) -> String:
	var alpha := "abcdefghijklmnopqrstuvwxyz0123456789"
	var out := ""
	for _i in range(n):
		out += alpha[randi() % alpha.length()]
	return out

func host_room(player_name: String) -> void:
	if not OS.has_feature("web"):
		status_changed.emit(tr("coop.web_only"))
		return
	leave_room()
	GameState.network_role = "host"
	GameState.local_peer_id = 1
	GameState.local_player_name = player_name
	GameState.room_code = _generate_room_code()
	GameState.players = {
		1: {
			"id": 1, "name": player_name,
			"color": GameState.local_color_hex, "hat": GameState.local_hat,
			"outfit": GameState.local_outfit, "accessory": GameState.local_accessory,
			"neck_accessory": GameState.local_neck_accessory,
			"body_parts": GameState.body_effects.to_dict() if GameState.body_effects != null else {"eye": true, "mouth": true, "body": true},
			"phase": "lobby", "is_host": true,
		}
	}
	GameState.start_new_run(player_name)

	_rtc_peer = WebRTCMultiplayerPeer.new()
	_rtc_peer.create_server()
	multiplayer.multiplayer_peer = _rtc_peer

	_my_sig_id = "host"
	_sig_topic = "spg/v4/room/" + GameState.room_code
	_mqtt_broker_idx = 0
	_refresh_turn_credentials()
	_connect_signaling(_sig_topic)
	status_changed.emit(tr("coop.status_connecting_server"))
	get_tree().change_scene_to_file("res://scenes/lobby.tscn")

func join_room(room_code: String, player_name: String) -> void:
	if not OS.has_feature("web"):
		status_changed.emit(tr("coop.web_only"))
		return
	leave_room()
	GameState.network_role = "guest"
	GameState.local_player_name = player_name
	GameState.room_code = room_code.to_upper()
	var gid := randi_range(2, 2147483000)
	GameState.local_peer_id = gid

	_rtc_peer = WebRTCMultiplayerPeer.new()
	_rtc_peer.create_client(gid)
	multiplayer.multiplayer_peer = _rtc_peer

	_my_sig_id = "g_" + _random_token(8)
	_target_host_sig_id = "host"
	_sig_topic = "spg/v4/room/" + GameState.room_code
	_mqtt_broker_idx = 0
	_refresh_turn_credentials()
	_joining = true
	_join_timer = float(Config.NET["join_timeout_sec"])
	_connect_signaling(_sig_topic)
	status_changed.emit(tr("coop.status_connecting_server"))

func leave_room() -> void:
	_joining = false
	_reconnecting = false
	_ready_zone = ""
	_ready_peers.clear()
	_ready_countdown = -1.0
	_limo_zone = ""
	_limo_seated.clear()
	_limo_departing_lock = false
	_pit_fallen.clear()
	_pit_resetting = false
	_active_rounds.clear()
	_pending_settle_count = 0
	_bankrupt_ending = false
	_out_cand_batches.clear()
	if _ws != null:
		_ws.close()
		_ws = null
	_ws_open = false
	_mqtt_ready = false
	_mqtt_ping_timer = 0.0
	_mqtt_connect_timer = 0.0
	_mqtt_reconnect_timer = 0.0
	_guest_offer_sdp = ""
	_guest_got_answer = false
	_guest_offer_retry_timer = 0.0
	_guest_waiting_turn = false
	_guest_waiting_turn_timer = 0.0
	for pc in _rtc_conns.values():
		if pc is WebRTCPeerConnection:
			pc.close()
	_rtc_conns.clear()
	_host_answers.clear()
	_sig_to_godot.clear()
	_godot_to_sig.clear()
	_pending_candidates.clear()
	if _rtc_peer != null:
		_rtc_peer.close()
		_rtc_peer = null
	multiplayer.multiplayer_peer = null
	GameState.network_role = "solo"
	GameState.local_peer_id = 1
	GameState.room_code = ""
	GameState.players.clear()

func continue_solo_from_snapshot() -> void:
	var saved_snap := GameState.to_snapshot()
	var saved_name := GameState.local_player_name
	leave_room()
	GameState.network_role = "solo"
	GameState.local_peer_id = 1
	GameState.local_player_name = saved_name
	GameState.apply_snapshot(saved_snap)
	status_changed.emit("")

func _connect_signaling(topic: String) -> void:
	if _ws != null:
		_ws.close()
	_ws = WebSocketPeer.new()
	_ws.supported_protocols = PackedStringArray(["mqtt"])
	var urls: Array = Config.NET.get("signal_mqtt_urls", ["wss://broker.hivemq.com:8884/mqtt"])
	var url := str(urls[_mqtt_broker_idx % urls.size()])
	_sig_topic = topic
	_ws_open = false
	_mqtt_ready = false
	_mqtt_ping_timer = 0.0
	_mqtt_connect_timer = 6.0
	_mqtt_reconnect_timer = 0.0
	_ws.connect_to_url(url)

func _mqtt_encode_str(s: String) -> PackedByteArray:
	var b := s.to_utf8_buffer()
	var out := PackedByteArray()
	out.append((b.size() >> 8) & 0xFF)
	out.append(b.size() & 0xFF)
	out.append_array(b)
	return out

func _mqtt_encode_rem(n: int) -> PackedByteArray:
	var out := PackedByteArray()
	var v := n
	while true:
		var d := v % 128
		v = int(v / 128)
		if v > 0:
			d = d | 128
		out.append(d)
		if v == 0:
			break
	return out

func _mqtt_send_connect() -> void:
	if _ws == null:
		return
	var body := PackedByteArray()
	body.append_array(_mqtt_encode_str("MQTT"))
	body.append(4) # Protocol Level 4 (MQTT 3.1.1)
	body.append(2) # Clean Session
	body.append(0)
	body.append(60) # Keepalive 60s
	body.append_array(_mqtt_encode_str("sp_" + _my_sig_id + "_" + _random_token(4)))
	var pkt := PackedByteArray([0x10])
	pkt.append_array(_mqtt_encode_rem(body.size()))
	pkt.append_array(body)
	_ws.send(pkt, WebSocketPeer.WRITE_MODE_BINARY)

func _mqtt_send_subscribe(topic: String) -> void:
	if _ws == null:
		return
	var body := PackedByteArray([0x00, 0x01]) # Packet ID 1
	body.append_array(_mqtt_encode_str(topic))
	body.append(0) # QoS 0
	var pkt := PackedByteArray([0x82])
	pkt.append_array(_mqtt_encode_rem(body.size()))
	pkt.append_array(body)
	_ws.send(pkt, WebSocketPeer.WRITE_MODE_BINARY)

func _sig_post(mtype: String, dst: String, payload: Variant) -> void:
	if _sig_topic.is_empty() or _ws == null or not _mqtt_ready:
		return
	if _ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
		return
	var env := {"type": mtype, "src": _my_sig_id, "dst": dst, "payload": payload}
	var body := PackedByteArray()
	body.append_array(_mqtt_encode_str(_sig_topic))
	body.append_array(JSON.stringify(env).to_utf8_buffer())
	var pkt := PackedByteArray([0x30]) # PUBLISH QoS 0
	pkt.append_array(_mqtt_encode_rem(body.size()))
	pkt.append_array(body)
	_ws.send(pkt, WebSocketPeer.WRITE_MODE_BINARY)

func _queue_ice_candidate(dst: String, media: String, index: int, cand_name: String) -> void:
	if not _out_cand_batches.has(dst):
		_out_cand_batches[dst] = []
	(_out_cand_batches[dst] as Array).append({"media": media, "index": index, "name": cand_name})

func _flush_ice_candidates() -> void:
	if _out_cand_batches.is_empty():
		return
	for dst in _out_cand_batches.keys():
		var batch: Array = _out_cand_batches[dst]
		if not batch.is_empty():
			_sig_post("CANDIDATES", str(dst), batch)
	_out_cand_batches.clear()

func _process(delta: float) -> void:
	last_snapshot_age_sec += delta

	# Poll MQTT-over-WSS signaling
	if _ws != null:
		_ws.poll()
		var st := _ws.get_ready_state()
		if st == WebSocketPeer.STATE_OPEN:
			if not _ws_open:
				_ws_open = true
				_mqtt_send_connect()
			while _ws.get_available_packet_count() > 0:
				_handle_mqtt_frame(_ws.get_packet())
			if _mqtt_ready:
				_mqtt_ping_timer += delta
				if _mqtt_ping_timer >= 25.0:
					_mqtt_ping_timer = 0.0
					_ws.send(PackedByteArray([0xC0, 0x00]), WebSocketPeer.WRITE_MODE_BINARY)
		elif st == WebSocketPeer.STATE_CLOSED:
			var was_ready := _mqtt_ready
			_ws_open = false
			_mqtt_ready = false
			if GameState.network_role in ["host", "guest"] and not _sig_topic.is_empty() and _mqtt_reconnect_timer <= 0.0:
				var urls: Array = Config.NET.get("signal_mqtt_urls", [])
				if not was_ready and urls.size() > 1:
					_mqtt_broker_idx = (_mqtt_broker_idx + 1) % urls.size()
				_mqtt_reconnect_timer = 1.2
		if not _mqtt_ready and _mqtt_connect_timer > 0.0 and _mqtt_reconnect_timer <= 0.0:
			_mqtt_connect_timer -= delta
			if _mqtt_connect_timer <= 0.0:
				var urls: Array = Config.NET.get("signal_mqtt_urls", [])
				if urls.size() > 1:
					_mqtt_broker_idx = (_mqtt_broker_idx + 1) % urls.size()
				_connect_signaling(_sig_topic)
	if _mqtt_reconnect_timer > 0.0:
		_mqtt_reconnect_timer -= delta
		if _mqtt_reconnect_timer <= 0.0 and GameState.network_role in ["host", "guest"] and not _sig_topic.is_empty():
			_connect_signaling(_sig_topic)

	# Wait briefly for TURN credentials before sending guest WebRTC offer
	if _guest_waiting_turn:
		_guest_waiting_turn_timer -= delta
		if (not _fetching_turn) or (not _cached_turn_servers.is_empty()) or _guest_waiting_turn_timer <= 0.0:
			_guest_waiting_turn = false
			if _joining and GameState.network_role == "guest" and _mqtt_ready:
				_guest_start_webrtc_offer()

	# Periodically re-send guest OFFER until host ANSWER arrives (recovers from MQTT drops / host reconnects)
	if _joining and GameState.network_role == "guest" and _mqtt_ready and not _guest_got_answer and not _guest_offer_sdp.is_empty():
		_guest_offer_retry_timer -= delta
		if _guest_offer_retry_timer <= 0.0:
			_guest_offer_retry_timer = 8.0
			_sig_post("OFFER", _target_host_sig_id, {"sdp": _guest_offer_sdp, "godot_id": GameState.local_peer_id, "name": GameState.local_player_name})

	# Flush batched ICE candidates every 0.15s
	if not _out_cand_batches.is_empty():
		_cand_flush_timer += delta
		if _cand_flush_timer >= 0.15:
			_cand_flush_timer = 0.0
			_flush_ice_candidates()

	# Poll all WebRTC peer connections
	for pc in _rtc_conns.values():
		if pc is WebRTCPeerConnection:
			pc.poll()

	# Join timeout
	if _joining:
		_join_timer -= delta
		if _join_timer <= 0.0:
			_joining = false
			status_changed.emit(tr("coop.err_timeout"))
			leave_room()

	# Guest reconnect window after host disconnect
	if _reconnecting:
		_reconnect_timer -= delta
		if _reconnect_timer <= 0.0:
			_reconnecting = false
			host_left.emit()

	# Periodic bankruptcy check in solo & host while on casino floor
	if GameState.is_authority() and GameState.phase == "casino":
		_bankrupt_check_accum += delta
		if _bankrupt_check_accum >= 1.0:
			_bankrupt_check_accum = 0.0
			_check_bankruptcy_end()

	# Host periodic authority syncs
	if GameState.network_role == "host":
		_resync_timer += delta
		if _resync_timer >= float(Config.NET["resync_sec"]):
			_resync_timer = 0.0
			if GameState.players.size() > 1:
				cl_snapshot.rpc(GameState.to_snapshot())
		_checksum_timer += delta
		if _checksum_timer >= float(Config.NET["checksum_sec"]):
			_checksum_timer = 0.0
			if GameState.players.size() > 1:
				cl_checksum.rpc(GameState.compute_checksum())
		if GameState.phase == "casino":
			_timer_sync_accum += delta
			if _timer_sync_accum >= 1.0:
				_timer_sync_accum = 0.0
				if GameState.players.size() > 1:
					cl_timer.rpc(GameState.timer_remaining)
		if _ready_countdown > 0.0:
			_ready_countdown -= delta
			var total := maxi(1, GameState.players.size())
			_broadcast_ready_state(_ready_peers.size(), total, maxf(0.0, _ready_countdown))
			if _ready_countdown <= 0.0:
				_execute_group_travel()
		# Check 10s guest heartbeat timeout
		var now_s := Time.get_ticks_msec() / 1000.0
		for gid in _last_seen_guest.keys():
			if now_s - float(_last_seen_guest[gid]) > float(Config.NET["guest_timeout_sec"]):
				_remove_guest(int(gid))
	elif GameState.network_role == "guest":
		# Guest local timer interpolation + 2s heartbeat/ping
		if GameState.phase == "casino" and GameState.timer_running:
			GameState.timer_remaining = maxf(0.0, GameState.timer_remaining - delta)
		_ping_timer += delta
		if _ping_timer >= float(Config.NET["heartbeat_sec"]):
			_ping_timer = 0.0
			if multiplayer.multiplayer_peer != null and multiplayer.get_peers().has(1):
				_ping_sent_ms = Time.get_ticks_msec()
				req_ping.rpc_id(1, _ping_sent_ms)

func _handle_mqtt_frame(pkt: PackedByteArray) -> void:
	var offset := 0
	var total := pkt.size()
	while offset < total:
		if offset + 2 > total:
			break
		var hdr := pkt[offset]
		var ptype := (hdr >> 4) & 0x0F
		var idx := offset + 1
		var mult := 1
		var rem := 0
		while idx < total:
			var b := pkt[idx]
			idx += 1
			rem += (b & 127) * mult
			if (b & 128) == 0:
				break
			mult *= 128
		var pkt_end := idx + rem
		if pkt_end > total:
			break
		if ptype == 2: # CONNACK
			_mqtt_send_subscribe(_sig_topic)
		elif ptype == 9: # SUBACK
			if not _mqtt_ready:
				_mqtt_ready = true
				if GameState.network_role == "host":
					status_changed.emit(tr("coop.status_joined"))
				elif GameState.network_role == "guest":
					status_changed.emit(tr("coop.status_looking_room"))
					if not _rtc_conns.has(1):
						if _fetching_turn and _cached_turn_servers.is_empty():
							_guest_waiting_turn = true
							_guest_waiting_turn_timer = 2.5
						else:
							_guest_start_webrtc_offer()
					elif not _guest_got_answer and not _guest_offer_sdp.is_empty():
						_sig_post("OFFER", _target_host_sig_id, {"sdp": _guest_offer_sdp, "godot_id": GameState.local_peer_id, "name": GameState.local_player_name})
		elif ptype == 3: # PUBLISH
			if idx + 2 <= pkt_end:
				var tlen := (pkt[idx] << 8) | pkt[idx + 1]
				var pstart := idx + 2 + tlen
				var qos := (hdr >> 1) & 0x03
				if qos > 0:
					pstart += 2
				if pstart <= pkt_end:
					var raw := pkt.slice(pstart, pkt_end).get_string_from_utf8()
					_handle_sig_json(raw)
		offset = pkt_end

func _handle_sig_json(raw: String) -> void:
	var parsed = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		return
	var src := str(parsed.get("src", ""))
	var dst := str(parsed.get("dst", ""))
	if src == _my_sig_id:
		return
	if not dst.is_empty() and dst != _my_sig_id:
		return
	var mtype := str(parsed.get("type", ""))
	match mtype:
		"OFFER":
			if GameState.network_role == "host":
				_host_handle_offer(src, parsed.get("payload", {}))
		"ANSWER":
			if GameState.network_role == "guest":
				_guest_handle_answer(parsed.get("payload", {}))
		"CANDIDATES":
			var arr = parsed.get("payload", [])
			if typeof(arr) == TYPE_ARRAY:
				for c in arr:
					if typeof(c) == TYPE_DICTIONARY:
						_handle_ice_candidate(src, c)

func _guest_start_webrtc_offer() -> void:
	status_changed.emit(tr("coop.status_connecting_host"))
	var pc := WebRTCPeerConnection.new()
	pc.initialize({"iceServers": _get_active_ice_servers()})
	pc.session_description_created.connect(func(sdp_type: String, sdp: String):
		pc.set_local_description(sdp_type, sdp)
		_guest_offer_sdp = sdp
		_guest_got_answer = false
		_guest_offer_retry_timer = 8.0
		_sig_post("OFFER", _target_host_sig_id, {"sdp": sdp, "godot_id": GameState.local_peer_id, "name": GameState.local_player_name})
	)
	pc.ice_candidate_created.connect(func(media: String, index: int, cand_name: String):
		_queue_ice_candidate(_target_host_sig_id, media, index, cand_name)
	)
	_rtc_conns[1] = pc
	_sig_to_godot[_target_host_sig_id] = 1
	_godot_to_sig[1] = _target_host_sig_id
	_rtc_peer.add_peer(pc, 1)
	pc.create_offer()

func _host_handle_offer(src_id: String, payload: Dictionary) -> void:
	if GameState.players.size() >= int(Config.NET["max_players"]):
		_sig_post("ANSWER", src_id, {"reject": "full"})
		return
	var gid := int(payload.get("godot_id", 0))
	var sdp := str(payload.get("sdp", ""))
	if gid <= 1 or sdp.is_empty():
		return
	# Handle duplicate/retry OFFER from the same guest without destroying an active handshake
	if _rtc_conns.has(gid):
		var old_pc: Variant = _rtc_conns[gid]
		if old_pc is WebRTCPeerConnection:
			var old_conn: WebRTCPeerConnection = old_pc as WebRTCPeerConnection
			var cst: int = old_conn.get_connection_state()
			if cst == WebRTCPeerConnection.STATE_NEW or cst == WebRTCPeerConnection.STATE_CONNECTING or cst == WebRTCPeerConnection.STATE_CONNECTED:
				if _host_answers.has(gid):
					_sig_post("ANSWER", src_id, {"sdp": str(_host_answers[gid])})
				return
			old_conn.close()
		_rtc_conns.erase(gid)
		_host_answers.erase(gid)
		if _rtc_peer != null:
			_rtc_peer.remove_peer(gid)
	var pc := WebRTCPeerConnection.new()
	pc.initialize({"iceServers": _get_active_ice_servers()})
	pc.session_description_created.connect(func(sdp_type: String, ans_sdp: String):
		pc.set_local_description(sdp_type, ans_sdp)
		_host_answers[gid] = ans_sdp
		_sig_post("ANSWER", src_id, {"sdp": ans_sdp})
	)
	pc.ice_candidate_created.connect(func(media: String, index: int, cand_name: String):
		_queue_ice_candidate(src_id, media, index, cand_name)
	)
	_rtc_conns[gid] = pc
	_sig_to_godot[src_id] = gid
	_godot_to_sig[gid] = src_id
	_rtc_peer.add_peer(pc, gid)
	pc.set_remote_description("offer", sdp)
	if _pending_candidates.has(src_id):
		for c in _pending_candidates[src_id]:
			pc.add_ice_candidate(str(c["media"]), int(c["index"]), str(c["name"]))
		_pending_candidates.erase(src_id)

func _guest_handle_answer(payload: Dictionary) -> void:
	if str(payload.get("reject", "")) == "full":
		_joining = false
		status_changed.emit(tr("coop.err_full"))
		leave_room()
		return
	var sdp := str(payload.get("sdp", ""))
	var pc: WebRTCPeerConnection = _rtc_conns.get(1, null)
	if pc != null and not sdp.is_empty() and not _guest_got_answer:
		_guest_got_answer = true
		pc.set_remote_description("answer", sdp)
		status_changed.emit(tr("coop.status_syncing"))

func _handle_ice_candidate(src_id: String, payload: Dictionary) -> void:
	var gid := int(_sig_to_godot.get(src_id, 0))
	var pc: WebRTCPeerConnection = _rtc_conns.get(gid, null)
	if pc != null:
		pc.add_ice_candidate(str(payload.get("media", "")), int(payload.get("index", 0)), str(payload.get("name", "")))
	else:
		if not _pending_candidates.has(src_id):
			_pending_candidates[src_id] = []
		_pending_candidates[src_id].append(payload)

func _on_mp_peer_connected(id: int) -> void:
	if GameState.network_role == "host":
		_last_seen_guest[id] = Time.get_ticks_msec() / 1000.0

func _on_mp_peer_disconnected(id: int) -> void:
	if GameState.network_role == "host":
		_remove_guest(id)

func _on_mp_connected_to_server() -> void:
	_joining = false
	_reconnecting = false
	status_changed.emit(tr("coop.status_syncing"))
	req_hello.rpc_id(1, GameState.local_player_name, GameState.local_color_hex, GameState.local_hat)

func _on_mp_connection_failed() -> void:
	if _joining:
		_joining = false
		status_changed.emit(tr("coop.err_unreachable"))
		leave_room()

func _on_mp_server_disconnected() -> void:
	if GameState.network_role == "guest":
		_reconnecting = true
		_reconnect_timer = float(Config.NET["host_reconnect_sec"])
		status_changed.emit(tr("coop.status_connecting_host"))

func _remove_guest(gid: int) -> void:
	_last_seen_guest.erase(gid)
	var was_ready_zone := _ready_zone
	var was_limo_zone := _limo_zone
	_ready_peers.erase(gid)
	_limo_seated.erase(gid)
	_pit_fallen.erase(gid)
	if GameState.players.has(gid):
		var pname := str(GameState.players[gid].get("name", ""))
		if GameState.player_stats.has(str(gid)):
			_disconnected_grace[pname] = {"stats": GameState.player_stats[str(gid)].duplicate(true), "time": Time.get_ticks_msec() / 1000.0}
		GameState.players.erase(gid)
		if _rtc_conns.has(gid):
			(_rtc_conns[gid] as WebRTCPeerConnection).close()
			_rtc_conns.erase(gid)
		if GameState.network_role == "host":
			cl_player_left.rpc(gid)
		players_changed.emit()
		# Re-evaluate group gates so disconnects never deadlock Limo, Elevator, or Burial Pit
		if not was_limo_zone.is_empty() and not _limo_departing_lock:
			_evaluate_limo_seats(was_limo_zone)
		if not was_ready_zone.is_empty():
			if not _ready_peers.is_empty():
				_evaluate_ready_peers()
			else:
				_ready_zone = ""
				_ready_countdown = -1.0
				_broadcast_ready_state(0, maxi(1, GameState.players.size()), -1.0)
		if GameState.phase == "burial_pit" and not _pit_resetting and not _pit_fallen.is_empty():
			_evaluate_pit_fallen()

# ==============================================================================
# PUBLIC REQUEST API (Solo / Host execute directly; Guest sends RPC to Host)
# ==============================================================================
func request_set_bet(machine_id: String, amount: int) -> void:
	if GameState.is_authority():
		_auth_set_bet(GameState.local_peer_id, machine_id, amount)
	else:
		req_set_bet.rpc_id(1, machine_id, amount)

func request_set_choice(machine_id: String, choice: Variant) -> void:
	if GameState.is_authority():
		_auth_set_choice(GameState.local_peer_id, machine_id, choice)
	else:
		req_set_choice.rpc_id(1, machine_id, choice)

func request_press_bet(machine_id: String) -> void:
	if GameState.is_authority():
		_auth_press_bet(GameState.local_peer_id, machine_id)
	else:
		req_press_bet.rpc_id(1, machine_id)

func request_round_action(machine_id: String, action: Variant) -> void:
	if GameState.is_authority():
		_auth_round_action(GameState.local_peer_id, machine_id, action)
	else:
		req_round_action.rpc_id(1, machine_id, action)

func request_use_item(item_id: String, ctx: Dictionary = {}) -> Dictionary:
	if GameState.is_authority():
		return _auth_use_item(GameState.local_peer_id, item_id, ctx)
	else:
		req_use_item.rpc_id(1, item_id, ctx)
		return {"ok": true, "pending": true}

func request_shredder_action(action: String, part_id: String) -> Dictionary:
	if GameState.is_authority():
		return _auth_shredder_action(GameState.local_peer_id, action, part_id)
	else:
		req_shredder.rpc_id(1, action, part_id)
		return {"ok": true, "pending": true}

func request_lobby_action(action: String) -> void:
	if GameState.is_authority():
		_auth_lobby_action(GameState.local_peer_id, action)
	else:
		req_lobby.rpc_id(1, action)

func request_travel_ready(zone: String) -> void:
	if GameState.is_authority():
		_auth_ready(GameState.local_peer_id, zone)
	else:
		req_ready.rpc_id(1, zone)

func request_limo_seat(zone: String, seated: bool) -> void:
	if GameState.is_authority():
		_auth_limo_seat(GameState.local_peer_id, zone, seated)
	else:
		req_limo_seat.rpc_id(1, zone, seated)

func request_select_floor(target_floor: int) -> void:
	if GameState.is_authority():
		_auth_select_floor(target_floor)
	else:
		req_select_floor.rpc_id(1, target_floor)

func request_bat_hit(target_pid: int, hit_dir: Vector3) -> void:
	if GameState.is_authority():
		_auth_bat_hit(GameState.local_peer_id, target_pid, hit_dir)
	else:
		req_bat_hit.rpc_id(1, target_pid, hit_dir)

func request_pit_fallen() -> void:
	if GameState.is_authority():
		_auth_pit_fallen(GameState.local_peer_id)
	else:
		req_pit_fallen.rpc_id(1)

func send_appearance_update() -> void:
	var app := GameState.get_local_appearance()
	GameState.appearance_changed.emit()
	if GameState.network_role == "host":
		if GameState.players.has(1):
			for k in app.keys():
				GameState.players[1][k] = app[k]
			cl_player_joined.rpc(1, GameState.players[1])
			players_changed.emit()
	elif GameState.network_role == "guest":
		req_appearance_full.rpc_id(1, app)

func send_local_pose(pos: Vector3, rot_y: float) -> void:
	if GameState.network_role == "solo":
		return
	if multiplayer.multiplayer_peer != null and not multiplayer.get_peers().is_empty():
		rpc_pose.rpc(GameState.local_peer_id, pos, rot_y, GameState.phase)

# ==============================================================================
# AUTHORITATIVE HOST HANDLERS (Single Source of Truth)
# ==============================================================================
func _player_name_for(pid: int) -> String:
	if GameState.players.has(pid):
		return str(GameState.players[pid].get("name", "Player"))
	return GameState.local_player_name

func _auth_set_bet(_sender_id: int, machine_id: String, amount: int) -> void:
	if not GameState.assert_authority("set_bet"):
		return
	var res := GameState.set_machine_saved_bet(machine_id, amount)
	var mstate: Dictionary = GameState.machines.get(machine_id, {}).duplicate(true)
	mstate["clamped"] = str(res.get("clamped", ""))
	if GameState.network_role == "host":
		cl_machine_state.rpc(machine_id, mstate)
	GameState.machine_state_changed.emit(machine_id, mstate)

func _auth_set_choice(_sender_id: int, machine_id: String, choice: Variant) -> void:
	if not GameState.assert_authority("set_choice"):
		return
	GameState.set_machine_choice(machine_id, choice)
	var mstate: Dictionary = GameState.machines.get(machine_id, {}).duplicate(true)
	if GameState.network_role == "host":
		cl_machine_state.rpc(machine_id, mstate)

func _game_type_for_machine(machine_id: String) -> String:
	for m in GameState.floor_layout.get("machines", []):
		if str(m["id"]) == machine_id:
			return str(m["game"])
	# Fallback parse from prefix (e.g. wheel_of_fortune_1)
	var parts := machine_id.split("_")
	parts.resize(maxi(1, parts.size() - 1))
	return "_".join(parts)

func _is_choice_valid_for_game(game_type: String, choice: Variant) -> bool:
	match game_type:
		"roulette":
			if typeof(choice) == TYPE_STRING:
				return not str(choice).is_empty()
			if typeof(choice) == TYPE_ARRAY:
				return not (choice as Array).is_empty()
			if typeof(choice) == TYPE_DICTIONARY:
				return not (choice as Dictionary).is_empty()
			return false
		"duck_race":
			return choice != null and int(choice) >= 0 and int(choice) <= 3
		"street_craps":
			return choice != null and str(choice) in ["pass", "dont_pass", "field", "seven"]
		"keno":
			return not KenoLogic.normalize_picks(choice).is_empty()
		"money_wheel":
			return choice != null and str(choice) in ["green", "blue", "purple", "gold"]
		"baccarat":
			return BaccaratLogic.is_valid_choice(choice)
		_:
			return true

func _auth_press_bet(sender_id: int, machine_id: String) -> void:
	if not GameState.assert_authority("press_bet"):
		return
	var mstate: Dictionary = GameState.machines.get(machine_id, {})
	if str(mstate.get("round_state", "IDLE")) != "IDLE":
		return
	var game_type := _game_type_for_machine(machine_id)
	var min_b := GameState.get_effective_min_bet(machine_id)
	var max_b := GameState.get_effective_max_bet(machine_id)
	var eff_min := mini(min_b, GameState.bank) if (GameState.bank > 0 and GameState.bank < min_b) else min_b
	var wager := clampi(int(mstate.get("saved_bet", eff_min)), eff_min, max_b)
	var choice: Variant = mstate.get("choice", null)

	if not _is_choice_valid_for_game(game_type, choice):
		_emit_reject(sender_id, machine_id, "keypad.pick_choice")
		return

	var golden_free: bool = GameState.item_manager != null and GameState.item_manager.is_golden_chip_armed_for(machine_id)
	# If 0 < bank < min_bet and not using Golden Chip, automatically allow all-in with remaining cash
	if not golden_free and GameState.bank > 0 and GameState.bank < min_b and wager > GameState.bank:
		wager = GameState.bank
	var actual_deduct: int = 0 if golden_free else wager
	if not golden_free and (GameState.bank <= 0 or GameState.bank < wager):
		_emit_reject(sender_id, machine_id, "keypad.not_enough_money")
		return

	var pname := _player_name_for(sender_id)
	if actual_deduct > 0:
		GameState.add_balance(-actual_deduct, "bet_" + game_type, pname)
	GameState.record_player_bet(str(sender_id), pname, actual_deduct)
	GameState.set_machine_round_state(machine_id, "PLAYING")
	_broadcast_bank(-actual_deduct, "bet_" + game_type, pname)

	_round_counter += 1
	var rng := SeededRNG.new("%s::%s::%d" % [GameState.day_seed, machine_id, _round_counter])

	# Multi-step interactive games (7)
	if game_type in ["blackjack", "street_craps", "penguin_cross", "crash", "dragon_tower", "poker_1p", "mine_sweeper"]:
		var start_res: Dictionary = {}
		match game_type:
			"blackjack":
				start_res = BlackjackLogic.start_round(wager, choice, rng)
			"street_craps":
				start_res = StreetCrapsLogic.start_round(wager, choice, rng)
			"penguin_cross":
				start_res = PenguinCrossLogic.start_round(wager, choice, rng)
			"crash":
				start_res = CrashLogic.start_round(wager, choice, rng)
			"dragon_tower":
				start_res = DragonTowerLogic.start_round(wager, choice, rng)
			"poker_1p":
				start_res = Poker1PLogic.start_round(wager, choice, rng)
			"mine_sweeper":
				start_res = MineSweeperLogic.start_round(wager, choice, rng)

		var pub_init: Dictionary = start_res.get("public_init", {})
		_active_rounds[machine_id] = {
			"game": game_type,
			"sender_id": sender_id,
			"player_name": pname,
			"wager": wager,
			"actual_deduct": actual_deduct,
			"state": start_res.get("state", {}),
			"rng": rng,
		}
		_broadcast_round_start(machine_id, pub_init)
		if bool(start_res.get("auto_settle", false)):
			var auto_out: Dictionary = start_res.get("outcome", {})
			_active_rounds.erase(machine_id)
			var auto_dur := 1.05 if game_type == "street_craps" else 0.90
			_pending_settle_count += 1
			get_tree().create_timer(auto_dur).timeout.connect(func():
				_pending_settle_count = maxi(0, _pending_settle_count - 1)
				_settle_machine_round(machine_id, game_type, sender_id, pname, wager, actual_deduct, int(auto_out.get("payout", 0)), auto_out)
			)
		return

	# Single-shot games (9)
	var outcome: Dictionary = {}
	var anim_dur := 1.55
	match game_type:
		"roulette":
			outcome = RouletteLogic.resolve(wager, choice, rng)
			anim_dur = 3.25
		"wheel_of_fortune":
			outcome = WheelOfFortuneLogic.resolve(wager, choice, rng)
			anim_dur = 3.30
		"duck_race":
			outcome = DuckRaceLogic.resolve(wager, choice, rng)
			anim_dur = 4.25
		"slots":
			outcome = SlotsLogic.resolve(wager, choice, rng)
			anim_dur = 2.85 if bool(outcome.get("has_suspense", false)) else 2.25
		"hilo":
			outcome = HiLoLogic.resolve(wager, choice, rng)
			anim_dur = 1.55
		"keno":
			outcome = KenoLogic.resolve(wager, choice, rng)
			anim_dur = 2.20
		"plinko":
			outcome = PlinkoLogic.resolve(wager, choice, rng)
			anim_dur = 2.10
		"money_wheel":
			outcome = MoneyWheelLogic.resolve(wager, choice, rng)
			anim_dur = 3.30
		"baccarat":
			outcome = BaccaratLogic.resolve(wager, choice, rng)
			anim_dur = 2.20

	_broadcast_round_start(machine_id, outcome)
	var payout := int(outcome.get("payout", 0))
	_pending_settle_count += 1
	get_tree().create_timer(anim_dur).timeout.connect(func():
		_pending_settle_count = maxi(0, _pending_settle_count - 1)
		_settle_machine_round(machine_id, game_type, sender_id, pname, wager, actual_deduct, payout, outcome)
	)

func _auth_round_action(sender_id: int, machine_id: String, action_var: Variant) -> void:
	if not GameState.assert_authority("round_action"):
		return
	if not _active_rounds.has(machine_id):
		return
	var r: Dictionary = _active_rounds[machine_id]
	var game_type := str(r.get("game", ""))
	var act_name := ""
	var payload: Dictionary = {}
	if typeof(action_var) == TYPE_DICTIONARY:
		payload = (action_var as Dictionary).duplicate(true)
		act_name = str(payload.get("action", "")).to_lower()
	else:
		act_name = str(action_var).to_lower()

	# Pre-validate Blackjack double down funds
	if game_type == "blackjack" and act_name == "double":
		var orig_wager := int(r["wager"])
		if GameState.bank < orig_wager:
			_emit_reject(sender_id, machine_id, "keypad.not_enough_money")
			return

	var step_res: Dictionary = {}
	var st: Dictionary = r["state"]
	var rng: SeededRNG = r["rng"]
	match game_type:
		"blackjack":
			step_res = BlackjackLogic.step_round(st, act_name, payload, rng)
		"street_craps":
			step_res = StreetCrapsLogic.step_round(st, act_name, payload, rng)
		"penguin_cross":
			step_res = PenguinCrossLogic.step_round(st, act_name, payload, rng)
		"crash":
			step_res = CrashLogic.step_round(st, act_name, payload, rng)
		"dragon_tower":
			step_res = DragonTowerLogic.step_round(st, act_name, payload, rng)
		"poker_1p":
			step_res = Poker1PLogic.step_round(st, act_name, payload, rng)
		"mine_sweeper":
			step_res = MineSweeperLogic.step_round(st, act_name, payload, rng)
		_:
			return

	var extra_wager := int(step_res.get("extra_wager", 0))
	if extra_wager > 0:
		var orig_pid := int(r["sender_id"])
		var orig_name := str(r["player_name"])
		GameState.add_balance(-extra_wager, game_type + "_extra", orig_name)
		GameState.record_player_bet(str(orig_pid), orig_name, extra_wager)
		r["wager"] = int(r["wager"]) + extra_wager
		r["actual_deduct"] = int(r["actual_deduct"]) + extra_wager
		_broadcast_bank(-extra_wager, game_type + "_extra", orig_name)

	r["state"] = step_res.get("state", st)
	_active_rounds[machine_id] = r

	var sdata: Dictionary = step_res.get("step_data", {})
	if not sdata.is_empty():
		_broadcast_round_step(machine_id, sdata)

	if bool(step_res.get("finished", false)):
		_active_rounds.erase(machine_id)
		var out: Dictionary = step_res.get("outcome", {})
		var settle_delay := 0.95 if game_type in ["street_craps", "blackjack", "poker_1p"] else 0.35
		var final_wager := int(r["wager"])
		var final_deduct := int(r["actual_deduct"])
		var oid := int(r["sender_id"])
		var oname := str(r["player_name"])
		_pending_settle_count += 1
		get_tree().create_timer(settle_delay).timeout.connect(func():
			_pending_settle_count = maxi(0, _pending_settle_count - 1)
			_settle_machine_round(machine_id, game_type, oid, oname, final_wager, final_deduct, int(out.get("payout", 0)), out)
		)

func _settle_machine_round(machine_id: String, game_type: String, owner_id: int, pname: String, wager: int, actual_deduct: int, raw_payout: int, outcome: Dictionary) -> void:
	if not GameState.is_authority() or GameState.phase != "casino":
		return
	var final_payout := raw_payout
	var loss_avoided := false
	if GameState.item_manager != null:
		var ppos := Vector3.ZERO
		var cur := get_tree().current_scene
		if cur != null and cur.get("player") != null:
			ppos = (cur.get("player") as Node3D).global_position
		var mod := GameState.item_manager.apply_bet_modifiers(wager, raw_payout, raw_payout > wager, ppos, machine_id, actual_deduct)
		final_payout = int(mod.get("final_payout", raw_payout))
		loss_avoided = bool(mod.get("loss_avoided", false))
		var t_drops := int(mod.get("ticket_drops", 0))
		if t_drops > 0:
			GameState.add_tickets(t_drops, "bonus_draw", pname)

	if final_payout > 0:
		GameState.add_balance(final_payout, "payout", pname)
	GameState.record_player_payout(str(owner_id), pname, final_payout)
	GameState.check_daily_challenge_progress(game_type, wager, final_payout, loss_avoided)
	GameState.set_machine_round_state(machine_id, "IDLE")
	_broadcast_bank(final_payout, "payout", pname)
	var net_delta := final_payout - actual_deduct
	if GameState.network_role == "host":
		cl_round_end.rpc(machine_id, pname, net_delta, outcome, GameState.to_snapshot())
	round_ended.emit(machine_id, pname, net_delta, outcome)
	_check_bankruptcy_end()

func _auth_use_item(sender_id: int, item_id: String, ctx: Dictionary) -> Dictionary:
	if not GameState.assert_authority("use_item") or GameState.item_manager == null:
		return {"ok": false}
	var full_ctx := ctx.duplicate(true)
	full_ctx["bank"] = GameState.bank
	full_ctx["quota"] = GameState.quota
	full_ctx["in_casino"] = (GameState.phase == "casino")
	full_ctx["player_name"] = _player_name_for(sender_id)
	var res := GameState.item_manager.use_item(item_id, full_ctx)
	if bool(res.get("ok", false)):
		var bdelta := int(res.get("bank_delta", 0))
		if bdelta != 0:
			var uname := _player_name_for(sender_id)
			GameState.add_balance(bdelta, "item_" + item_id, uname)
			# Angel's Reel refunds a prior loss: credit player_stats so avoided/refunded loss is not counted
			if item_id == "angels_reel" and bdelta > 0:
				GameState.record_player_payout(str(sender_id), uname, bdelta)
			_broadcast_bank(bdelta, "item_" + item_id, uname)
		if item_id == "time_machine" and res.has("snapshot"):
			# Clear in-flight rounds so rewinding cannot double-payout an active round
			_active_rounds.clear()
			for mid in GameState.machines.keys():
				if typeof(GameState.machines[mid]) == TYPE_DICTIONARY and str(GameState.machines[mid].get("round_state", "IDLE")) != "IDLE":
					GameState.set_machine_round_state(str(mid), "IDLE")
			GameState.apply_time_machine_rewind(res["snapshot"])
		if GameState.network_role == "host":
			cl_snapshot.rpc(GameState.to_snapshot())
	item_effect_applied.emit(item_id, res)
	_check_bankruptcy_end()
	return res

func _auth_shredder_action(sender_id: int, action: String, part_id: String) -> Dictionary:
	if not GameState.assert_authority("shredder_action") or GameState.body_effects == null:
		return {"ok": false}
	var res: Dictionary = {}
	if action == "sell":
		res = GameState.body_effects.sell_part(part_id, GameState.tickets)
	elif action == "buyback":
		res = GameState.body_effects.buyback_part(part_id, GameState.tickets)
	if bool(res.get("ok", false)):
		var td := int(res.get("ticket_delta", 0))
		if td != 0:
			GameState.add_tickets(td, "shredder_" + action, _player_name_for(sender_id))
			_broadcast_bank(0, "shredder_" + action, _player_name_for(sender_id))
		send_appearance_update()
	return res

func _auth_lobby_action(sender_id: int, action: String) -> void:
	if not GameState.assert_authority("lobby_action"):
		return
	match action:
		"answer_phone":
			GameState.answer_phone()
			if GameState.network_role == "host":
				cl_snapshot.rpc(GameState.to_snapshot())
		"reroll_challenge":
			GameState.reroll_challenge()
			if GameState.network_role == "host":
				cl_snapshot.rpc(GameState.to_snapshot())
		"early_exit":
			_auth_ready(sender_id, "casino_exit")
		"next_day":
			GameState.advance_next_day()
			_switch_phase_for_all(GameState.phase)
		"restart_run":
			_pit_fallen.clear()
			_pit_resetting = false
			GameState.start_new_run(GameState.local_player_name, GameState.rules)
			_switch_phase_for_all("lobby")

func _auth_select_floor(target_floor: int) -> void:
	if not GameState.assert_authority("select_floor"):
		return
	if GameState.phase != "elevator":
		return
	var max_fl: int = GameState.get_max_unlocked_floor()
	if target_floor < 1 or target_floor > max_fl:
		return
	GameState.select_floor(target_floor)
	if GameState.network_role == "host":
		cl_snapshot.rpc(GameState.to_snapshot())

func _auth_bat_hit(sender_id: int, target_pid: int, hit_dir: Vector3) -> void:
	if not GameState.assert_authority("bat_hit"):
		return
	if target_pid == sender_id:
		return
	if GameState.network_role == "host":
		cl_player_knockdown.rpc(target_pid, hit_dir, sender_id)
	player_knocked_down.emit(target_pid, hit_dir, sender_id)

func _auth_limo_seat(sender_id: int, zone: String, seated: bool) -> void:
	if not GameState.assert_authority("limo_seat"):
		return
	if _limo_departing_lock:
		return
	if _limo_zone != zone:
		_limo_zone = zone
		_limo_seated.clear()
	if seated:
		if not _limo_seated.has(sender_id):
			var used_idx := {}
			for v in _limo_seated.values():
				used_idx[int(v)] = true
			var chosen := 0
			for i in range(6):
				if not used_idx.has(i):
					chosen = i
					break
			_limo_seated[sender_id] = chosen
	else:
		_limo_seated.erase(sender_id)
	_evaluate_limo_seats(zone)

func _evaluate_limo_seats(zone: String) -> void:
	var total := maxi(1, GameState.players.size())
	if GameState.network_role == "host":
		cl_limo_seats.rpc(zone, _limo_seated.duplicate(true), total)
	limo_seats_changed.emit(zone, _limo_seated.duplicate(true), total)

	# Strictly wait until ALL players are seated inside the limo!
	if _limo_seated.size() >= total:
		_limo_departing_lock = true
		var next_p := "casino_entrance"
		if zone == "entrance_limo":
			var met := GameState.bank >= GameState.quota and GameState.bank > 0
			next_p = "summary" if met else "burial_pit"
		if GameState.network_role == "host":
			cl_limo_departing.rpc(zone, next_p)
		limo_departing.emit(zone, next_p)
		var depart_zone := zone
		get_tree().create_timer(1.75).timeout.connect(func():
			_limo_departing_lock = false
			_limo_zone = ""
			_limo_seated.clear()
			if depart_zone == "lobby_limo":
				GameState.enter_casino_entrance("arrive")
				_switch_phase_for_all("casino_entrance")
			elif depart_zone == "entrance_limo":
				var met_now := GameState.bank >= GameState.quota and GameState.bank > 0
				if met_now:
					var reason := "timer" if GameState.entrance_mode == "return_timeout" else "early_exit"
					GameState.settle_day(reason)
					for pid in GameState.players.keys():
						GameState.players[pid]["phase"] = GameState.phase
					if GameState.network_role == "host":
						cl_phase.rpc(GameState.phase, GameState.to_snapshot())
				else:
					_pit_fallen.clear()
					_pit_resetting = false
					GameState.enter_burial_pit()
					_switch_phase_for_all("burial_pit")
		)

func _auth_pit_fallen(sender_id: int) -> void:
	if not GameState.assert_authority("pit_fallen"):
		return
	if GameState.phase != "burial_pit" or _pit_resetting:
		return
	_pit_fallen[sender_id] = true
	_evaluate_pit_fallen()

func _evaluate_pit_fallen() -> void:
	var total := maxi(1, GameState.players.size())
	var count := _pit_fallen.size()
	var all_in := count >= total
	if GameState.network_role == "host":
		cl_pit_progress.rpc(count, total, all_in)
	pit_progress_changed.emit(count, total, all_in)
	if all_in:
		_pit_resetting = true
		get_tree().create_timer(2.8).timeout.connect(func():
			_pit_fallen.clear()
			_pit_resetting = false
			GameState.start_new_run(GameState.local_player_name, GameState.rules)
			_switch_phase_for_all("lobby")
		)

func _zone_requires_all_players(zone: String) -> bool:
	return zone == "casino_exit" or zone == "elevator_to_entrance"

func _auth_ready(sender_id: int, zone: String) -> void:
	if not GameState.assert_authority("ready"):
		return
	# Strict rule: cannot leave casino early before meeting today's quota (unless bankrupt at $0)
	if zone == "elevator_to_entrance" and not GameState.is_quota_met() and GameState.bank > 0:
		return
	if zone == "casino_exit":
		if GameState.phase != "casino":
			return
		if not _active_rounds.is_empty() or _pending_settle_count > 0:
			_show_hud_toast_all("casino.finish_active_bets")
			return
	if _ready_zone != zone:
		_ready_zone = zone
		_ready_peers.clear()
		_ready_countdown = -1.0
	_ready_peers[sender_id] = true
	_evaluate_ready_peers()

func _evaluate_ready_peers() -> void:
	var total := maxi(1, GameState.players.size())
	var count := _ready_peers.size()
	if count >= total:
		_execute_group_travel()
	elif not _zone_requires_all_players(_ready_zone) and float(count) > float(total) * 0.5:
		if _ready_countdown < 0.0:
			_ready_countdown = float(Config.NET["ready_countdown_sec"])
		_broadcast_ready_state(count, total, _ready_countdown)
	else:
		_ready_countdown = -1.0
		_broadcast_ready_state(count, total, -1.0)

func _execute_group_travel() -> void:
	var z := _ready_zone
	var total := maxi(1, GameState.players.size())
	if z == "casino_exit":
		if GameState.phase != "casino":
			_ready_zone = ""
			_ready_peers.clear()
			_ready_countdown = -1.0
			_broadcast_ready_state(0, total, -1.0)
			return
		if not _active_rounds.is_empty() or _pending_settle_count > 0:
			_show_hud_toast_all("casino.finish_active_bets")
			_broadcast_ready_state(_ready_peers.size(), total, -1.0)
			return
	_ready_zone = ""
	_ready_peers.clear()
	_ready_countdown = -1.0
	if z == "lobby_limo":
		_broadcast_ready_state(0, total, -1.0)
		GameState.enter_casino_entrance("arrive")
		_switch_phase_for_all("casino_entrance")
	elif z == "entrance_to_elevator":
		_broadcast_ready_state(0, total, -1.0)
		GameState.enter_elevator_mode("up")
		_switch_phase_for_all("elevator")
	elif z == "casino_exit":
		_broadcast_ready_state(0, total, -1.0)
		if GameState.is_quota_met() or GameState.bank <= 0:
			GameState.enter_elevator_mode("down")
		else:
			# Quota not met: cannot leave early, only enter elevator to switch floors
			GameState.enter_elevator_mode("switch")
		_switch_phase_for_all("elevator")
	elif z == "elevator_exit":
		_broadcast_ready_state(total, total, 0.0)
		var resume_day := (GameState.elevator_mode == "switch")
		GameState.enter_casino(resume_day)
		_switch_phase_for_all("casino")
	elif z == "elevator_to_entrance":
		if not GameState.is_quota_met() and GameState.bank > 0:
			_broadcast_ready_state(0, total, -1.0)
			return
		_broadcast_ready_state(total, total, 0.0)
		GameState.enter_casino_entrance("return_early")
		_switch_phase_for_all("casino_entrance")

func _switch_phase_for_all(new_phase: String) -> void:
	_ready_zone = ""
	_ready_peers.clear()
	_ready_countdown = -1.0
	_limo_zone = ""
	_limo_seated.clear()
	_limo_departing_lock = false
	_bankrupt_ending = false
	if new_phase != "casino":
		_active_rounds.clear()
		_pending_settle_count = 0
	for pid in GameState.players.keys():
		GameState.players[pid]["phase"] = new_phase
	if GameState.network_role == "host":
		cl_phase.rpc(new_phase, GameState.to_snapshot())
	_load_phase_scene(new_phase)

func _load_phase_scene(p: String) -> void:
	var map := {
		"lobby": "res://scenes/lobby.tscn",
		"casino_entrance": "res://scenes/casino_entrance.tscn",
		"elevator": "res://scenes/elevator.tscn",
		"casino": "res://scenes/casino_floor.tscn",
		"burial_pit": "res://scenes/burial_pit.tscn",
		"day13": "res://scenes/day13_penthouse.tscn",
	}
	if map.has(p):
		GameState.ui_modal_open = false
		if is_inside_tree():
			get_tree().change_scene_to_file(map[p])

func _emit_reject(sender_id: int, machine_id: String, reason_key: String) -> void:
	if sender_id == GameState.local_peer_id:
		bet_rejected.emit(machine_id, reason_key)
	elif GameState.network_role == "host":
		cl_bet_rejected.rpc_id(sender_id, machine_id, reason_key)

func _broadcast_bank(delta: int, reason: String, by_player: String) -> void:
	if GameState.network_role == "host":
		cl_bank.rpc(GameState.bank, GameState.tickets, delta, reason, by_player, GameState.player_stats)

func _broadcast_round_start(machine_id: String, outcome: Dictionary) -> void:
	if GameState.network_role == "host":
		cl_round_start.rpc(machine_id, outcome)
	round_started.emit(machine_id, outcome)

func _broadcast_round_step(machine_id: String, step: Dictionary) -> void:
	if GameState.network_role == "host":
		cl_round_step.rpc(machine_id, step)
	round_stepped.emit(machine_id, step)

func _broadcast_ready_state(count: int, total: int, cd: float) -> void:
	if GameState.network_role == "host":
		cl_ready_state.rpc(count, total, cd)
	ready_state_changed.emit(count, total, cd)

# ==============================================================================
# RPC DEFINITIONS
# ==============================================================================
@rpc("any_peer", "reliable")
func req_hello(player_name: String, color_hex: String, hat: String) -> void:
	if not GameState.is_authority():
		return
	var sid := multiplayer.get_remote_sender_id()
	_last_seen_guest[sid] = Time.get_ticks_msec() / 1000.0
	var unique_color := _assign_unique_color(color_hex, sid)
	var pinfo := {"id": sid, "name": player_name, "color": unique_color, "hat": hat, "phase": GameState.phase, "is_host": false}
	GameState.players[sid] = pinfo
	# Rejoin grace: restore stats if same name reconnected within 2 minutes
	if _disconnected_grace.has(player_name):
		var rec: Dictionary = _disconnected_grace[player_name]
		if (Time.get_ticks_msec() / 1000.0) - float(rec["time"]) <= float(Config.NET["rejoin_grace_sec"]):
			var st: Dictionary = rec["stats"].duplicate(true)
			st["id"] = str(sid)
			GameState.player_stats[str(sid)] = st
		_disconnected_grace.erase(player_name)
	else:
		GameState._ensure_player_stats(str(sid), player_name)
	cl_welcome.rpc_id(sid, sid, GameState.players, GameState.to_snapshot())
	cl_player_joined.rpc(sid, pinfo)
	players_changed.emit()

@rpc("any_peer", "reliable")
func req_appearance(color_hex: String, hat: String) -> void:
	if not GameState.is_authority(): return
	var sid := multiplayer.get_remote_sender_id()
	if GameState.players.has(sid):
		GameState.players[sid]["color"] = color_hex
		GameState.players[sid]["hat"] = hat
		cl_player_joined.rpc(sid, GameState.players[sid])
		players_changed.emit()

@rpc("any_peer", "reliable")
func req_set_bet(machine_id: String, amount: int) -> void:
	_auth_set_bet(multiplayer.get_remote_sender_id(), machine_id, amount)

@rpc("any_peer", "reliable")
func req_set_choice(machine_id: String, choice: Variant) -> void:
	_auth_set_choice(multiplayer.get_remote_sender_id(), machine_id, choice)

@rpc("any_peer", "reliable")
func req_press_bet(machine_id: String) -> void:
	_auth_press_bet(multiplayer.get_remote_sender_id(), machine_id)

@rpc("any_peer", "reliable")
func req_appearance_full(app: Dictionary) -> void:
	if not GameState.is_authority(): return
	var sid := multiplayer.get_remote_sender_id()
	if GameState.players.has(sid):
		for k in ["color", "hat", "outfit", "accessory", "neck_accessory", "body_parts"]:
			if app.has(k):
				GameState.players[sid][k] = app[k]
		cl_player_joined.rpc(sid, GameState.players[sid])
		players_changed.emit()

@rpc("any_peer", "reliable")
func req_use_item(item_id: String, ctx: Dictionary) -> void:
	_auth_use_item(multiplayer.get_remote_sender_id(), item_id, ctx)

@rpc("any_peer", "reliable")
func req_shredder(action: String, part_id: String) -> void:
	_auth_shredder_action(multiplayer.get_remote_sender_id(), action, part_id)

@rpc("any_peer", "reliable")
func req_round_action(machine_id: String, action: Variant) -> void:
	_auth_round_action(multiplayer.get_remote_sender_id(), machine_id, action)

@rpc("any_peer", "reliable")
func req_lobby(action: String) -> void:
	_auth_lobby_action(multiplayer.get_remote_sender_id(), action)

@rpc("any_peer", "reliable")
func req_ready(zone: String) -> void:
	_auth_ready(multiplayer.get_remote_sender_id(), zone)

@rpc("any_peer", "reliable")
func req_limo_seat(zone: String, seated: bool) -> void:
	_auth_limo_seat(multiplayer.get_remote_sender_id(), zone, seated)

@rpc("any_peer", "reliable")
func req_select_floor(target_floor: int) -> void:
	_auth_select_floor(target_floor)

@rpc("any_peer", "reliable")
func req_bat_hit(target_pid: int, hit_dir: Vector3) -> void:
	_auth_bat_hit(multiplayer.get_remote_sender_id(), target_pid, hit_dir)

@rpc("any_peer", "reliable")
func req_pit_fallen() -> void:
	_auth_pit_fallen(multiplayer.get_remote_sender_id())

@rpc("any_peer", "reliable")
func req_resync() -> void:
	if not GameState.is_authority(): return
	cl_snapshot.rpc_id(multiplayer.get_remote_sender_id(), GameState.to_snapshot())

@rpc("any_peer", "unreliable")
func req_ping(sent_ms: int) -> void:
	if not GameState.is_authority(): return
	var sid := multiplayer.get_remote_sender_id()
	_last_seen_guest[sid] = Time.get_ticks_msec() / 1000.0
	cl_pong.rpc_id(sid, sent_ms)

@rpc("authority", "unreliable")
func cl_pong(sent_ms: int) -> void:
	ping_ms = maxi(0, Time.get_ticks_msec() - sent_ms)

@rpc("authority", "reliable")
func cl_welcome(your_id: int, all_players: Dictionary, snap: Dictionary) -> void:
	GameState.local_peer_id = your_id
	GameState.players = all_players.duplicate(true)
	if GameState.players.has(your_id):
		var assigned_col := str(GameState.players[your_id].get("color", ""))
		if not assigned_col.is_empty():
			GameState.local_color_hex = assigned_col
			GameState.appearance_changed.emit()
	last_snapshot_age_sec = 0.0
	GameState.apply_snapshot(snap)
	status_changed.emit(tr("coop.status_joined"))
	players_changed.emit()
	_load_phase_scene(GameState.phase)

@rpc("authority", "reliable")
func cl_player_joined(pid: int, pinfo: Dictionary) -> void:
	GameState.players[pid] = pinfo
	players_changed.emit()

@rpc("authority", "reliable")
func cl_player_left(pid: int) -> void:
	GameState.players.erase(pid)
	players_changed.emit()

@rpc("authority", "reliable")
func cl_phase(new_phase: String, snap: Dictionary) -> void:
	last_snapshot_age_sec = 0.0
	GameState.apply_snapshot(snap)
	if new_phase in ["lobby", "casino_entrance", "elevator", "casino", "burial_pit", "day13"]:
		_load_phase_scene(new_phase)

@rpc("authority", "reliable")
func cl_bank(new_bank: int, new_tickets: int, delta: int, reason: String, by_player: String, pstats: Dictionary) -> void:
	GameState.bank = new_bank
	GameState.tickets = new_tickets
	GameState.player_stats = pstats.duplicate(true)
	GameState.bank_changed.emit(new_bank, new_tickets, delta, reason, by_player)
	GameState.state_changed.emit()

@rpc("authority", "reliable")
func cl_machine_state(machine_id: String, mstate: Dictionary) -> void:
	GameState.machines[machine_id] = mstate.duplicate(true)
	GameState.machine_state_changed.emit(machine_id, mstate)
	GameState.state_changed.emit()

@rpc("authority", "reliable")
func cl_round_start(machine_id: String, outcome: Dictionary) -> void:
	round_started.emit(machine_id, outcome)

@rpc("authority", "reliable")
func cl_round_step(machine_id: String, step_data: Dictionary) -> void:
	round_stepped.emit(machine_id, step_data)

@rpc("authority", "reliable")
func cl_round_end(machine_id: String, pname: String, net_delta: int, outcome: Dictionary, snap: Dictionary) -> void:
	last_snapshot_age_sec = 0.0
	GameState.apply_snapshot(snap)
	round_ended.emit(machine_id, pname, net_delta, outcome)

@rpc("authority", "reliable")
func cl_bet_rejected(machine_id: String, reason_key: String) -> void:
	bet_rejected.emit(machine_id, reason_key)

@rpc("authority", "reliable")
func cl_ready_state(count: int, total: int, cd: float) -> void:
	ready_state_changed.emit(count, total, cd)

@rpc("authority", "unreliable_ordered")
func cl_timer(rem: float) -> void:
	GameState.timer_remaining = rem

@rpc("authority", "reliable")
func cl_snapshot(snap: Dictionary) -> void:
	last_snapshot_age_sec = 0.0
	var need_scene := GameState.apply_snapshot(snap)
	if need_scene and GameState.phase in ["lobby", "casino_entrance", "elevator", "casino", "burial_pit", "day13"]:
		_load_phase_scene(GameState.phase)

@rpc("authority", "reliable")
func cl_player_knockdown(target_pid: int, hit_dir: Vector3, by_pid: int) -> void:
	player_knocked_down.emit(target_pid, hit_dir, by_pid)

@rpc("authority", "reliable")
func cl_limo_seats(zone: String, seated_peers: Dictionary, total: int) -> void:
	limo_seats_changed.emit(zone, seated_peers, total)

@rpc("authority", "reliable")
func cl_limo_departing(zone: String, next_phase: String) -> void:
	limo_departing.emit(zone, next_phase)

@rpc("authority", "reliable")
func cl_pit_progress(fallen_count: int, total: int, all_fallen: bool) -> void:
	pit_progress_changed.emit(fallen_count, total, all_fallen)

@rpc("authority", "reliable")
func cl_toast(msg_key: String) -> void:
	_show_local_toast(msg_key)

@rpc("authority", "unreliable")
func cl_checksum(host_cs: Dictionary) -> void:
	var local_cs := GameState.compute_checksum()
	if str(local_cs["hash"]) != str(host_cs.get("hash", "")):
		desync_count += 1
		var diffs: Array[String] = []
		var hf: Dictionary = host_cs.get("fields", {})
		var lf: Dictionary = local_cs["fields"]
		for k in lf.keys():
			if str(lf[k]) != str(hf.get(k, "")):
				diffs.append("%s(local=%s,host=%s)" % [k, str(lf[k]), str(hf.get(k, ""))])
		var only_timer_jitter: bool = diffs.size() == 1 and diffs[0].begins_with("timer(") and absi(int(lf.get("timer", 0)) - int(hf.get("timer", 0))) <= 2
		if not only_timer_jitter:
			push_warning("[Desync] Checksum mismatch: " + ", ".join(diffs))
		req_resync.rpc_id(1)

@rpc("any_peer", "unreliable_ordered")
func rpc_pose(pid: int, pos: Vector3, rot_y: float, p_phase: String) -> void:
	if pid == GameState.local_peer_id:
		return
	remote_pose_received.emit(pid, pos, rot_y, p_phase)

func sync_loaded_save_to_peers() -> void:
	if not GameState.is_authority():
		return
	_active_rounds.clear()
	_limo_seated.clear()
	_pit_fallen.clear()
	_switch_phase_for_all(GameState.phase)
