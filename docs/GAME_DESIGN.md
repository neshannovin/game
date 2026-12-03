# TIDEBREAK — Game Design Document

> *Hold the islands. Command the sea.*

## 1. High concept

TIDEBREAK is a real-time naval defense and conquest game for Android, played in landscape on one screen of open ocean. You command an archipelago from your HQ island. Enemy fleets come in from every horizon. You fight with **one-tap precision strikes**, **autonomous drone swarms**, **high-speed interceptors** and a signature move you charge up: the **Tidebreak**, a shockwave that turns the ocean itself against the enemy.

The ocean is the main character. It is not a flat background. It is a living WebGL surface that **reacts to the battle**: explosions light the water, shockwaves ripple across the surface, foam churns around every island, and storms change how the sea looks and how the fight plays.

## 2. Design pillars

1. **The sea reacts to you.** Every detonation lights the water and sends real ripples across it. The player should *feel* each hit.
2. **One finger, deep decisions.** You tap to strike. The depth comes from timing, power budgeting, target priority and greed: do you grab that drifting salvage or save your power?
3. **Conquest, not only defense.** Enemy fortress islands can be captured. When you take one, its guns start fighting for you.
4. **Everything is procedural.** There are no image or sound files. Graphics and audio are generated in code, so the download stays tiny, it runs offline, and every explosion is slightly different.

## 3. Original mechanics (what makes it ours)

| Mechanic | How it works | Why it matters |
|---|---|---|
| **Salvage Drift** | Destroyed ships leave glowing salvage crates that drift with the ocean current and **sink after ~15 s**. If you tap them you get a +25% "hand-pick" bonus. Interceptors and island magnets pick them up automatically. | It's a risk/reward loop that runs in real time. Your economy is earned *during* combat, not handed out afterwards. |
| **Tidebreak Surge** | Kills charge the Tidebreak meter. When you release it, a tsunami ring spreads out from your HQ. It damages, stuns and **pushes back** every ship, and it wipes incoming missiles out of the sky. | It's the signature power fantasy, and it gives you a comeback mechanic. |
| **Island Capture** | Enemy fortress islands shell your positions. Your missiles and turrets can break their bastion, and when it falls the island flips to your side with a working turret. You must capture every fortress to win the sector. | Players advance and take territory *inside* a battle, not only on the map. |
| **Stealth & Sonar** | Wraith submarines can't be seen or targeted by turrets and drones. An **Abyss Sonar** pulse reveals them for 9 s. Missiles still hit them blind, and a sub shows itself briefly when it fires a torpedo. | It's a fight over information, a different kind of decision from raw firepower. |
| **Weather Warfare** | Storms raise the swell, cut turret range by up to 18%, slow drones, push salvage drift faster, and bring lightning. Night darkens the sea so every muzzle flash and tracer stands out. | Each sector feels and plays differently. |
| **Point Defense** | Coastal turrets automatically put **intercepting** fire on enemy missiles and attack drones before they shoot at ships. | Your defenses look intelligent, and you get satisfying mid-air kills. |

## 4. Core loop

```
Briefing → Deploy → Waves (strike, defend, harvest salvage, capture fortresses)
        → Results (score, stars, salvage) → Armory upgrades → Next sector
```

## 5. Arsenal

| Weapon | Type | Power | Cooldown | Unlock | Role |
|---|---|---|---|---|---|
| Trident Cruise Missile | Tap target | 22 | 1.6 s | Sector 1 | An arcing missile with a heavy blast. It launches from the island you hold that is closest to the target. |
| Hornet Drone Swarm | Instant | 35 | 9 s | Sector 1 | 5+ kamikaze drones spread themselves across targets and go for fast raiders first. |
| Marlin Interceptors | Instant | 45 | 15 s | Sector 2 | Gunboats that circle-strafe enemies and collect salvage. |
| Abyss Sonar | Instant | 18 | 11 s | Sector 3 | Reveals submarines for 9 s. |
| Monsoon Cluster Barrage | Tap target | 65 | 16 s | Sector 4 | Seven missiles fired from *every* island you hold at once. Covers a wide area. |
| Leviathan EMP | Tap target | 55 | 20 s | Sector 6 | Stuns ships for 4 s and destroys drones and missiles in the air. |
| Tidebreak Surge | Ultimate | meter | — | Sector 1 | A tsunami ring across the whole map. |
| Coastal Railguns | Passive | — | — | always | Every island you hold fires on its own and gives point defense first. |

**Power** regenerates at 7.5/s (Tidal Generators upgrade adds more) and caps at 100. That forces a real budget between weapons.

## 6. Enemy roster

