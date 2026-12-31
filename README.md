# HOLDFAST

**Hold fast to what remains.**

A community survival game for iPhone, built in the spirit of *State of Decay 2*. Landscape, touch-first, and fully offline. Six survivors, one run-down motel, a foggy valley full of the infected, and permanent death.

The app is a small native SwiftUI shell around a bundled HTML/CSS/JS game. It runs in a full-screen WebKit view. All art, fonts, sounds and rules are local. There are no packages, no accounts and no network calls.

![HOLDFAST title screen](docs/screenshots/01-title.jpg)

| Home base | Field map |
| --- | --- |
| ![Home base](docs/screenshots/02-home-base.jpg) | ![Field map](docs/screenshots/03-field-map.jpg) |
| Scavenging | The road |
| ![Scavenging](docs/screenshots/04-scavenging.jpg) | ![The road](docs/screenshots/05-the-road.jpg) |
| Permanent death | |
| ![Permanent death](docs/screenshots/06-permanent-death.jpg) | |

## What is in v0.1

- **Community:** six survivors with roles, traits, health, XP levels and facility posts. One survivor leads each supply run.
- **Home base:** Holden Motel (4 facilities, 6 beds). Build a Workshop, Garden, Infirmary and Watchtower. Assign workers and upgrade facilities over one night.
- **Scavenging:** four sites (Rusty Spur Diner, Gas & Go, Millbrook Pharmacy, Miller Hardware). Search crates, manage noise, crouch, strike, shove, use the pry bar or a rare rifle, throw a molotov, and drive home with the loot.
- **Stealth and infected:** walking makes noise. Noise pulls walkers and runners toward you. Three infected types, with more drawn to loud trips.
- **The road:** a pseudo-3D drive to and from each site. Steer around stalled cars, roadblocks and herds. Every hit costs truck condition. Fuel burns on every trip.
- **Permanent death:** if health reaches zero, the survivor is gone. Their kit and loot stay in a lost pack at that site, marked on the field map and minimap. Any living survivor can recover it. The community loses that survivor's facility bonus until someone else takes the post.
- **Base relocation:** move from the motel to Valley Farm (6 facilities, 8 beds) for 8 parts and 4 fuel. Facility levels move with you. The motel is left behind.
- **Day loop:** assign workers, start upgrades, then end the day to finish builds, produce supplies, feed the community, heal the hurt and trigger night events.
- **Saving:** every run starts from a safe snapshot. Abandoning a run, closing the app or reloading restores the base before departure. Death saves immediately.

## Build and run on your iPhone

You need a Mac with Xcode, an iPhone on iOS 17 or later, and your Apple ID signed in to Xcode.

1. Open `HOLDFAST.xcodeproj` in Xcode.
2. Select the **HOLDFAST** project, then the **HOLDFAST** target, then **Signing & Capabilities**.
3. Tick **Automatically manage signing** and choose your **Team**.
4. If Xcode says the bundle ID `com.holdfast.game` is not available, change **Bundle Identifier** to something unique, for example `com.yourname.holdfast`.
5. Connect your iPhone by cable and trust the Mac on the phone. Choose your iPhone as the run destination.
6. Press **Run** (⌘R). The game opens in landscape.

First install only: if the iPhone blocks the app, open **Settings → General → VPN & Device Management** and trust your developer certificate. Keep the phone unlocked during install. A free Apple ID build expires after 7 days; select Run again to reinstall. A paid Apple Developer account is needed for TestFlight or the App Store.

The project has no Swift packages, no CocoaPods and no external dependencies.

## Controls

The game is made for touch.

| Screen | Touch | Keyboard (simulator / browser) |
| --- | --- | --- |
| On foot | Left stick to move. **Use** searches, recovers a pack, or leaves from the truck. **Strike**, **Shove**, **Crouch**. Quick slots: bandage, food, molotov, weapon. | WASD / arrows, `E` or `F` use, `Space` or `J` strike, `K` shove, `C` crouch, `1`–`4` quick slots. |
| On the road | Hold **Left** / **Right** to steer, hold **Gas**, **Brake**, tap **Horn**, toggle **Lights**. | `A`/`D` or arrows steer, `W` gas, `S` brake, `H` horn, `L` lights. |
| Menus | Tap a site marker or site tab to choose a destination. Tap a survivor to change who leads the run. | `Esc` opens pause or closes a modal. |

## How to play

