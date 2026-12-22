
# Timed FC vs Zorox FC

A mobile-friendly 2D tactical football game built with HTML, CSS and JavaScript.

## Teams

### Timed FC — 4-2-2-2
- GK: Martínez
- Defence: Hakimi, Saliba, Ramos, Mendes
- Midfield: Modrić, Bellingham
- Attacking midfield: Raphinha, Ronaldinho
- Strikers: Mbappé, CR7

### Zorox FC — 4-3-3
- GK: Neuer
- Defence: Dani Alves, Ramos, Van Dijk, Marcelo
- Midfield: Modrić, Kroos, De Bruyne
- Attack: Messi, R9, Cristiano Ronaldo

## Controls

| Action | Mobile | Keyboard |
|---|---|---|
| Move | Joystick | WASD / Arrow keys |
| Pass | PASS | J |
| Shoot | SHOOT | K |
| Sprint | Hold SPRINT | Shift |
| Switch player | SWITCH | Space |
| Pause | PAUSE | — |

## Run locally

Open `index.html` in a modern browser.

For local development, you can also use a simple local server:

```bash
python -m http.server 8000
```

Then open:

`http://localhost:8000`

## GitHub Pages

1. Upload all four files to the repository root.
2. Open repository Settings.
3. Open Pages.
4. Select Deploy from a branch.
5. Select `main` and `/root`.
6. Save and open the published website.

## Current gameplay

- Tactical formation positioning
- Separate goalkeeper positioning
- Player switching
- Passing and shooting
- Opponent AI
- Ball rolling and bounce animation
- Mobile joystick controls
- Landscape orientation request
- Match timer and scoreboard

This is a prototype game engine. It does not yet include online multiplayer, real player likenesses, full football rules, fouls, offside, or a complete eFootball-style animation system.