| Unit | Behaviour | Counter |
|---|---|---|
| Raider Fireboat | Fast suicide boat that rams an island. | Drones (they hunt raiders first), turrets |
| Viper Gunboat | Stands off and lobs shells. | Missiles |
| Stinger Corvette | Fires homing missiles in pairs, from long range. | Point defense, missiles |
| Wraith Submarine | Invisible. Fires torpedoes. | Sonar, then focus fire |
| Hive Hovercarrier | Launches waves of 3 attack drones. | Prioritise it; EMP |
| Bastion Frigate | Heavy armour, cannons and missiles. | EMP, then cluster barrage |
| LEVIATHAN Dreadnought | Final boss: 4 gun batteries, missiles, drone hangar. | Everything, plus Tidebreak |
| Fortress Island | Static artillery. Can be captured. | Missiles, turrets in range |

## 7. Campaign (8 sectors)

| # | Sector | Conditions | New threat / feature |
|---|---|---|---|
| 1 | Coral Gate | Morning | Tutorial: missiles, drones, salvage |
| 2 | Saltglass Shoals | Day | First fortress to capture · Corvettes · Marlins |
| 3 | Kraken's Rest | Dusk | Submarines · Sonar |
| 4 | Ember Reef | Night | Hovercarriers & drones · Cluster barrage |
| 5 | Monsoon Straits | Storm | Lightning, heavy seas, less turret range |
| 6 | Iron Atoll | Dusk | Frigates · two fortresses · EMP |
| 7 | The Maelstrom | Night + storm | Everything at once, five islands to hold |
| 8 | Leviathan Deep | Dusk, rough seas | Boss: the Dreadnought |

Enemy HP goes up by +12% per sector. Each sector you've already won adds **+10% salvage income**, so conquered territory pays you back.

## 8. Scoring

- **Kill points** × **Chain multiplier**. Kills less than 2.6 s apart build a chain. The multiplier goes up by +0.5 every 3 chained kills, up to ×5.
- **Multi-Strike bonus**: one blast that kills 3 or more ships gives +250 per kill (5 or more = "OBLITERATION").
- **Intercepts**: +25 for each missile or drone shot down.
- **Capture**: +1500 for each fortress taken.
- **Salvage**: +10 points for each unit collected.
- **HQ Integrity bonus** on victory: up to +2000.
- **Stars**: ★ win · ★★ HQ ≥ 50% · ★★★ HQ ≥ 80% *and* every outpost still standing.

## 9. Progression and economy

Salvage is the only currency, which keeps things clear. You spend it in the **Armory** on 8 upgrade tracks (3–5 levels each). Cost = `base × (level+1)^1.45`.

| Upgrade | Effect per level |
|---|---|
| Railgun Capacitors | +20% turret damage |
| Autoloader | +12% turret fire rate |
| Thermobaric Warheads | +20% missile damage, +8% blast radius |
| Hornet Hive | +1 drone per swarm |
| Tidal Generators | +15% power regen |
| Composite Bastions | −8% damage to your islands |
| Marlin Squadron | +1 interceptor per launch |
| Salvage Magnets | +35% pickup radius, +10% salvage value |

A defeat still pays 50% of the salvage you collected, so a lost run is never wasted time.

**Balance check (automated):** `tools/smoke-test.js` runs a bot through every sector. Without upgrades the bot clears sectors 1–5 and 7, and loses at 6 and 8. With mid-level upgrades it wins 6 and 7 comfortably and barely wins 8 (HQ ends at 7–20%). That's the curve we want: upgrades matter, and the finale is tense.

## 10. Visual direction: "Tactical Luxe"

- **Camera:** a high orbital top-down view with a slight pseudo-3D effect. Missiles, shells and drones have real altitude and cast shadows on the water.
- **Palette:** deep cobalt water, turquoise shallows and warm sand. Player = white hulls with cyan light lines. Enemy = gunmetal with red running lights.
- **Ocean shader:** a domain-warped multi-directional swell, a two-lobe sun specular (broad sheen plus pin-point glitter), sky fresnel, caustics in the shallows, animated shore foam, light shining through wave crests, streaky storm foam, explosion light on the water, physical shockwave ripples, ACES tone mapping.
- **Effects stack per explosion:** white-hot flash → expanding fireball → fire cloud → sparks with motion blur → burning debris that arcs up and splashes into the sea → a water column → a shockwave ring → a smoke plume drifting with the wind → reflected light on the ocean → screen shake → a synthesized boom with sub-bass → haptic pulse on big hits.
- **Ships** have V-shaped Kelvin wakes, bob in the swell, flash when hit, smoke and burn when damaged, and **sink** as dark wrecks with bubbles and oil.

## 11. Audio

Everything is synthesized with WebAudio: noise-based explosions with a sub-bass drop, turret clicks, missile launch whooshes, a sonar ping with echoes, an EMP zap, thunder, and an ocean ambience that rises with the storm. A master compressor keeps big battles loud but clean.

## 12. Roadmap

- **v1.1:** Endless "Siege" mode with leaderboard · daily challenge seeds · 3 more sectors.
- **v1.2:** Hero ships (player flagship you can steer) · island building slots (build a radar, a SAM site or a drydock on captured islands).
- **v1.3:** Online leaderboards through Google Play Games · cloud saves.
- **v2.0:** Native port to Godot 4 or Unity for console-level lighting, if the market proves out.
