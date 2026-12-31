# VIZUALIZE

Visuals that play along with the music you're listening to.

VIZUALIZE is a Windows and Mac app that watches what's playing on your computer (Spotify and other music apps) and shows matching visuals full screen, in time with the song, with the song info and lyrics laid over the top.

## Download

| Your computer | Download |
| --- | --- |
| **Windows** | [**VIZUALIZE for Windows**](https://github.com/dyyle02/VIZUALIZE/releases/latest/download/VIZUALIZE-windows.zip) |
| **Mac**, M1 or newer | [**VIZUALIZE for Mac (Apple silicon)**](https://github.com/dyyle02/VIZUALIZE/releases/latest/download/VIZUALIZE-mac-apple-silicon.zip) |
| **Mac**, Intel | [**VIZUALIZE for Mac (Intel)**](https://github.com/dyyle02/VIZUALIZE/releases/latest/download/VIZUALIZE-mac-intel.zip) |

Not sure which Mac you have? Open the Apple menu → **About This Mac**. "Chip: Apple M…" is Apple silicon; "Processor: Intel" is Intel.

These always download the newest version. See [How to open it](#how-to-open-it) for the first time you run it.

## What it shows

For each song it looks for, in this order:

1. The official music video
2. Official visualizers
3. Official lyric videos
4. Official live sets (SNL, Tiny Desk, COLORS and similar)
5. Longer films the artist made
6. The album cover

Videos are muted and kept in sync with the song. Press **Change visual** to step through them.

## Features

- Song title, artist, album, release date, progress and synced lyrics (with English translations)
- An edit page like a building game: every part is a block on a grid. Drag blocks around, set them side by side to group them,
  snap them to the corners, edges or middle, and set their align, size, colour, font, weight, caps, backdrop and lyrics style
- Layouts keep their places at any window size
- Four layout presets to switch between while it plays
- Black & white and grain filters
- Text turns black or white depending on the picture behind it
- Works in a window or full screen; drag from anywhere to move it. It snaps to the corners, edges and middle of the screen (Settings → Snap to corners)

## How to open it

**Windows:** unzip the download and run `VIZUALIZE.exe`. The app isn't signed, so the first time Windows may say **"Windows protected your PC"**. Click **More info**, then **Run anyway**.

**Mac:** unzip the download and drag **VIZUALIZE** into Applications.
- The app isn't from the App Store, so the first time macOS says it can't check it. Click **Done**, then open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.
- macOS asks to let VIZUALIZE control **Spotify** or **Music**: allow it, that's how it knows the song. On a Mac it follows Spotify and Apple Music.
- It also asks to record your Mac's sound, for the sound visualizers. Nothing is recorded or saved. Without it (or before macOS 14.2) the visualizers still move, just not to the actual sound.
- Needs macOS 13 or newer.

## Widgets

A widget is the visual page in its own small window, on your desktop or on top of other windows. On the start page, open **Settings** and click **Add a widget**.

- **Small**, **Medium** or **Large**, the same sizes as the Mac's own widgets: right-click the widget, or the menu bar icon. Drag it to move it; you can also drag its edges.
- The top square is **Pop out**: the widget comes out over your other windows and into a corner of the screen, and springs to another corner when your mouse touches it, so you can see what was under it. **Pop in** puts it back where it was.
- The VIZUALIZE icon in the Mac's menu bar (on Windows, next to the clock) pops it out and in too. Right-click the icon for more.
- While it's popped out it can't be caught or clicked: clicks go through to what's under it. Pop it in to move it or change it.
- Popped in, right-click it to pick its preset, put it on the desktop or on top, hide the video (just the words and visualizers, straight on the wallpaper), add another, or remove it.
- Closing VIZUALIZE's own window keeps the widgets going. They come back the next time you open the app.

## No ads (optional): sign in with YouTube Premium

VIZUALIZE plays videos from YouTube, so without Premium you may see ads. The app hides and skips them as best it can, but with a YouTube Premium account there are none at all.

1. On the start page, open **Settings**.
2. Click **Sign in to YouTube Premium (no ads)**.
3. Sign in on Google's own sign-in page in the window that opens. It closes by itself once you're signed in.

To sign out, open Settings again and click **YouTube signed in (click to sign out)**.

**Your account and history stay yours:**
- You sign in on Google's page. VIZUALIZE never sees, saves or sends your password.
- Videos VIZUALIZE plays are **not added to your YouTube watch history**, so your recommendations aren't changed. The app blocks the reports YouTube uses to build your history.
- Searches VIZUALIZE does to find videos aren't made with your account, so they don't show up in your search history either.
- The sign-in is kept only on your computer, in the app's own storage, separate from your browser.

Google sometimes refuses sign-ins from apps it doesn't recognize. If the sign-in page says the browser isn't secure, the app still works, just with ads.

## Run from source

Needs [Node.js](https://nodejs.org).

```
npm install
npm start
```

To build the Windows app into `dist/`:

```
npm run package
```

To build the Mac apps (Apple silicon and Intel) into `dist/`:

```
npm run package:mac
```

## Note

VIZUALIZE plays videos from YouTube. It's a personal project and isn't affiliated with YouTube, Spotify or any artist.
