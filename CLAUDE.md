# POS project

Follow `plan.md`. Before coding, read these parts of it: "How to work through this plan", "Rules that must never break", "Development machine" and the current phase. Then read that phase's rows in `features.md`.

**Current phase: 1.** Update this line only after the phase is approved.

## Limits on this machine

This is a personal laptop (Lenovo Legion 5, RTX 5050, Windows 11). Phases 0 to 7 run directly on Windows. Don't use or install WSL tools, Docker, Rust or the Android SDK unless the current phase calls for them.

- Work only inside this project folder. Never change files anywhere else on the laptop.
- Ask before running anything as administrator or with `sudo`, installing anything globally or downloading more than 1 GB.
- Never touch drivers, BIOS, firmware, power or fan settings, disk partitions, the Windows registry or WSL settings.
- Run one heavy job at a time, with at most 4 workers. No GPU work is needed.
- Stop every server, watcher and container you started before ending a task.
- Never delete files you didn't create without asking.