1. **Start a new community.** You begin on Day 1 at Holden Motel with eight food, three meds, twelve ammo, eight parts and five fuel.
2. **Check the base.** Tap a facility to inspect it, assign a worker, or start an upgrade. Upgrades cost supplies and finish when you end the day. Staffed facilities produce more.
3. **Open the map.** Pick one of the four sites. Choose who goes and optionally add an extra bandage (1 med) or take the rifle (6 ammo, loud).
4. **Drive out.** Steer around hazards. Each hit lowers truck condition. Running out of fuel or wrecking the truck fails the run and loses the cargo.
5. **Scavenge.** Crates show what they hold. Searching makes noise. Crouch to move quietly. Strike with the pry bar, or throw a molotov at a group. A full pack leaves loot behind.
6. **Drive home.** Reach the truck and press **Use**. If you make it back, loot goes into the stockpile and the run is saved.
7. **End the day.** Builds finish, gardens grow, workshops press ammo, the community eats, the hurt heal, and the watchtower reports on the night.
8. **If someone dies,** they stay dead. Choose who leads next, then recover the lost pack from that site when you are ready.

Tip: the **Field Log** keeps the last 80 events, and **Survivors** lets you change the active survivor between runs.

## Project layout

```
HOLDFAST.xcodeproj/          Xcode project, shared scheme "HOLDFAST"
HOLDFAST/
  HOLDFASTApp.swift          SwiftUI app, landscape lock, WKWebView host, native save bridge
  Assets.xcassets/           App icon and amber accent colour
  Web/                       Bundled offline game (folder reference)
    index.html               Screens and SVG icon sprite
    css/game.css             Visual system, phone-landscape layout, safe areas
    js/data.js               Survivors, roles, facilities, bases, sites, loot tables
    js/state.js              Save data, day cycle, economy, death, relocation, run results
    js/audio.js              Synthesised WebAudio sound effects and ambience
    js/map.js                Canvas valley map, routes, pins, lost-pack highlight
    js/driving.js            Pseudo-3D road, hazards, truck physics, trip flow
    js/scavenge.js           Top-down site, noise, infected AI, combat, loot, minimap
    js/ui.js                 Screens, panels, modals, memorial, click routing
    js/main.js               Screen flow and main controller
    art/                     Background art (JPEG)
    fonts/                   Barlow and IBM Plex Mono (SIL Open Font License)
docs/screenshots/            Screenshots from the browser build
```

### Saving

The game saves at safe points only: after base actions, before a run departs, after a run returns or fails, at permanent death, and when you exit to the title. The page posts the raw JSON save to the native shell with `window.webkit.messageHandlers.holdfast.postMessage({ type: "save", data })`. The Swift host stores it in `UserDefaults` and injects it back as `window.__HOLDFAST_SAVE__` before the page scripts run. In a plain browser, `localStorage` is the fallback. `clear` removes both copies.

### Run the web build in a desktop browser

```bash
cd HOLDFAST/Web
python3 -m http.server 3000
# open http://localhost:3000
```

The layout is designed for a landscape phone. Use a viewport around 852×393 to match an iPhone, or any wide desktop window.

## What was checked, and what was not

- The browser build was exercised in a desktop Chromium browser at 852×393 and 1600×900: new community, base assignment, upgrade and end-day, map prep, driving, arrival, scavenging, noise, melee, bag recovery, leaving, the return drive, run report, permanent death and successor choice, relocation to Valley Farm, pause, help, survivors, field log, save and continue, and starting over.
- The Swift host was checked for project structure (`project.pbxproj` parse with no missing references, scheme XML, asset JSON, icon dimensions) and reviewed by hand. It was **not compiled or run on an iPhone here**, because this workspace is Linux and has no Xcode. Xcode may still ask for a signing team or a unique bundle ID on first open.
- Audio is synthesised in WebAudio and was not listened to in a speaker test.
- The other three sites use the same scavenging code as the Diner, but only the Diner run was played end-to-end here.

## Known limits in v0.1

- One valley, four scavenging sites and two bases.
- No vehicles other than the Mule pickup, and no car upgrades.
- No App Store packaging, Game Center, iCloud sync or localisation.
- Portrait is not supported. The game asks iOS for landscape only.
- Save data is local to this device and this app install. Deleting the app deletes the community.

## Credits

Design, code and generated background art were made for this project. Barlow and IBM Plex Mono are used under the SIL Open Font License. HOLDFAST is an original prototype inspired by the community-survival genre; it is not affiliated with or endorsed by Undead Labs or Microsoft.
