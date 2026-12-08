# VIZUALIZE

Visuals that play along with the music you're listening to.

VIZUALIZE is a Windows app that watches what's playing on your computer (Spotify and other music apps) and shows matching visuals full screen, in time with the song, with the song info and lyrics laid over the top.

## What it shows

For each song it looks for, in this order:

1. The official music video
2. Official visualizers
3. Official live sets (SNL, Tiny Desk, COLORS and similar)
4. Longer films the artist made
5. The album cover

Videos are muted and kept in sync with the song. Press **Change visual** to step through them.

## Features

- Song title, artist, album, release date, progress and synced lyrics (with English translations)
- An edit page to lay out everything on screen: drag, group, align, resize, fonts, caps and text looks
- Three layout presets to switch between while it plays
- Black & white and grain filters
- Text turns black or white depending on the picture behind it
- Works in a window or full screen; drag from anywhere to move it

## Download

Get the latest version from [Releases](../../releases): download the zip, unzip it, and run `VIZUALIZE.exe`.

The app isn't signed, so the first time Windows may say **"Windows protected your PC"**. Click **More info**, then **Run anyway**.

Windows only.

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

## Note

VIZUALIZE plays videos from YouTube. It's a personal project and isn't affiliated with YouTube, Spotify or any artist.
