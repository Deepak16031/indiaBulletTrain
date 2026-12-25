# tl-seat: a seat in the 3D game for an AI player

It opens the party train in a muted, phone-sized Chrome, gets aboard, and lets an agent play step by step over HTTP. Page time stands still between steps, so a slow thinker gets the same 100 s round as a person.

    node tools/serve.mjs 5086 &
    node tools/tl-seat.mjs --url http://localhost:5086 --port 8960 --name Riya --log <new folder>
    curl -s http://127.0.0.1:8960/brief      # give this text to the player

- `GET /look`: picture, texts, buttons, clock
- `POST /act`: one of `tap` (a button's text or how it begins), `hold` + `ms` (the same, pressed and kept pressed, then 0.5 s), `tapAt`, `stick` + `ms`, `drag` (+ `at`), `wait`; always `feel`, `fun`, `mood`; `say` if wanted
- `POST /survey` or `POST /quit`: ends it, the process exits

The log is `<folder>/log.jsonl`, the pictures `<folder>/shots/NNN.png`. `pageTime` and `realTime` are ms.

## Limits

- One finger: no walking while looking around, no pressing a button while walking.
- No sound, voice or vibration. Between two looks the player sees nothing: a short label (1.5 s) can come and go inside a long wait.
- A button without words is called `(icon)`: use `tapAt`. Signs painted in the 3D scene are only in the picture.
- Steps run at real speed. `--speed 10` is for tests; things that load may then come late.
- Solo only: with a shared server the others' time would not stop.
- `--name` is for the brief and the log; the game does not show it.
