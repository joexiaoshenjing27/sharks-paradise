import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import m_hands
import m_puppet
import m_cosmetics
import m_keypad
import m_roulette
import m_limo
import m_machines_f1
import m_machines_f2
import m_machines_f3
import m_items
import m_lobby_props
import m_day13


def parse_out_dir():
    argv = sys.argv
    if "--" in argv:
        rest = argv[argv.index("--") + 1:]
        for i, tok in enumerate(rest):
            if tok == "--out" and i + 1 < len(rest):
                return os.path.abspath(rest[i + 1])
    return os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", "game", "assets", "models"))


def main():
    out_dir = parse_out_dir()
    os.makedirs(out_dir, exist_ok=True)
    print(f"=== Building Blender GLB assets into: {out_dir} ===")
    m_hands.build(out_dir)
    m_puppet.build(out_dir)
    m_cosmetics.build(out_dir)
    m_keypad.build(out_dir)
    m_roulette.build(out_dir)
    m_limo.build(out_dir)
    m_machines_f1.build(out_dir)
    m_machines_f2.build(out_dir)
    m_machines_f3.build(out_dir)
    m_items.build(out_dir)
    m_lobby_props.build(out_dir)
    m_day13.build(out_dir)
    print("=== All GLB assets built successfully ===")


if __name__ == "__main__":
    main()
